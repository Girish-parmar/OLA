import { z } from "zod";
import { ActionError, callAction, callPublicAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import type { SignInForm, SignUpForm, TwoStepState } from "../schemas/identity";

const twoStep = z.object({ required: z.boolean(), step: z.enum(["setup", "verify", "done"]) });
const session = z.object({ accessToken: z.string(), refreshToken: z.string() });
const confirmUrl = () => new URL("/confirm", window.location.origin).href;
const failed = () => new ActionError("NETWORK", t("identity.failed"));

export async function signIn(form: SignInForm, captchaToken?: string): Promise<TwoStepState["step"]> {
  const tokens = session.parse(await callPublicAction("sign-in", { ...form, captchaToken }));
  const { error } = await browserDatabase().auth.setSession({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken });
  if (error) throw failed();
  return (await readTwoStep()).step;
}

export async function readTwoStep(): Promise<TwoStepState> {
  const database = browserDatabase();
  const [{ data, error }, factors] = await Promise.all([database.rpc("my_two_step"), database.auth.mfa.listFactors()]);
  if (error || factors.error) throw failed();
  const level = await database.auth.mfa.getAuthenticatorAssuranceLevel();
  return { ...twoStep.parse(data), factorId: factors.data.totp[0]?.id ?? null, secondStepDone: level.data?.currentLevel === "aal2" };
}

const wrongCode = (code: string | undefined) =>
  new ActionError("VALIDATION_FAILED", t(code === "mfa_recovery_codes_locked" ? "identity.twoStep.locked" : "identity.twoStep.wrong"));

/** A setup that was never finished is thrown away, so it can be started again. */
export async function startSetup(): Promise<{ factorId: string; qr: string; secret: string }> {
  const { mfa } = browserDatabase().auth;
  const factors = await mfa.listFactors();
  if (factors.error) throw failed();
  for (const factor of factors.data.all.filter((item) => item.factor_type === "totp" && item.status === "unverified")) {
    await mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await mfa.enroll({ factorType: "totp" });
  if (error) throw failed();
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyCode(factorId: string, code: string): Promise<void> {
  const { error } = await browserDatabase().auth.mfa.challengeAndVerify({ factorId, code });
  if (error) throw wrongCode(error.code);
}

export async function verifyRecoveryCode(code: string): Promise<void> {
  const { error } = await browserDatabase().auth.mfa.recoveryCodes.verify({ code });
  if (error) throw wrongCode(error.code);
}

/** Makes ten new codes. Any old ones stop working. */
export async function newRecoveryCodes(): Promise<string[]> {
  const { recoveryCodes } = browserDatabase().auth.mfa;
  const status = await recoveryCodes.getStatus();
  const result = status.data && "id" in status.data && status.data.id ? await recoveryCodes.regenerate() : await recoveryCodes.generate();
  if (result.error) throw failed();
  return result.data.codes;
}

export async function removeAuthenticator(factorId: string): Promise<void> {
  const { error } = await browserDatabase().auth.mfa.unenroll({ factorId });
  if (error) throw failed();
  await browserDatabase().auth.refreshSession();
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
  if (error?.code === "insufficient_aal") throw new ActionError("MFA_REQUIRED", t("identity.reset.needsCode"));
  if (error) throw new ActionError("VALIDATION_FAILED", t(error.code === "same_password" ? "identity.reset.same" : "identity.failed"));
  await browserDatabase().auth.signOut({ scope: "others" });
}

export async function signOut(): Promise<void> {
  const { error } = await browserDatabase().auth.signOut({ scope: "local" });
  if (error) throw failed();
}

/** Signs out one of your own devices, or all of them including this one. */
export async function revokeSessions(target: { deviceId: string } | { all: true }): Promise<void> {
  await callAction("revoke-session", target);
  if ("all" in target) await browserDatabase().auth.signOut({ scope: "local" });
}
