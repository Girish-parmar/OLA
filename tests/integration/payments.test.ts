import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createOrder, decideRefund, razorpayWebhook, reconcilePayments, requestRefund, verifyPayment } from "../../supabase/functions/_shared/payment-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, ago, person, testPorts, visitor } from "./local";
import { acceptPolicies, fakeRazorpay, sign } from "./payment-fixtures";
import { videoLesson } from "./video-fixtures";

type Person = Awaited<ReturnType<typeof person>>;
const WEBHOOK = "webhook-secret-for-tests";
const CHECKER = "a-made-up-secret-of-32-characters-or-more";
const COURSE = "00000000-0000-4000-8000-0000000000d1";
const PRICE = 99900;
const billing = { name: "Asha Rao", state: "27", address: null, gstin: null };
const razorpay = fakeRazorpay();
const { shop } = razorpay;
const ports = testPorts();
const handlers = {
  order: createHandler(createOrder(admin, razorpay), ports), verify: createHandler(verifyPayment(admin, razorpay), ports),
  request: createHandler(requestRefund(admin), ports), decide: createHandler(decideRefund(admin, razorpay), ports),
};
// Every field any of these actions can answer with.
type Answer = { orderId: string; number: string; refundId: string; status: string; outcome: string; checkout: { providerOrderId: string } };
async function read(response: Response) {
  const { data, error } = await response.json() as { data: Answer; error: { code: string; message: string } | null };
  return { data, code: error?.code ?? null, status: response.status };
}
const call = async (action: keyof typeof handlers, token: string | null, body: object, key = randomUUID() as string) =>
  read(await handlers[action](new Request("http://local.test", { method: "POST", body: JSON.stringify({ v: 1, ...body }), headers: { "idempotency-key": key, ...(token && { authorization: `Bearer ${token}` }) } })));
const webhook = createHandler(razorpayWebhook(admin, WEBHOOK), ports);
async function send(event: string, entity: Record<string, unknown>, { id = randomUUID() as string, secret = WEBHOOK } = {}) {
  const body = JSON.stringify({ entity: "event", event, payload: { [event.split(".").at(event.includes("dispute") ? 1 : 0)!]: { entity } } });
  return read(await webhook(new Request("http://local.test", { method: "POST", body, headers: { "x-razorpay-signature": sign(secret, body), "x-razorpay-event-id": id } })));
}
const reconcile = createHandler(reconcilePayments(admin, CHECKER, razorpay), ports);
async function runCheck(secret = CHECKER) {
  const time = String(Math.floor(Date.now() / 1000));
  return read(await reconcile(new Request("http://local.test", { method: "POST", body: "{}", headers: { "x-sender-timestamp": time, "x-sender-signature": sign(secret, `reconcile-payments:${time}`) } })));
}

let boss: Person;
let owner: Person;
const cleanUp: (() => unknown)[] = [];
beforeAll(async () => {
  [boss, owner] = await Promise.all([person("admin"), person("super_admin")]);
  cleanUp.push(boss.removeRole, owner.removeRole);
});
afterAll(async () => { for (const step of cleanUp) await step(); });
beforeEach(() => { shop.mood = "up"; shop.refundStatus = "processed"; });

async function buyer() { const one = await person("user"); await acceptPolicies(one.id); return one; }
async function order(one: Person) {
  const made = await call("order", one.token, { courseIds: [COURSE], seenTotalPaise: PRICE, billing });
  expect(made.code).toBeNull();
  return { id: made.data.orderId, providerId: made.data.checkout.providerOrderId, number: made.data.number };
}
async function paidOrder(one: Person) {
  const made = await order(one);
  const payment = shop.pay(made.providerId);
  expect((await call("verify", one.token, { orderId: made.id, paymentId: payment.id, signature: payment.signature })).data).toEqual({ status: "paid" });
  const item = (await one.client.from("order_items").select("id").eq("order_id", made.id).single()).data!.id as string;
  return { ...made, payment, item };
}
const state = async (one: Person, orderId: string) => (await one.client.from("orders").select("status, refunds(status), invoices(id)").eq("id", orderId).single()).data;
const owns = async (one: Person) => (await one.client.from("enrollments").select("id").eq("status", "active")).data!.length;

