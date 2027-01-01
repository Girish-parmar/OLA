import { describe, expect, it, vi } from "vitest";
import { resend } from "../../supabase/functions/_shared/email.ts";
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

describe("the written email", () => {
  it("never turns a value into HTML", () => {
    const { html, text } = writeEmail({ title: "T", body: 'A <script>"x"</script> & co\n\nSecond', path: null }, "https://site.test");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&#60;script&#62;&#34;x&#34;&#60;/script&#62; &#38; co</p><p>Second</p>");
    expect(text).toContain('<script>"x"</script>');
    expect(html).not.toContain("<a ");
  });
  it("links to our own site only", () => {
    const { html, text } = writeEmail({ title: "T", body: "Body", path: "/admin/legal" }, "https://site.test");
    expect(text).toBe("Body\n\nhttps://site.test/admin/legal");
    expect(html).toContain('href="https://site.test/admin/legal"');
  });
});
