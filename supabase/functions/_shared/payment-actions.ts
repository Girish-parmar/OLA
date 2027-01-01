import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import { AppError } from "./errors.ts";
import { sha256 } from "./http.ts";
import { isSenderCall } from "./message-signatures.ts";
import { isSigned, type Payment, paymentEntity, type PaymentProvider, ProviderRefusal, type Refund, refundEntity } from "./payments.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const ipLimit = { max: 300, windowSeconds: HOUR };
const buyer = (max: number) => ({ kind: "user" as const, permission: null, userLimit: { max, windowSeconds: HOUR } });

type Event = { id: string; hash: string; name: string } | null;
const recordPayment = (admin: SupabaseClient, event: Event, orderId: string, payment: Payment) =>
  callDatabase(admin, "record_payment", {
    p_event: event, p_provider_order: orderId, p_payment: payment.id, p_captured: payment.status === "captured",
    p_amount: payment.amount, p_currency: payment.currency, p_fee: payment.fee, p_error: payment.errorCode,
  });
const recordRefund = (admin: SupabaseClient, event: Event, refundId: string | null, refund: Pick<Refund, "status" | "amount"> & { id: string | null }) =>
  callDatabase(admin, "record_refund", { p_event: event, p_refund: refundId, p_provider_id: refund.id, p_state: refund.status, p_amount: refund.amount });

const billing = z.strictObject({
  name: z.string().trim().min(2).max(100), state: z.string().regex(/^\d{2}$/),
  address: z.string().trim().min(10).max(300).nullable(), gstin: z.string().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Check the GSTIN.").nullable(),
});
// `seenTotalPaise` is never used as the price. It stops the order when the buyer saw another total.
const orderInput = z.strictObject({ courseIds: z.array(z.uuid()).min(1).max(10), seenTotalPaise: z.number().int().nonnegative(), billing: billing.nullable() });
type Order = { orderId: string; number: string; totalPaise: number };

export function createOrder(admin: SupabaseClient, provider: PaymentProvider | null): ActionConfig<typeof orderInput> {
  return {
    action: "create-order", input: orderInput, idempotent: true, ipLimit, access: buyer(30),
    async service({ input, userId, ip, requestId }) {
      if (input.seenTotalPaise > 0 && !provider) throw new AppError("FEATURE_DISABLED", "Payments are closed for now. Please try again later.");
      const order = await callDatabase(admin, "create_order", {
        p_user: userId, p_courses: input.courseIds, p_seen_total: input.seenTotalPaise, p_billing: input.billing, p_ip: ip, p_request_id: requestId,
      }) as Order;
      if (order.totalPaise === 0) return { ...order, checkout: null };
      let providerOrderId: string;
      try {
        providerOrderId = await provider!.createOrder({ amount: order.totalPaise, receipt: order.number });
      } catch {
        throw new AppError("PROVIDER_ERROR", "The payment service did not answer. Nothing was charged. Please try again.");
      }
      await callDatabase(admin, "attach_provider_order", { p_order: order.orderId, p_provider_id: providerOrderId });
      return { ...order, checkout: { keyId: provider!.keyId, providerOrderId } };
    },
  };
}

const verifyInput = z.strictObject({ orderId: z.uuid(), paymentId: z.string().min(5).max(100), signature: z.string().regex(/^[0-9a-f]{64}$/) });
/** The browser says it paid. The signature proves that Razorpay said so, and Razorpay is then asked itself. */
export function verifyPayment(admin: SupabaseClient, provider: PaymentProvider | null): ActionConfig<typeof verifyInput> {
  return {
    action: "verify-payment", duringMaintenance: true, input: verifyInput, ipLimit, access: buyer(60),
    async service({ input, userId }) {
      const read = () => callDatabase(admin, "order_to_verify", { p_user: userId, p_order: input.orderId }) as Promise<{ providerOrderId: string; status: string }>;
      const { providerOrderId } = await read();
      if (!provider || !(await provider.signedByProvider(providerOrderId, input.paymentId, input.signature))) {
        throw new AppError("PROVIDER_ERROR", "We could not confirm this payment. If money was taken, we will match it within the hour. Do not pay again yet.");
      }
      // Without an answer the order stays pending, and the event or the 15-minute check completes it.
      const payment = await provider.payments(providerOrderId).then((list) => list.find(({ id }) => id === input.paymentId), () => undefined);
      if (payment?.status === "captured") await recordPayment(admin, null, providerOrderId, payment);
      return { status: (await read()).status };
    },
  };
}

