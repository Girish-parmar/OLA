import { createHmac, randomUUID } from "node:crypto";
import { type Payment, type PaymentProvider, ProviderRefusal, type Refund } from "../../supabase/functions/_shared/payments.ts";
import { admin } from "./local";

const SECRET = "made-up-key-for-tests";
export const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("hex");

/** Stands in for Razorpay. No request leaves this machine and no money moves. */
export function fakeRazorpay() {
  const orders = new Map<string, { amount: number; receipt: string; payments: Payment[] }>();
  const refunds = new Map<string, (Refund & { receipt: string })[]>();
  const shop = {
    /** "down" fails before anything happens, "lost" after it has happened, "refuse" says no. */
    mood: "up" as "up" | "down" | "lost" | "refuse",
    refundStatus: "processed",
    pay(orderId: string, change: Partial<Payment> = {}) {
      const order = orders.get(orderId)!;
      const payment = { id: `pay_${randomUUID()}`, status: "captured", amount: order.amount, currency: "INR", fee: Math.round(order.amount * 0.0236), errorCode: null, ...change };
      order.payments.push(payment);
      return { ...payment, signature: sign(SECRET, `${orderId}|${payment.id}`) };
    },
    refundCount: () => [...refunds.values()].flat().length,
  };
  const before = () => {
    if (shop.mood === "down") throw new Error("No answer");
    if (shop.mood === "refuse") throw new ProviderRefusal("No");
  };
  const provider: PaymentProvider = {
    keyId: "rzp_test_standin",
    async createOrder({ amount, receipt }) { before(); const id = `order_${randomUUID()}`; orders.set(id, { amount, receipt, payments: [] }); return id; },
    async payments(orderId) { before(); return orders.get(orderId)?.payments ?? []; },
    async refund({ paymentId, amount, receipt, refundId }) {
      before();
      const list = refunds.get(paymentId) ?? [];
      if (list.some((one) => one.receipt === receipt)) throw new ProviderRefusal("Duplicate receipt");
      const refund = { id: `rfnd_${randomUUID()}`, status: shop.refundStatus, amount, refundId, receipt };
      refunds.set(paymentId, [...list, refund]);
      if (shop.mood === "lost") throw new Error("The answer was lost");
      return refund;
    },
    async refunds(paymentId) { if (shop.mood === "down") throw new Error("No answer"); return refunds.get(paymentId) ?? []; },
    signedByProvider: async (orderId, paymentId, signature) => signature === sign(SECRET, `${orderId}|${paymentId}`),
  };
  return { ...provider, shop };
}

/** Accepts every policy in force, as a person does on their first visit. */
export async function acceptPolicies(userId: string) {
  const { data } = await admin.rpc("current_policies");
  for (const { id } of data as { id: string }[]) {
    const { error } = await admin.rpc("accept_policy", { p_user: userId, p_policy: id, p_ip: null });
    if (error) throw new Error(error.message);
  }
}
