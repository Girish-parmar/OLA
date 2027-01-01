import { afterAll, describe, expect, it } from "vitest";
import type { Email, EmailResult } from "../../supabase/functions/_shared/email.ts";
import { deliverEmails } from "../../supabase/functions/_shared/email-delivery.ts";
import { createHmac } from "node:crypto";
import { setConsent } from "../../supabase/functions/_shared/legal-actions.ts";
import { markRead, oneClick, saveTemplate, sendEmails, sendTest, unsubscribe } from "../../supabase/functions/_shared/message-actions.ts";
import { unsubscribeToken } from "../../supabase/functions/_shared/message-signatures.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, signedInUser, testPorts } from "./local";

// One file, so its tests take turns: each of them sends every email that is waiting.
const links = { siteUrl: "https://site.test", unsubscribeUrl: "https://api.site.test/functions/v1/unsubscribe", unsubscribeSecret: "u".repeat(32) };
const clean: (() => Promise<void>)[] = [];
afterAll(async () => { for (const step of clean) await step(); });

describe("messages from start to finish", () => {
  it("a role change reaches the person once, in the app and by email, and a lost answer is tried again", async () => {
    const creator = await person("creator");
    clean.push(creator.removeRole);
    // The scheduled job in the database turns the event into messages within a minute.
    const messages = () => creator.client.from("notifications").select("title, path, channel, status").eq("event", "role_assigned");
    await expect.poll(async () => (await messages()).data, { timeout: 75_000, interval: 1_000 }).toEqual([{ title: "You were given the role Creator", path: "/learn/settings", channel: "in_app", status: "sent" }]);

    const tried: Email[] = [];
    const answer = (result: EmailResult) => ({ send: async (email: Email) => { tried.push(email); return result; } });
    const mine = () => tried.filter((email) => email.to === creator.email);
    // Two senders at the same time share the work.
    await Promise.all([1, 2].map(() => deliverEmails(admin, answer({ outcome: "retry", error: "no_answer" }), links)));
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toMatchObject({ subject: "You were given the role Creator", text: expect.stringContaining("https://site.test/learn/settings") });
    // It now waits 5 minutes, so nothing goes out at once.
    await deliverEmails(admin, answer({ outcome: "sent", providerId: "made-up" }), links);
    expect(mine()).toHaveLength(1);
  }, 90_000);

  it("people change only their own choices, and only those that exist", async () => {
    const [one, other] = await Promise.all([signedInUser(), signedInUser()]);
    const save = (user_id: string, category: string, enabled: boolean) => one.client.from("notification_preferences").upsert({ user_id, category, channel: "email", enabled }, { onConflict: "user_id,category,channel" });
    for (const enabled of [false, true, false]) expect((await save(one.id, "courses", enabled)).error).toBeNull();
    expect((await one.client.from("notification_preferences").select("category, channel, enabled")).data).toEqual([{ category: "courses", channel: "email", enabled: false }]);
    expect((await save(other.id, "courses", false)).error?.code).toBe("42501");
    for (const category of ["security", "marketing"]) expect((await save(one.id, category, false)).error?.code).toBe("23514");
    expect((await other.client.from("notification_preferences").select("id")).data).toEqual([]);
    expect((await one.client.rpc("claim_emails", { p_limit: 1 })).error?.code).toBe("42501");
  });
});

const secret = "s".repeat(32);
const handlers = {
  mark: createHandler(markRead(admin), testPorts()), save: createHandler(saveTemplate(admin), testPorts()), test: createHandler(sendTest(admin), testPorts()),
  unsubscribe: oneClick(createHandler(unsubscribe(admin, secret), testPorts())), consent: createHandler(setConsent(admin), testPorts()),
};
const read = async (response: Response) => {
  const body = await response.json() as { data: Record<string, unknown>; error: { code: string } | null };
  return { code: body.error?.code ?? null, data: body.data };
};
const call = async (action: keyof typeof handlers, token: string | null, input: object) =>
  read(await handlers[action](new Request("http://local.test", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ v: 1, ...input }) })));

