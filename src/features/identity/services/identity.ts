import { z } from "zod";
import { ActionError, callPublicAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import type { SignInForm, SignUpForm } from "../schemas/identity";

const session = z.object({ accessToken: z.string(), refreshToken: z.string() });
const confirmUrl = () => new URL("/confirm", window.location.origin).href;
const failed = () => new ActionError("NETWORK", t("identity.failed"));

export async function signIn(form: SignInForm, captchaToken?: string): Promise<void> {
  const tokens = session.parse(await callPublicAction("sign-in", { ...form, captchaToken }));
  const { error } = await browserDatabase().auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken });
  if (error) throw failed();
}

/** Answers the same whether or not the email already has an account. */
export async function signUp(form: SignUpForm, captchaToken?: string): Promise<void> {
  const { error } = await browserDatabase().auth.signUp({
    email: form.email, password: form.password,
    options: { data: { dob: form.dob }, emailRedirectTo: confirmUrl(), captchaToken },
  });
  if (error && error.code !== "user_already_exists") throw failed();
}

export async function requestReset(email: string, captchaToken?: string): Promise<void> {
  const { error } = await browserDatabase().auth.resetPasswordForEmail(email, { redirectTo: confirmUrl(), captchaToken });
  if (error && error.status !== 429) throw failed();
}

export async function openEmailLink(tokenHash: string, type: "email" | "recovery"): Promise<void> {
  const { error } = await browserDatabase().auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) throw new ActionError("INVALID_STATE", t("identity.confirm.expired"));
}

export async function setPassword(password: string): Promise<void> {
  const { error } = await browserDatabase().auth.updateUser({ password });
  if (error) throw new ActionError("VALIDATION_FAILED", t(error.code === "same_password" ? "identity.reset.same" : "identity.failed"));
  await browserDatabase().auth.signOut({ scope: "others" });
}

export async function signOut(): Promise<void> {
  const { error } = await browserDatabase().auth.signOut({ scope: "local" });
  if (error) throw failed();
}