describe("buying by direct call", () => {
  it("needs a session, accepted terms, the right price and nothing extra", async () => {
    const one = await person("user");
    const body = { courseIds: [COURSE], seenTotalPaise: PRICE, billing };
    expect((await call("order", null, body)).code).toBe("UNAUTHENTICATED");
    expect((await call("order", one.token, body)).code).toBe("CONSENT_REQUIRED");
    await acceptPolicies(one.id);
    expect((await call("order", one.token, { ...body, seenTotalPaise: 100 })).code).toBe("INVALID_STATE");
    for (const wrong of [{ pricePaise: 1 }, { courseIds: [] }, { seenTotalPaise: 1.5 }, { seenTotalPaise: -1 }, { billing: null }, { billing: { ...billing, gstin: "nonsense" } }, { billing: { ...billing, gstin: "27AAPFU0939F1ZW", address: "1 Long Street" } }]) {
      expect((await call("order", one.token, { ...body, ...wrong })).code, JSON.stringify(wrong)).toBe("VALIDATION_FAILED");
    }
    expect((await call("order", one.token, body, "x")).code).toBe("BAD_REQUEST");
  });

  it("sends the same order once for a repeated key", async () => {
    const one = await buyer();
    const key = randomUUID();
    const body = { courseIds: [COURSE], seenTotalPaise: PRICE, billing };
    const [first, again] = [await call("order", one.token, body, key), await call("order", one.token, body, key)];
    expect(again.data).toEqual(first.data);
    expect((await one.client.from("orders").select("id")).data).toHaveLength(1);
    expect((await call("order", one.token, { ...body, billing: { ...billing, name: "Someone Else" } }, key)).code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("charges nothing when Razorpay is down, and trying again works", async () => {
    const one = await buyer();
    shop.mood = "down";
    expect((await call("order", one.token, { courseIds: [COURSE], seenTotalPaise: PRICE, billing })).code).toBe("PROVIDER_ERROR");
    shop.mood = "up";
    await order(one);
  });

  it("opens a free course at once, without an invoice", async () => {
    const maker = await person("creator");
    const free = await videoLesson(maker.id, { published: true });
    cleanUp.push(free.remove, maker.removeRole);
    const course = (await admin.from("courses").select("id").eq("slug", free.slug).single()).data!.id as string;
    const one = await buyer();
    const made = await call("order", one.token, { courseIds: [course], seenTotalPaise: 0, billing: null });
    expect(made.data).toMatchObject({ status: "paid", checkout: null });
    expect(await state(one, made.data.orderId)).toMatchObject({ status: "paid", invoices: null });
    expect((await admin.rpc("can_access", { p_user: one.id, p_lesson: free.lessonId })).data).toBe(true);
    expect((await call("order", one.token, { courseIds: [course], seenTotalPaise: 0, billing: null })).code).toBe("ALREADY_OWNED");
  });
});

describe("paying", () => {
  it("counts only with Razorpay's signature, for your own order", async () => {
    const [one, other] = await Promise.all([buyer(), buyer()]);
    const made = await order(one);
    const payment = shop.pay(made.providerId);
    const body = { orderId: made.id, paymentId: payment.id, signature: payment.signature };
    expect((await call("verify", one.token, { ...body, signature: "a".repeat(64) })).code).toBe("PROVIDER_ERROR");
    expect((await call("verify", one.token, { ...body, paymentId: "pay_another" })).code).toBe("PROVIDER_ERROR");
    expect((await call("verify", other.token, body)).code).toBe("NOT_FOUND");
    expect(await owns(one)).toBe(0);
    expect((await call("verify", one.token, body)).data).toEqual({ status: "paid" });
    expect(await owns(one)).toBe(1);
  });

  it("is not believed when Razorpay itself says it is not captured", async () => {
    const one = await buyer();
    const made = await order(one);
    const payment = shop.pay(made.providerId, { status: "authorized" });
    expect((await call("verify", one.token, { orderId: made.id, paymentId: payment.id, signature: payment.signature })).data).toEqual({ status: "pending" });
    expect(await owns(one)).toBe(0);
  });

  it("is recorded once when five events and the browser arrive together", async () => {
    const one = await buyer();
    const made = await order(one);
    const { signature, errorCode: _, ...payment } = shop.pay(made.providerId);
    const entity = { ...payment, order_id: made.providerId, email: "someone@example.test" };
    const id = randomUUID();
    const answers = await Promise.all([
      ...[id, id, id, randomUUID(), randomUUID()].map((event) => send("payment.captured", entity, { id: event })),
      call("verify", one.token, { orderId: made.id, paymentId: payment.id, signature }),
    ]);
    expect(answers.map(({ code }) => code)).toEqual(Array(6).fill(null));
    expect(await owns(one)).toBe(1);
    expect((await one.client.from("invoices").select("id").eq("order_id", made.id)).data).toHaveLength(1);
    expect((await boss.client.from("payment_events").select("*").eq("order_id", made.id)).data).toHaveLength(3);
    const kept = JSON.stringify((await boss.client.from("payment_events").select("*").eq("order_id", made.id)).data);
    expect(kept).not.toContain("someone@");
  });

  it("refuses events with a wrong signature and ignores those it does not know", async () => {
    const entity = { id: "pay_stranger", status: "captured", amount: 100, currency: "INR", order_id: "order_stranger" };
    expect(await send("payment.captured", entity, { secret: "another-secret" })).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect((await send("payment.captured", entity)).data).toEqual({ outcome: "not_ours" });
    expect((await send("payment.authorized", entity)).data).toEqual({ outcome: "ignored" });
  });

  it("is found by the 15-minute check when no event comes", async () => {
    const one = await buyer();
    const made = await order(one);
    shop.pay(made.providerId);
    expect((await runCheck("another-made-up-secret-of-32-characters")).code).toBe("UNAUTHENTICATED");
    const open = (await admin.rpc("payments_to_check", { p_limit: 40 })).data as { orders: { orderId: string }[] };
    expect(open.orders.map(({ orderId }) => orderId)).not.toContain(made.id); // Only after 5 minutes.
    ago(`update public.orders set created_at = now() - interval '6 minutes' where id = '${made.id}'`);
    expect((await runCheck()).data).toMatchObject({ failed: 0 });
    expect(await state(one, made.id)).toMatchObject({ status: "paid" });
  });
});

describe("refunds", () => {
  const reason = "I chose the wrong course";
  it("go from the buyer, to another person's decision, to the end of access", async () => {
    const one = await buyer();
    const other = await buyer();
    const bought = await paidOrder(one);
    const ask = { orderId: bought.id, itemId: bought.item, reason };
    expect((await call("request", other.token, ask)).code).toBe("NOT_FOUND");
    const asked = await call("request", one.token, ask);
    expect(asked.data.status).toBe("requested");
    expect((await call("request", one.token, ask)).code).toBe("INVALID_STATE");
    const decision = { refundId: asked.data.refundId, decision: "approved", reason: "Inside the refund rule" };
    for (const token of [one.token, owner.token]) expect((await call("decide", token, decision)).code).toBe("FORBIDDEN");
    expect(await owns(one)).toBe(1);
    expect((await call("decide", boss.token, decision)).code).toBeNull();
    expect(await state(one, bought.id)).toMatchObject({ status: "refunded", refunds: [{ status: "completed" }] });
    expect(await owns(one)).toBe(0);
    expect((await call("decide", boss.token, decision)).code).toBe("INVALID_STATE");
  });

  it("of an admin are decided by somebody else", async () => {
    await acceptPolicies(boss.id);
    const bought = await paidOrder(boss);
    const asked = await call("request", boss.token, { orderId: bought.id, itemId: bought.item, reason });
    expect((await call("decide", boss.token, { refundId: asked.data.refundId, decision: "approved", reason: "I would like it back" })).code).toBe("FORBIDDEN");
  });

  it("are paid once when the answer is lost", async () => {
    const one = await buyer();
    const bought = await paidOrder(one);
    const { data } = await call("request", one.token, { orderId: bought.id, itemId: bought.item, reason });
    const before = shop.refundCount();
    shop.mood = "lost";
    expect((await call("decide", boss.token, { refundId: data.refundId, decision: "approved", reason: "Inside the refund rule" })).data.status).toBe("processing");
    shop.mood = "up";
    expect(await state(one, bought.id)).toMatchObject({ status: "paid", refunds: [{ status: "processing" }] });
    ago(`alter table public.refunds disable trigger refunds_updated_at; update public.refunds set updated_at = now() - interval '6 minutes' where id = '${data.refundId}'; alter table public.refunds enable trigger refunds_updated_at`);
    await runCheck();
    expect(await state(one, bought.id)).toMatchObject({ status: "refunded", refunds: [{ status: "completed" }] });
    expect(shop.refundCount()).toBe(before + 1);
  });

  it("that Razorpay refuses can be tried again, and finish by event", async () => {
    const one = await buyer();
    const bought = await paidOrder(one);
    const { data } = await call("request", one.token, { orderId: bought.id, itemId: bought.item, reason });
    const decision = { refundId: data.refundId, decision: "approved", reason: "Inside the refund rule" };
    shop.mood = "refuse";
    await call("decide", boss.token, decision);
    expect(await state(one, bought.id)).toMatchObject({ refunds: [{ status: "failed" }] });
    shop.mood = "up";
    shop.refundStatus = "pending";
    await call("decide", boss.token, decision);
    expect(await state(one, bought.id)).toMatchObject({ status: "paid", refunds: [{ status: "processing" }] });
    const entity = { id: `rfnd_${randomUUID()}`, status: "processed", amount: PRICE, payment_id: bought.payment.id, notes: { refundId: data.refundId } };
    expect((await send("refund.processed", entity)).data).toEqual({ outcome: "completed" });
    expect((await send("refund.processed", entity)).data).toEqual({ outcome: "known" });
    expect(await owns(one)).toBe(0);
  });
});

it("nothing about money can be written from a browser", async () => {
  for (const client of [visitor(), boss.client]) {
    for (const table of ["orders", "order_items", "payments", "payment_events", "refunds", "enrollments", "invoices", "credit_notes", "ledger_entries"]) {
      expect((await client.from(table).insert({ id: randomUUID() })).error?.code, table).toBe("42501");
    }
    for (const [name, args] of [["attach_provider_order", { p_order: randomUUID(), p_provider_id: "order_x1234" }], ["order_checked", { p_order: randomUUID() }], ["payments_to_check", { p_limit: 1 }]] as const) {
      expect((await client.rpc(name, args)).error, name).not.toBeNull();
    }
  }
});
