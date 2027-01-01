import { z } from "zod";
import { browserDatabase } from "./supabase-browser";
import { env } from "./env";
import { t } from "./i18n";

const envelope = z.object({
  ok: z.boolean(),
  data: z.unknown(),
  error: z.object({ code: z.string(), message: z.string() }).nullable(),
  requestId: z.string(),
});

/** The message is written for the user. */
export class ActionError extends Error {
  constructor(readonly code: string, message: string, readonly requestId?: string) {
    super(message);
    this.name = "ActionError";
  }
}

/** Calls an Edge Function as the signed-in user. With a key, sending it twice does it once. `keepalive` lets a small one finish after the page closes. */
export async function callAction(action: string, input: Record<string, unknown>, key?: string, keepalive = false): Promise<unknown> {
  const { data } = await browserDatabase().auth.getSession();
  if (!data.session) throw new ActionError("UNAUTHENTICATED", t("ui.signedOut"));
  return send(action, input, data.session.access_token, key, keepalive);
}

/** Calls an Edge Function that needs no session, such as sign-in. */
export const callPublicAction = (action: string, input: Record<string, unknown>) => send(action, input, env.supabaseKey);

/** For actions that visitors may use too: sends the session when there is one. */
export async function callOptionalAction(action: string, input: Record<string, unknown>): Promise<unknown> {
  const { data } = await browserDatabase().auth.getSession();
  return send(action, input, data.session?.access_token ?? env.supabaseKey);
}

async function send(action: string, input: Record<string, unknown>, token: string, key?: string, keepalive = false): Promise<unknown> {
  let answer: z.output<typeof envelope>;
  try {
    const response = await fetch(`${env.supabaseUrl}/functions/v1/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: env.supabaseKey, Authorization: `Bearer ${token}`, ...(key && { "Idempotency-Key": key }) },
      body: JSON.stringify({ v: 1, ...input }),
      keepalive,
      signal: AbortSignal.timeout(20_000),
    });
    answer = envelope.parse(await response.json());
  } catch {
    throw new ActionError("NETWORK", t("ui.actionFailed"));
  }
  if (answer.error) throw new ActionError(answer.error.code, answer.error.message, answer.requestId);
  return answer.data;
}
