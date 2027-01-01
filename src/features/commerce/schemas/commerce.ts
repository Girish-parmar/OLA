import { z } from "zod";
import { STATES } from "./states";

export const detailsSchema = z.object({ open: z.boolean(), refundDays: z.number(), refundMaxWatched: z.number() });
export type CommerceDetails = z.output<typeof detailsSchema>;

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120);
export const MAX_CART = 10;
export const cartSchema = z.array(slug).max(MAX_CART);

export const cartCourseSchema = z.object({
  id: z.uuid(), slug, version: z.object({ title: z.string(), price_paise: z.number(), validity_days: z.number().nullable() }),
}).transform(({ version, ...course }) => ({ ...course, title: version.title, pricePaise: version.price_paise, validityDays: version.validity_days }));
export type CartCourse = z.output<typeof cartCourseSchema>;

export const billingSchema = z.object({
  name: z.string().trim().min(2, "checkout.error.name").max(100, "checkout.error.name"),
  state: z.string().refine((code) => Object.hasOwn(STATES, code), "checkout.error.state"),
  gstin: z.string().trim().toUpperCase().refine((value) => value === "" || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value), "checkout.error.gstin"),
  address: z.string().trim().refine((value) => value === "" || (value.length >= 10 && value.length <= 300), "checkout.error.address"),
}).superRefine(({ gstin, state, address }, context) => {
  if (!gstin) return;
  if (!gstin.startsWith(state)) context.addIssue({ code: "custom", path: ["gstin"], message: "checkout.error.gstinState" });
  if (!address) context.addIssue({ code: "custom", path: ["address"], message: "checkout.error.addressNeeded" });
});
export type Billing = z.output<typeof billingSchema>;

export const startedOrderSchema = z.object({
  orderId: z.uuid(), number: z.string(), totalPaise: z.number(), checkout: z.object({ keyId: z.string(), providerOrderId: z.string() }).nullable(),
});
export type StartedOrder = z.output<typeof startedOrderSchema>;

export const ORDER_STATUSES = ["created", "pending", "paid", "failed", "expired", "part_refunded", "refunded", "disputed"] as const;
export const REFUND_STATUSES = ["requested", "approved", "rejected", "processing", "completed", "failed"] as const;

const lessons = z.array(z.object({ id: z.string(), position: z.number() }));
export const orderSchema = z.object({
  id: z.uuid(), number: z.string(), status: z.enum(ORDER_STATUSES), total_paise: z.number(), created_at: z.string(), paid_at: z.string().nullable(),
  invoices: z.object({ number: z.string() }).nullable(),
  order_items: z.array(z.object({
    id: z.uuid(), title: z.string(), price_paise: z.number(),
    // Empty when the course is no longer public.
    courses: z.object({ slug: z.string(), version: z.object({ sections: z.array(z.object({ position: z.number(), lessons })) }).nullable() }).nullable(),
    refunds: z.array(z.object({ status: z.enum(REFUND_STATUSES), decision_reason: z.string().nullable() })),
  })),
}).transform(({ order_items, invoices, ...order }) => ({
  ...order, invoice: invoices?.number ?? null,
  items: order_items.map(({ courses, refunds, ...item }) => {
    const first = courses?.version?.sections.toSorted((a, b) => a.position - b.position)
      .flatMap((section) => section.lessons.toSorted((a, b) => a.position - b.position))[0];
    return {
      ...item,
      href: courses ? (first ? `/learn/${courses.slug}/${first.id}` : `/courses/${courses.slug}`) : null,
      refund: refunds.find(({ status }) => status !== "rejected") ?? refunds[0] ?? null,
    };
  }),
}));
export type Order = z.output<typeof orderSchema>;

/** Whether to show the button. The database decides again. */
export function mayAskRefund(order: Order, item: Order["items"][number], refundDays: number, now = Date.now()): boolean {
  return (order.status === "paid" || order.status === "part_refunded") && item.price_paise > 0 && !item.refund
    && order.paid_at !== null && now < Date.parse(order.paid_at) + refundDays * 86_400_000;
}

const party = z.object({ name: z.string(), state: z.string(), address: z.string().nullish(), gstin: z.string().nullish(), sac: z.string().nullish() });
const taxes = { taxable_paise: z.number(), cgst_paise: z.number(), sgst_paise: z.number(), igst_paise: z.number(), total_paise: z.number() };
export const invoiceSchema = z.object({
  number: z.string(), created_at: z.string(), seller: party, buyer: party, tax_rate_bps: z.number(), ...taxes,
  lines: z.array(z.object({ title: z.string(), taxable: z.number(), tax: z.number(), total: z.number() })),
  orders: z.object({ number: z.string() }),
  credit_notes: z.array(z.object({ id: z.uuid(), number: z.string(), created_at: z.string(), title: z.string(), ...taxes })),
});
export type Invoice = z.output<typeof invoiceSchema>;

export const refundReasonSchema = z.object({ reason: z.string().trim().min(10, "refund.error.reason").max(500, "refund.error.reason") });
export type RefundReason = z.output<typeof refundReasonSchema>;
export const decisionSchema = z.object({
  decision: z.enum(["approved", "rejected"], "refunds.error.decision"),
  reason: z.string().trim().min(10, "access.error.reasonShort").max(500, "access.error.reasonLong"),
});
export type Decision = z.output<typeof decisionSchema>;

export const refundRowSchema = z.object({
  id: z.uuid(), amount_paise: z.number(), status: z.enum(REFUND_STATUSES), reason: z.string(), requested_by: z.string().nullable(), decision_reason: z.string().nullable(), created_at: z.string(),
  orders: z.object({ number: z.string(), buyer_name: z.string().nullable(), paid_at: z.string().nullable() }), order_items: z.object({ title: z.string() }),
});
export const watchedSchema = z.array(z.object({ refund_id: z.uuid(), percent: z.number() }));
/** `watched` is the part of the course watched until now. */
export type RefundRow = z.output<typeof refundRowSchema> & { watched: number | null };
