import { callAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import {
  type Billing, type CartCourse, cartCourseSchema, type Decision, type Invoice, invoiceSchema, type Order, orderSchema, type RefundRow, refundRowSchema, type StartedOrder, startedOrderSchema, watchedSchema,
} from "../schemas/commerce";

/** In the order of the cart. A course that is no longer on sale is left out. */
export async function listCartCourses(slugs: readonly string[]): Promise<CartCourse[]> {
  if (!slugs.length) return [];
  const { data, error } = await browserDatabase().from("courses")
    .select("id, slug, version:course_versions!courses_published_version_fk(title, price_paise, validity_days)").eq("status", "published").is("deleted_at", null).in("slug", [...slugs]);
  if (error) throw new Error(t("staff.failed"));
  return cartCourseSchema.array().parse(data).sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
}

export async function startOrder(input: { courses: CartCourse[]; totalPaise: number; billing: Billing | null }, key: string): Promise<StartedOrder> {
  const { courses, totalPaise, billing } = input;
  return startedOrderSchema.parse(await callAction("create-order", {
    courseIds: courses.map(({ id }) => id), seenTotalPaise: totalPaise,
    billing: billing && { ...billing, address: billing.address || null, gstin: billing.gstin || null },
  }, key));
}
export const verifyPayment = (orderId: string, paid: { paymentId: string; signature: string }) => callAction("verify-payment", { orderId, ...paid });

const ORDER = `id, number, status, total_paise, created_at, paid_at, invoices(number), order_items(id, title, price_paise,
  courses(slug, version:course_versions!courses_published_version_fk(sections(position, lessons(id, position)))), refunds(status, decision_reason))` as const;

async function myId() {
  const { data } = await browserDatabase().auth.getSession();
  return data.session?.user.id ?? "";
}
export async function listMyOrders(): Promise<{ rows: Order[]; total: number }> {
  // Staff may read every order, so this page asks for their own.
  const { data, error, count } = await browserDatabase().from("orders").select(ORDER, { count: "exact" })
    .eq("user_id", await myId()).neq("status", "created").order("created_at", { ascending: false }).limit(50);
  if (error) throw new Error(t("staff.failed"));
  return { rows: orderSchema.array().parse(data), total: count ?? 0 };
}
export async function getOrder(id: string): Promise<Order | null> {
  const { data, error } = await browserDatabase().from("orders").select(ORDER).eq("id", id).eq("user_id", await myId()).maybeSingle();
  if (error) throw new Error(t("staff.failed"));
  return data && orderSchema.parse(data);
}
export async function getInvoice(orderId: string): Promise<Invoice | null> {
  const { data, error } = await browserDatabase().from("invoices").select("*, orders(number), credit_notes(*)").eq("order_id", orderId).maybeSingle();
  if (error) throw new Error(t("staff.failed"));
  return data && invoiceSchema.parse(data);
}

export const requestRefund = (input: { orderId: string; itemId: string; reason: string }, key: string) => callAction("request-refund", input, key);
export const decideRefund = (input: Decision & { refundId: string }, key: string) => callAction("decide-refund", input, key);

export async function listRefunds(open: boolean): Promise<{ rows: RefundRow[]; total: number }> {
  const { data, error, count } = await browserDatabase().from("refunds")
    .select("id, amount_paise, status, reason, requested_by, decision_reason, created_at, orders(number, buyer_name, paid_at), order_items(title)", { count: "exact" })
    .in("status", open ? ["requested", "approved", "processing", "failed"] : ["completed", "rejected"]).order("created_at", { ascending: open }).limit(50);
  if (error) throw new Error(t("staff.failed"));
  const rows = refundRowSchema.array().parse(data);
  const watched = await browserDatabase().rpc("refund_watched", { p_refunds: rows.map(({ id }) => id) });
  if (watched.error) throw new Error(t("staff.failed"));
  const percent = new Map(watchedSchema.parse(watched.data).map((row) => [row.refund_id, row.percent]));
  return { rows: rows.map((row) => ({ ...row, watched: percent.get(row.id) ?? null })), total: count ?? 0 };
}
