import type { SupabaseClient } from "@supabase/supabase-js";
import { callDatabase } from "./database.ts";
import type { Mailer } from "./email.ts";

type Due = { id: string; address: string | null; title: string; body: string; path: string | null };
const GROUP = 5; // Resend allows 10 requests a second for the whole account.

const escape = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** The words are the same in both. Nothing in a message can become HTML. */
export function writeEmail({ title, body, path }: Pick<Due, "title" | "body" | "path">, siteUrl: string): { subject: string; text: string; html: string } {
  const link = path ? new URL(path, siteUrl).href : null;
  const paragraphs = body.split(/\n{2,}/).map((part) => `<p>${escape(part).replaceAll("\n", "<br>")}</p>`);
  return {
    subject: title,
    text: link ? `${body}\n\n${link}` : body,
    html: `<!doctype html><html lang="en"><body style="font-family:sans-serif;font-size:16px;line-height:1.5">${paragraphs.join("")}${link ? `<p><a href="${escape(link)}">${escape(link)}</a></p>` : ""}</body></html>`,
  };
}

/** Sends up to `limit` emails that are due. One that fails never stops the others. */
export async function deliverEmails(admin: SupabaseClient, mailer: Mailer, siteUrl: string, limit = 50): Promise<Record<"sent" | "retry" | "refused", number>> {
  const due = await callDatabase(admin, "claim_emails", { p_limit: limit }) as Due[];
  const count = { sent: 0, retry: 0, refused: 0 };
  for (let start = 0; start < due.length; start += GROUP) {
    const began = Date.now();
    await Promise.all(due.slice(start, start + GROUP).map(async (email) => {
      const result = email.address ? await mailer.send({ id: email.id, to: email.address, ...writeEmail(email, siteUrl) }) : { outcome: "refused" as const, error: "no_address" };
      count[result.outcome] += 1;
      await callDatabase(admin, "finish_email", {
        p_id: email.id, p_outcome: result.outcome, p_provider_id: result.outcome === "sent" ? result.providerId : null, p_error: result.outcome === "sent" ? null : result.error,
      });
    }));
    const rest = 1000 - (Date.now() - began);
    if (start + GROUP < due.length && rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
  }
  return count;
}
