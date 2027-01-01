import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { Mailer } from "./email.ts";
import { deliverEmails, type Links } from "./email-delivery.ts";
import { AppError } from "./errors.ts";
import { isSenderCall, unsubscriber } from "./message-signatures.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const ipLimit = { max: 600, windowSeconds: HOUR };

/** Called by the database every minute while emails are waiting. `sending` is null until every key is set. */
export function sendEmails(admin: SupabaseClient, secret: string, sending: { mailer: Mailer; links: Links } | null): ActionConfig<z.ZodType> {
  return {
    action: "send-emails", input: z.unknown(), ipLimit,
    access: { kind: "webhook", verify: (request) => isSenderCall(secret, request.headers, Date.now() / 1000) },
    service() {
      // Before any email is taken, so none uses up a try.
      if (!sending) throw new AppError("FEATURE_DISABLED", "Email is not set up.");
      return deliverEmails(admin, sending.mailer, sending.links);
    },
  };
}

const markInput = z.strictObject({ notificationId: z.uuid().nullable() });
/** Null marks all of them. */
export function markRead(admin: SupabaseClient): ActionConfig<typeof markInput> {
  return {
    action: "mark-read", input: markInput, ipLimit, access: { kind: "user", permission: null, userLimit: { max: 600, windowSeconds: HOUR } },
    service: async ({ input, userId }) => ({ count: await callDatabase(admin, "mark_read", { p_user: userId, p_notification: input.notificationId }) }),
  };
}

const unsubscribeInput = z.strictObject({ token: z.string().max(200) });
export function unsubscribe(admin: SupabaseClient, secret: string): ActionConfig<typeof unsubscribeInput> {
  return {
    // Mail services press the button for many people from few addresses.
    action: "unsubscribe", duringMaintenance: true, input: unsubscribeInput, ipLimit: { max: 6000, windowSeconds: HOUR }, access: { kind: "public" },
    async service({ input, ip }) {
      const userId = await unsubscriber(secret, input.token);
      if (!userId) throw new AppError("NOT_FOUND", "This link is not complete. Use the link in the email again, or change your choice in Settings.");
      return await callDatabase(admin, "set_consent", { p_user: userId, p_purpose: "marketing_email", p_granted: false, p_ip: ip });
    },
  };
}
/** Mail apps send a form to the address in the email's header (RFC 8058). This turns it into our usual request. */
export function oneClick(handle: (request: Request) => Promise<Response>) {
  return (request: Request): Promise<Response> => {
    if (request.method !== "POST" || /^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return handle(request);
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.set("content-type", "application/json");
    return handle(new Request(request.url, { method: "POST", headers, body: JSON.stringify({ v: 1, token: new URL(request.url).searchParams.get("token") ?? "" }) }));
  };
}

const edit = { kind: "user" as const, permission: "notification.edit" };
const templateInput = z.strictObject({
  templateId: z.uuid(),
  title: z.string().trim().min(2, "Write 2 to 150 characters.").max(150, "Write 2 to 150 characters.").regex(/^[^\r\n]*$/, "Use one line."),
  body: z.string().trim().min(2, "Write 2 to 5,000 characters.").max(5000, "Write 2 to 5,000 characters."),
  seen: z.iso.datetime({ offset: true }),
});
export function saveTemplate(admin: SupabaseClient): ActionConfig<typeof templateInput> {
  return {
    action: "save-template", input: templateInput, ipLimit, access: { ...edit, userLimit: { max: 120, windowSeconds: HOUR } },
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "save_template", { p_user: userId, p_template: input.templateId, p_title: input.title, p_body: input.body, p_seen: input.seen, p_ip: ip, p_request_id: requestId }),
  };
}

const testInput = z.strictObject({ templateId: z.uuid() });
export function sendTest(admin: SupabaseClient): ActionConfig<typeof testInput> {
  return {
    action: "send-test", input: testInput, ipLimit, access: { ...edit, userLimit: { max: 20, windowSeconds: HOUR } },
    service: ({ input, userId, ip, requestId }) => callDatabase(admin, "send_test", { p_user: userId, p_template: input.templateId, p_ip: ip, p_request_id: requestId }),
  };
}
