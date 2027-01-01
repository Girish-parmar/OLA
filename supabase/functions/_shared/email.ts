export type Email = { id: string; to: string; subject: string; text: string; html: string; headers?: Record<string, string> };
/** `retry` is for anything that may work later, including a wrong key, which staff can fix. */
export type EmailResult = { outcome: "sent"; providerId: string } | { outcome: "retry" | "refused"; error: string };
/** The email service, behind one small interface so it can be swapped. */
export type Mailer = { send(email: Email): Promise<EmailResult> };

/** `id` goes along as the idempotency key: for 24 hours Resend sends the same message only once. */
export function resend({ apiKey, from }: { apiKey: string; from: string }, request: typeof fetch = fetch): Mailer {
  return {
    async send({ id, to, subject, text, html, headers }) {
      try {
        const response = await request("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": id },
          body: JSON.stringify({ from, to: [to], subject, text, html, headers }),
          signal: AbortSignal.timeout(10_000),
        });
        const answer = await response.json().catch(() => ({})) as { id?: unknown; name?: unknown };
        if (response.ok) return { outcome: "sent", providerId: typeof answer.id === "string" ? answer.id : "" };
        // Only the short code is kept: the full message can repeat the address.
        const name = typeof answer.name === "string" && /^[a-z_]{1,60}$/.test(answer.name) ? answer.name : "unknown";
        const final = response.status === 400 || response.status === 422 || name === "invalid_idempotent_request";
        return { outcome: final ? "refused" : "retry", error: `${response.status} ${name}` };
      } catch {
        return { outcome: "retry", error: "no_answer" };
      }
    },
  };
}