const eventInput = z.object({
  event: z.string().max(100),
  payload: z.object({
    payment: z.object({ entity: z.unknown() }).optional(), refund: z.object({ entity: z.unknown() }).optional(), dispute: z.object({ entity: z.unknown() }).optional(),
  }),
});
export function razorpayWebhook(admin: SupabaseClient, secret: string): ActionConfig<typeof eventInput> {
  return {
    action: "webhook-razorpay", input: eventInput, maxBodyBytes: 256 * 1024,
    // All events come from a few addresses of Razorpay.
    ipLimit: { max: 6000, windowSeconds: 60 },
    access: { kind: "webhook", verify: (request, body) => isSigned(secret, body, request.headers.get("x-razorpay-signature") ?? "") },
    async service({ input: { event: name, payload }, header }) {
      const hash = await sha256(JSON.stringify(payload));
      const event = { id: header("x-razorpay-event-id") ?? hash, hash, name };
      if (name === "payment.captured" || name === "payment.failed") {
        const payment = paymentEntity.parse(payload.payment?.entity);
        // Razorpay can send events late, so the state in the event counts and not its name.
        return { outcome: payment.order_id ? await recordPayment(admin, event, payment.order_id, payment) : "not_ours" };
      }
      if (name === "refund.processed" || name === "refund.failed") {
        const refund = refundEntity.parse(payload.refund?.entity);
        return { outcome: await recordRefund(admin, event, refund.refundId, refund) };
      }
      const dispute = /^payment\.dispute\.(created|won|lost|closed)$/.exec(name)?.[1];
      if (dispute) {
        const { payment_id: payment } = z.object({ payment_id: z.string() }).parse(payload.dispute?.entity);
        return { outcome: await callDatabase(admin, "record_dispute", { p_event: event, p_payment: payment, p_state: dispute }) };
      }
      return { outcome: "ignored" };
    },
  };
}

/** Called by the database every 15 minutes while something is open, in case an event never came. */
export function reconcilePayments(admin: SupabaseClient, secret: string, provider: PaymentProvider | null): ActionConfig<z.ZodType> {
  return {
    action: "reconcile-payments", input: z.unknown(), ipLimit,
    access: { kind: "webhook", verify: (request) => isSenderCall(secret, request.headers, Date.now() / 1000, "reconcile-payments") },
    async service() {
      if (!provider) throw new AppError("FEATURE_DISABLED", "Payments are not set up.");
      const open = await callDatabase(admin, "payments_to_check", { p_limit: 40 }) as { orders: { orderId: string; providerOrderId: string }[]; refunds: RefundToPay[] };
      let failed = 0;
      const attempt = (work: () => Promise<unknown>) => work().catch(() => { failed += 1; });
      // A few at a time, so that Razorpay does not see a flood and one slow answer does not hold up the rest.
      const jobs = [
        ...open.orders.map(({ orderId, providerOrderId }) => () => attempt(async () => {
          const paid = (await provider.payments(providerOrderId)).find(({ status }) => status === "captured");
          if (paid) await recordPayment(admin, null, providerOrderId, paid);
          await callDatabase(admin, "order_checked", { p_order: orderId });
        })),
        ...open.refunds.map((refund) => () => attempt(() => payRefund(admin, provider, refund))),
      ];
      await Promise.all(Array.from({ length: 8 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job(); }));
      return { orders: open.orders.length, refunds: open.refunds.length, failed };
    },
  };
}

const requestInput = z.strictObject({ orderId: z.uuid(), itemId: z.uuid(), reason: z.string().trim().min(10).max(500) });
export function requestRefund(admin: SupabaseClient): ActionConfig<typeof requestInput> {
  return {
    action: "request-refund", input: requestInput, idempotent: true, ipLimit, access: buyer(20),
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "request_refund", { p_user: userId, p_order: input.orderId, p_item: input.itemId, p_reason: input.reason, p_ip: ip, p_request_id: requestId }),
  };
}

type RefundToPay = { refundId: string; paymentId: string; amountPaise: number; receipt: string };
/** Looks first, so a refund whose answer was lost is found and not paid again. */
async function payRefund(admin: SupabaseClient, provider: PaymentProvider, { refundId, paymentId, amountPaise: amount, receipt }: RefundToPay): Promise<void> {
  const before = (await provider.refunds(paymentId)).find((refund) => refund.refundId === refundId && refund.status !== "failed");
  let refund: Refund | undefined = before;
  try {
    refund ??= await provider.refund({ paymentId, amount, receipt, refundId });
  } catch (error) {
    if (!(error instanceof ProviderRefusal)) throw error;
    await recordRefund(admin, null, refundId, { id: null, status: "failed", amount });
    return;
  }
  await recordRefund(admin, null, refundId, refund);
}

const decideInput = z.strictObject({ refundId: z.uuid(), decision: z.enum(["approved", "rejected"]), reason: z.string().trim().min(10).max(500) });
export function decideRefund(admin: SupabaseClient, provider: PaymentProvider | null): ActionConfig<typeof decideInput> {
  return {
    action: "decide-refund", input: decideInput, idempotent: true, ipLimit,
    access: { kind: "user", permission: "order.refund", userLimit: { max: 120, windowSeconds: HOUR } },
    async service({ input, userId, ip, requestId }) {
      if (input.decision === "approved" && !provider) throw new AppError("FEATURE_DISABLED", "Payments are not set up, so nothing can be paid back yet.");
      const decided = await callDatabase(admin, "decide_refund", {
        p_user: userId, p_refund: input.refundId, p_approve: input.decision === "approved", p_reason: input.reason, p_ip: ip, p_request_id: requestId,
      }) as RefundToPay & { status: string };
      // The decision stands even if Razorpay does not answer now. The 15-minute check carries on.
      if (input.decision === "approved") await payRefund(admin, provider!, decided).catch(() => {});
      return { refundId: decided.refundId, status: decided.status };
    },
  };
}
