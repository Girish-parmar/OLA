import type { SupabaseClient } from "@supabase/supabase-js";
import { callDatabase } from "./database.ts";
import type { Email, Mailer } from "./email.ts";
import { unsubscribeToken } from "./message-signatures.ts";

type Due = { id: string; user_id: string | null; address: string | null; title: string; body: string; path: string | null; category: string };
/** The website, the address of the unsubscribe function, and the secret that signs its links. */
export type Links = { siteUrl: string; unsubscribeUrl: string; unsubscribeSecret: string };
const GROUP = 5; // Resend allows 10 requests a second for the whole account.

const escape = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const anchor = (href: string, words: string) => `<p><a href="${escape(href)}">${escape(words)}</a></p>`;

/** The words are the same in both. Nothing in a message can become HTML. */
export async function writeEmail({ title, body, path, category, user_id }: Pick<Due, "title" | "body" | "path" | "category" | "user_id">, links: Links): Promise<Omit<Email, "id" | "to">> {
  const link = path ? new URL(path, links.siteUrl).href : null;
  const paragraphs = body.split(/\n{2,}/).map((part) => `<p>${escape(part).replaceAll("\n", "<br>")}</p>`);
  let text = link ? `${body}\n\n${link}` : body;
  let html = paragraphs.join("") + (link ? anchor(link, link) : "");
  let headers: Record<string, string> | undefined;
  if (category === "marketing") {
    if (!user_id) throw new Error("Marketing needs a person who can unsubscribe");
    const token = await unsubscribeToken(links.unsubscribeSecret, user_id);
    const page = new URL("/unsubscribe", links.siteUrl);
    const direct = new URL(links.unsubscribeUrl);
    for (const url of [page, direct]) url.searchParams.set("token", token);
    text += `\n\nStop these emails: ${page.href}`;
    html += anchor(page.href, "Stop these emails");
    headers = { "List-Unsubscribe": `<${direct.href}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  }
  return { subject: title, text, html: `<!doctype html><html lang="en"><body style="font-family:sans-serif;font-size:16px;line-height:1.5">${html}</body></html>`, headers };
}

/** Sends up to `limit` emails that are due. One that is refused never stops the others. */
export async function deliverEmails(admin: SupabaseClient, mailer: Mailer, links: Links, limit = 100): Promise<Record<"sent" | "retry" | "refused", number>> {
  const due = await callDatabase(admin, "claim_emails", { p_limit: limit }) as Due[];
  const count = { sent: 0, retry: 0, refused: 0 };
  for (let start = 0; start < due.length; start += GROUP) {
    const began = Date.now();
    await Promise.all(due.slice(start, start + GROUP).map(async (email) => {
      const result = email.address ? await mailer.send({ id: email.id, to: email.address, ...await writeEmail(email, links) }) : { outcome: "refused" as const, error: "no_address" };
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
