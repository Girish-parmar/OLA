import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import { AppError } from "./errors.ts";
import { sha256 } from "./http.ts";
import type { ActionConfig } from "./pipeline.ts";

const signInInput = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(72),
  captchaToken: z.string().max(2048).optional(),
});

async function database<Row>(admin: SupabaseClient, name: string, args: Record<string, unknown>): Promise<Row[]> {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw new Error(`Database function ${name} failed (${error.code})`);
  return data as Row[];
}

/** `visitor` makes a new client with the public key, as a browser would. */
export function signIn(admin: SupabaseClient, visitor: () => SupabaseClient): ActionConfig<typeof signInInput> {
  return {
    action: "sign-in",
    duringMaintenance: true,
    access: { kind: "public" },
    ipLimit: { max: 30, windowSeconds: 300 },
    input: signInInput,
    async service({ input, ip, userAgent }) {
      const email = input.email.toLowerCase();
      const key = await sha256(email);
      const [attempt] = await database<{ allowed: boolean; retry_after_seconds: number }>(admin, "sign_in_attempt", { p_key: key });
      if (!attempt?.allowed) {
        throw new AppError("RATE_LIMITED", "Too many wrong tries. Wait 15 minutes, or reset your password.", attempt?.retry_after_seconds);
      }

      const { data, error } = await visitor().auth.signInWithPassword({
        email, password: input.password, options: { captchaToken: input.captchaToken },
      });
      if (error?.code === "invalid_credentials") throw new AppError("UNAUTHENTICATED", "The email or password is wrong.");
      if (error?.code === "email_not_confirmed") throw new AppError("FORBIDDEN", "Confirm your email first. Use the link we sent you.");
      if (error?.code === "captcha_failed") throw new AppError("VALIDATION_FAILED", "The security check failed. Try again.");
      if (error || !data.session) throw new Error(`Sign-in failed (${error?.code ?? "no session"})`);

      await database(admin, "sign_in_succeeded", { p_key: key });
      const claims = data.session.access_token.split(".")[1]!.replaceAll("-", "+").replaceAll("_", "/");
      const { session_id: session } = JSON.parse(atob(claims)) as { session_id: string };
      await database(admin, "note_sign_in", { p_session: session, p_agent: userAgent, p_ip: ip });
      return { accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
    },
  };
}

const revokeInput = z.union([z.strictObject({ deviceId: z.uuid() }), z.strictObject({ all: z.literal(true) })]);

/** A person signs out their own devices. */
export function revokeSession(admin: SupabaseClient): ActionConfig<typeof revokeInput> {
  return {
    action: "revoke-session",
    duringMaintenance: true,
    access: { kind: "user", permission: null, userLimit: { max: 30, windowSeconds: 3600 } },
    ipLimit: { max: 60, windowSeconds: 3600 },
    input: revokeInput,
    service: ({ input, userId, ip }) =>
      callDatabase(admin, "revoke_sessions", { p_user: userId, p_device: "deviceId" in input ? input.deviceId : null, p_ip: ip }),
  };
}
