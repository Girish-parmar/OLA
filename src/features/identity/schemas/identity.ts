import { z } from "zod";

export const email = z.string().trim().max(254, "identity.error.email").pipe(z.email("identity.error.email"));
export const newPassword = z.string().min(10, "identity.error.passwordShort").max(72, "identity.error.passwordLong");

/** The latest date of birth that is 18 or older today, in India. */
export function latestAdultBirthDate(now = new Date()): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
  const [year, month, day] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year! - 18, month! - 1, day));
  // 29 February has no match 18 years earlier. Use the 28th, as the database does.
  if (date.getUTCMonth() !== month! - 1) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

export const signInSchema = z.object({ email, password: z.string().min(1, "identity.error.passwordEmpty").max(72, "identity.error.passwordLong") });
export type SignInForm = z.output<typeof signInSchema>;

export const signUpSchema = z.object({
  email,
  password: newPassword,
  dob: z.iso.date("identity.error.dob")
    .refine((date) => date >= "1900-01-01", "identity.error.dob")
    .refine((date) => date <= latestAdultBirthDate(), "identity.error.under18"),
});
export type SignUpForm = z.output<typeof signUpSchema>;

export const resetSchema = z.object({ email });
export type ResetForm = z.output<typeof resetSchema>;
export const passwordSchema = z.object({ password: newPassword });
export type PasswordForm = z.output<typeof passwordSchema>;

export const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "identity.error.code") });
export type CodeForm = z.output<typeof codeSchema>;
export const recoverySchema = z.object({ code: z.string().trim().min(6, "identity.error.recovery").max(64, "identity.error.recovery") });

export type TwoStepState = { required: boolean; step: "setup" | "verify" | "done"; factorId: string | null; secondStepDone: boolean };

export const deviceSchema = z.object({ id: z.uuid(), label: z.string(), last_seen_at: z.string(), current: z.boolean() });
export type Device = z.output<typeof deviceSchema>;

export const nameSchema = z.object({ name: z.string().trim().min(2, "profile.error").max(120, "profile.error").regex(/^\P{Cc}*$/u, "profile.error") });
export type NameForm = z.output<typeof nameSchema>;

export const addressSchema = z.object({ address: z.string().trim().min(2, "creatorProfile.error").max(120, "creatorProfile.error").regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "creatorProfile.error") });
export type AddressForm = z.output<typeof addressSchema>;
