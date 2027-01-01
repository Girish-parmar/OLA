import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { preview, templateSchema } from "../../src/features/notifications/schemas/messages";
import { oneClick } from "../../supabase/functions/_shared/message-actions.ts";
import { isSenderCall, unsubscriber, unsubscribeToken } from "../../supabase/functions/_shared/message-signatures.ts";

const secret = "s".repeat(32);
const now = 1_800_000_000;

describe("the call that starts sending", () => {
  const sign = (time: number, key = secret) => createHmac("sha256", key).update(`send-emails:${time}`).digest("hex");
  const check = (time: string, signature: string, key = secret) => isSenderCall(key, new Headers({ "x-sender-timestamp": time, "x-sender-signature": signature }), now);
  it.each([["now", 0, true], ["5 minutes old", 300, true], ["older", 301, false], ["1 minute ahead", -60, true], ["further ahead", -61, false]])("%s", async (_name, age, valid) => {
    expect(await check(String(now - age), sign(now - age))).toBe(valid);
  });
  it("refuses a wrong secret, a moved time, broken values and a secret that is not set", async () => {
    expect(await check(String(now), sign(now, "t".repeat(32)))).toBe(false);
    expect(await check(String(now - 1), sign(now))).toBe(false);
    for (const signature of ["", "zz", sign(now).slice(1)]) expect(await check(String(now), signature)).toBe(false);
    expect(await check(String(now), sign(now, ""), "")).toBe(false);
    expect(await isSenderCall(secret, new Headers(), now)).toBe(false);
  });
});

describe("the unsubscribe link", () => {
  const me = "00000000-0000-4000-8000-000000000021";
  it("works for its own person only", async () => {
    const token = await unsubscribeToken(secret, me);
    expect(await unsubscriber(secret, token)).toBe(me);
    expect(await unsubscriber(secret, token.replace(me, me.replace(/1$/, "2")))).toBeNull();
    expect(await unsubscriber("t".repeat(32), token)).toBeNull();
    for (const wrong of ["", me, `${me}.`, `${token}0`]) expect(await unsubscriber(secret, wrong)).toBeNull();
  });
  it("a mail app's form becomes our usual request, and ours stays as it is", async () => {
    const seen: unknown[] = [];
    const handle = oneClick(async (request) => { seen.push(request.method, await request.text()); return new Response(); });
    await handle(new Request("https://api.test/unsubscribe?token=abc", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" }));
    await handle(new Request("https://api.test/unsubscribe", { method: "POST", headers: { "content-type": "application/json" }, body: '{"v":1,"token":"x"}' }));
    await handle(new Request("https://api.test/unsubscribe?token=abc"));
    expect(seen).toEqual(["POST", '{"v":1,"token":"abc"}', "POST", '{"v":1,"token":"x"}', "GET", ""]);
  });
});

it("a template may use only its own variables", () => {
  const schema = templateSchema(["course"]);
  expect(schema.safeParse({ title: "About {course}", body: "Some text" }).success).toBe(true);
  expect(schema.safeParse({ title: "About {role}", body: "Some text" }).error?.issues[0]?.message).toBe("outbox.error.variable");
  expect(preview("About {course} and {role}", ["course"])).toBe("About [course] and {role}");
});
