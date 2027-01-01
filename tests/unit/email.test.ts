import { describe, expect, it, vi } from "vitest";
import { resend } from "../../supabase/functions/_shared/email.ts";
import { unsubscriber } from "../../supabase/functions/_shared/message-signatures.ts";
import { writeEmail } from "../../supabase/functions/_shared/email-delivery.ts";

const email = { id: "message-1", to: "a@example.test", subject: "Hello", text: "Text", html: "<p>Text</p>" };
const answering = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
const mailer = (request: typeof fetch) => resend({ apiKey: "made-up", from: "Academy <no-reply@example.test>" }, request);

describe("the email service", () => {
  it("sends with the message's own key, so a repeat is not sent twice", async () => {
    const request = answering(200, { id: "provider-1" });
    expect(await mailer(request).send(email)).toEqual({ outcome: "sent", providerId: "provider-1" });
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init!.headers).toMatchObject({ "Idempotency-Key": "message-1", Authorization: "Bearer made-up" });
    expect(JSON.parse(init!.body as string)).toEqual({ from: "Academy <no-reply@example.test>", to: ["a@example.test"], subject: "Hello", text: "Text", html: "<p>Text</p>" });
  });

  it.each([
    [429, "rate_limit_exceeded", "retry"], [500, "application_error", "retry"], [409, "concurrent_idempotent_requests", "retry"],
    [401, "missing_api_key", "retry"], [403, "validation_error", "retry"],
    [400, "validation_error", "refused"], [422, "invalid_parameter", "refused"], [409, "invalid_idempotent_request", "refused"],
  ])("%i %s: %s", async (status, name, outcome) => {
    expect(await mailer(answering(status, { name, message: "a@example.test is wrong" })).send(email)).toEqual({ outcome, error: `${status} ${name}` });
  });

  it("tries again after no answer or an unreadable one", async () => {
    expect(await mailer(vi.fn<typeof fetch>(async () => { throw new Error("down"); })).send(email)).toEqual({ outcome: "retry", error: "no_answer" });
    expect(await mailer(answering(502, "<html>")).send(email)).toEqual({ outcome: "retry", error: "502 unknown" });
  });
});

const links = { siteUrl: "https://site.test", unsubscribeUrl: "https://api.site.test/functions/v1/unsubscribe", unsubscribeSecret: "u".repeat(32) };
const plain = { category: "security", user_id: "00000000-0000-4000-8000-000000000021" };
describe("the written email", () => {
  it("marketing carries a link and a one-click header that name the person, signed", async () => {
    const { html, text, headers } = await writeEmail({ ...plain, category: "marketing", title: "T", body: "Offer", path: null }, links);
    const url = new URL(headers!["List-Unsubscribe"]!.slice(1, -1));
    expect(url.origin + url.pathname).toBe("https://api.site.test/functions/v1/unsubscribe");
    expect(headers!["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(await unsubscriber(links.unsubscribeSecret, url.searchParams.get("token")!)).toBe(plain.user_id);
    expect(text).toContain("Stop these emails: https://site.test/unsubscribe?token=");
    expect(html).toContain(">Stop these emails</a>");
  });
  it("marketing to someone who cannot unsubscribe is an error", async () => {
    await expect(writeEmail({ category: "marketing", user_id: null, title: "T", body: "B", path: null }, links)).rejects.toThrow();
  });

  it("never turns a value into HTML", async () => {
    const { html, text, headers } = await writeEmail({ ...plain, title: "T", body: 'A <script>"x"</script> & co\n\nSecond', path: null }, links);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&#60;script&#62;&#34;x&#34;&#60;/script&#62; &#38; co</p><p>Second</p>");
    expect(text).toContain('<script>"x"</script>');
    expect(html).not.toContain("<a ");
    expect(headers).toBeUndefined(); // only marketing can be unsubscribed from
  });
  it("links to our own site only", async () => {
    const { html, text } = await writeEmail({ ...plain, title: "T", body: "Body", path: "/admin/legal" }, links);
    expect(text).toBe("Body\n\nhttps://site.test/admin/legal");
    expect(html).toContain('href="https://site.test/admin/legal"');
  });
});
