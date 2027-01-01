import { z } from "zod";

/** The payment company, behind one small interface so it can be swapped. Amounts are paise. */
export type Payment = { id: string; status: string; amount: number; currency: string; fee: number | null; errorCode: string | null };
export type Refund = { id: string; status: string; amount: number; refundId: string | null };
export type PaymentProvider = {
  /** Public. The browser needs it to open the payment window. */
  keyId: string;
  createOrder(order: { amount: number; receipt: string }): Promise<string>;
  payments(providerOrderId: string): Promise<Payment[]>;
  refund(refund: { paymentId: string; amount: number; receipt: string; refundId: string }): Promise<Refund>;
  refunds(paymentId: string): Promise<Refund[]>;
  signedByProvider(providerOrderId: string, paymentId: string, signature: string): Promise<boolean>;
};
/** The provider answered and said no. Any other error means we do not know what happened. */
export class ProviderRefusal extends Error {}

const text = z.string().min(5).max(100);
const amount = z.number().int().nonnegative();
export const paymentEntity = z.object({
  id: text, status: z.string(), amount, currency: z.string(), fee: amount.nullish(), error_code: z.string().nullish(), order_id: text.nullish(),
}).transform(({ fee, error_code, ...rest }) => ({ ...rest, fee: fee ?? null, errorCode: error_code ?? null }));
// Razorpay sends an empty list when a refund has no notes.
const notes = z.union([z.object({ refundId: z.uuid().optional() }), z.array(z.unknown())]).nullish();
export const refundEntity = z.object({ id: text, status: z.string(), amount, payment_id: text, notes })
  .transform(({ id, status, amount, notes }) => ({ id, status, amount, refundId: notes && !Array.isArray(notes) ? notes.refundId ?? null : null }));

/** HMAC-SHA256 as Razorpay makes it. The compare takes the same time for every wrong answer. */
export async function isSigned(secret: string, message: string, signature: string): Promise<boolean> {
  if (!secret || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return await crypto.subtle.verify("HMAC", key, Uint8Array.from(signature.match(/../g)!, (pair) => Number.parseInt(pair, 16)), encoder.encode(message));
}

export function razorpay({ keyId, keySecret }: { keyId: string; keySecret: string }, request: typeof fetch = fetch): PaymentProvider {
  async function call(path: string, body?: object): Promise<unknown> {
    const response = await request(`https://api.razorpay.com/v1${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    // 400 is a clear no. Busy, timed out, wrong keys and their own faults leave the question open.
    if (response.status === 400) throw new ProviderRefusal("Razorpay refused the request");
    if (!response.ok) throw new Error(`Razorpay answered ${response.status}`);
    return await response.json();
  }
  const id = encodeURIComponent;
  return {
    keyId,
    createOrder: async ({ amount, receipt }) => z.object({ id: text, amount: z.literal(amount), currency: z.literal("INR") }).parse(await call("/orders", { amount, currency: "INR", receipt })).id,
    payments: async (orderId) => z.object({ items: z.array(paymentEntity) }).parse(await call(`/orders/${id(orderId)}/payments`)).items,
    refund: async ({ paymentId, amount, receipt, refundId }) => refundEntity.parse(await call(`/payments/${id(paymentId)}/refund`, { amount, receipt, notes: { refundId } })),
    refunds: async (paymentId) => z.object({ items: z.array(refundEntity) }).parse(await call(`/payments/${id(paymentId)}/refunds`)).items,
    signedByProvider: (orderId, paymentId, signature) => isSigned(keySecret, `${orderId}|${paymentId}`, signature),
  };
}
