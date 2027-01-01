import { afterAll, describe, expect, it } from "vitest";
import type { Email, EmailResult } from "../../supabase/functions/_shared/email.ts";
import { deliverEmails } from "../../supabase/functions/_shared/email-delivery.ts";
import { admin, person, signedInUser } from "./local";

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
    await Promise.all([1, 2].map(() => deliverEmails(admin, answer({ outcome: "retry", error: "no_answer" }), "https://site.test", 100)));
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toMatchObject({ subject: "You were given the role Creator", text: expect.stringContaining("https://site.test/learn/settings") });
    // It now waits 5 minutes, so nothing goes out at once.
    await deliverEmails(admin, answer({ outcome: "sent", providerId: "made-up" }), "https://site.test", 100);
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