describe("message actions", () => {
  it("an admin tests a template, the sender delivers it to them alone, and they mark it read", async () => {
    const [boss, learner] = await Promise.all([person("admin"), signedInUser()]);
    clean.push(boss.removeRole);
    const { data } = await boss.client.from("templates").select("id, channel, title, body, updated_at").eq("event", "course_changes");
    const by = (channel: string) => data!.find((template) => template.channel === channel)!;
    expect((await call("test", learner.token, { templateId: by("email").id })).code).toBe("FORBIDDEN");
    for (const channel of ["email", "in_app"]) expect((await call("test", boss.token, { templateId: by(channel).id })).data).toEqual({ channel });

    const sent: Email[] = [];
    const mailer = { send: async (email: Email) => { sent.push(email); return { outcome: "sent" as const, providerId: "made-up" }; } };
    const links = { siteUrl: "https://site.test", unsubscribeUrl: "https://api.test/unsubscribe", unsubscribeSecret: secret };
    const start = (handle: ReturnType<typeof createHandler>, signature: string, time: string) =>
      handle(new Request("http://local.test", { method: "POST", headers: { "x-sender-timestamp": time, "x-sender-signature": signature }, body: "{}" })).then(read);
    const time = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", secret).update(`send-emails:${time}`).digest("hex");
    expect((await start(createHandler(sendEmails(admin, secret, null), testPorts()), signature, time)).code).toBe("FEATURE_DISABLED"); // and no try is used up
    const sender = createHandler(sendEmails(admin, secret, { mailer, links }), testPorts());
    expect((await start(sender, "0".repeat(64), time)).code).toBe("UNAUTHENTICATED");
    // Another test file may be holding the email for a moment, so ask until it has gone.
    await expect.poll(async () => { await start(sender, signature, time); return (await boss.client.rpc("email_log", { p_status: "sent" })).data!.some((row: { title: string }) => row.title === `Test: ${by("email").title}`); }, { timeout: 15_000 }).toBe(true);

    expect((await call("mark", learner.token, { notificationId: null })).data).toEqual({ count: 0 });
    const mine = await boss.client.from("notifications").select("id").eq("event", "template_test").is("read_at", null);
    expect(mine.data).toHaveLength(1);
    expect((await call("mark", boss.token, { notificationId: mine.data![0]!.id })).data).toEqual({ count: 1 });
    expect((await boss.client.from("notifications").select("id").eq("event", "template_test").is("read_at", null)).data).toEqual([]);
  });

  it("two people editing one template: the second is told, and nothing is lost", async () => {
    const boss = await person("admin");
    clean.push(boss.removeRole);
    const { data: old } = await boss.client.from("templates").select("id, title, body, updated_at").eq("event", "course_unpublished").eq("channel", "in_app").single();
    const save = (title: string, seen = old!.updated_at) => call("save", boss.token, { templateId: old!.id, title, body: old!.body, seen });
    expect((await save("About {nothing}")).code).toBe("VALIDATION_FAILED");
    const both = await Promise.all([save("First title"), save("Second title")]);
    expect(both.map(({ code }) => code).sort()).toEqual(["INVALID_STATE", null].sort());
    const { updatedAt } = both.find(({ code }) => code === null)!.data;
    expect((await save(old!.title, updatedAt as string)).code).toBeNull(); // put back
  });

  it("one click withdraws the marketing consent, without signing in, and only for that person", async () => {
    const [one, other] = await Promise.all([signedInUser(), signedInUser()]);
    for (const { token } of [one, other]) expect((await call("consent", token, { purpose: "marketing_email", granted: true })).code).toBeNull();
    expect((await call("unsubscribe", null, { token: `${one.id}.${"0".repeat(64)}` })).code).toBe("NOT_FOUND");
    const open = async (user: typeof one) => (await user.client.from("consents").select("id").is("withdrawn_at", null)).data!.length;
    expect([await open(one), await open(other)]).toEqual([1, 1]);
    const url = `http://local.test/?token=${await unsubscribeToken(secret, one.id)}`;
    const press = () => handlers.unsubscribe(new Request(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" }));
    expect((await press()).status).toBe(200);
    expect((await press()).status).toBe(200); // pressing again is fine
    expect([await open(one), await open(other)]).toEqual([0, 1]);
  });
});
