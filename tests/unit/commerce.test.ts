import { describe, expect, it, vi } from "vitest";
import { billingSchema, mayAskRefund, type Order, orderSchema } from "@/features/commerce/schemas/commerce";
import { STATE_LIST } from "@/features/commerce/schemas/states";
import { isSigned, ProviderRefusal, razorpay, refundEntity } from "../../supabase/functions/_shared/payments.ts";

describe("details for the invoice", () => {
  const good = { name: "Asha Rao", state: "27", gstin: "", address: "" };
  const problem = (change: object) => billingSchema.safeParse({ ...good, ...change }).error?.issues[0]?.message ?? null;
  it.each([
    [{}, null], [{ gstin: " 27aapfu0939f1zv ", address: "1 Long Street, Pune" }, null],
    [{ name: "A" }, "checkout.error.name"], [{ state: "" }, "checkout.error.state"], [{ state: "toString" }, "checkout.error.state"], [{ address: "short" }, "checkout.error.address"],
    [{ gstin: "27AAPFU" }, "checkout.error.gstin"], [{ gstin: "29AAPFU0939F1ZV", address: "1 Long Street, Pune" }, "checkout.error.gstinState"], [{ gstin: "27AAPFU0939F1ZV" }, "checkout.error.addressNeeded"],
  ])("%j", (change, message) => { expect(problem(change)).toBe(message); });
  it("lists every state once, by name", () => {
    expect(STATE_LIST).toHaveLength(37);
    expect(STATE_LIST[0]?.[1]).toBe("Andaman and Nicobar Islands");
  });
});

describe("orders", () => {
  const order = (item: object = {}, change: object = {}): Order => orderSchema.parse({
    id: "00000000-0000-4000-8000-000000000001", number: "OLA-O-000001", status: "paid", total_paise: 99900, created_at: "2027-01-01T00:00:00Z", paid_at: "2027-01-01T00:00:00Z", invoices: null,
    order_items: [{ id: "00000000-0000-4000-8000-000000000002", title: "Posters", price_paise: 99900, refunds: [], courses: { slug: "posters", version: { sections: [
      { position: 2, lessons: [{ id: "c", type: "video", position: 1 }] }, { position: 1, lessons: [{ id: "b", type: "video", position: 2 }, { id: "a", type: "pdf", position: 1 }] }] } }, ...item }], ...change,
  });
  it("open at the first video lesson", () => {
    expect(order().items[0]?.href).toBe("/learn/posters/b");
    expect(order({ courses: { slug: "posters", version: null } }).items[0]?.href).toBe("/courses/posters");
    expect(order({ courses: null }).items[0]?.href).toBeNull();
  });
  it("offer a refund inside the rule only", () => {
    const ask = (one: Order, now: string) => mayAskRefund(one, one.items[0]!, 30, Date.parse(now));
    expect(ask(order(), "2027-01-30T23:59:59Z")).toBe(true);
    expect(ask(order(), "2027-01-31T00:00:00Z")).toBe(false);
    expect(ask(order({ price_paise: 0 }), "2027-01-02T00:00:00Z")).toBe(false);
    expect(ask(order({ refunds: [{ status: "rejected", decision_reason: "No" }] }), "2027-01-02T00:00:00Z")).toBe(false);
    expect(ask(order({}, { status: "disputed" }), "2027-01-02T00:00:00Z")).toBe(false);
  });
});

describe("Razorpay", () => {
  const answer = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const keys = { keyId: "rzp_test_x", keySecret: "secret" };
  it("gets the amount in paise and our number", async () => {
    const request = answer(200, { id: "order_12345", amount: 99900, currency: "INR" });
    expect(await razorpay(keys, request).createOrder({ amount: 99900, receipt: "OLA-O-000001" })).toBe("order_12345");
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("https://api.razorpay.com/v1/orders");
    expect(JSON.parse(init!.body as string)).toEqual({ amount: 99900, currency: "INR", receipt: "OLA-O-000001" });
    expect((init!.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa("rzp_test_x:secret")}`);
  });
  it("is not trusted with another amount", async () => {
    await expect(razorpay(keys, answer(200, { id: "order_12345", amount: 1, currency: "INR" })).createOrder({ amount: 99900, receipt: "x" })).rejects.toThrow();
  });
  it("tells a clear no from an unknown answer", async () => {
    const refund = { paymentId: "pay_12345", amount: 1, receipt: "x", refundId: "y" };
    await expect(razorpay(keys, answer(400, {})).refund(refund)).rejects.toBeInstanceOf(ProviderRefusal);
    for (const status of [401, 429, 500]) await expect(razorpay(keys, answer(status, {})).refund(refund)).rejects.not.toBeInstanceOf(ProviderRefusal);
  });
  it("sends refunds with and without our note", () => {
    const refund = { id: "rfnd_12345", status: "processed", amount: 5, payment_id: "pay_12345" };
    const refundId = "00000000-0000-4000-8000-000000000001";
    expect(refundEntity.parse({ ...refund, notes: { refundId } }).refundId).toBe(refundId);
    for (const notes of [[], null, {}]) expect(refundEntity.parse({ ...refund, notes }).refundId).toBeNull();
  });
  it("signs with HMAC-SHA256", async () => {
    // From RFC 4231, test case 2.
    const signature = "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843";
    expect(await isSigned("Jefe", "what do ya want for nothing?", signature)).toBe(true);
    expect(await isSigned("Jefe", "what do ya want for nothing!", signature)).toBe(false);
    expect(await isSigned("", "", signature)).toBe(false);
  });
});
