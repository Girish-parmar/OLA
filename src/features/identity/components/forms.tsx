"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t, type TextKey } from "@/lib/i18n";
import { withNext } from "@/lib/routes";
import { useConfirmLink, useResetRequest, useSetPassword, useSignIn, useSignUp, useTwoStep } from "../hooks/use-identity";
import { CodeCheck } from "./two-step";
import {
  latestAdultBirthDate, type PasswordForm, passwordSchema, type ResetForm, resetSchema,
  type SignInForm as SignInValues, signInSchema, type SignUpForm as SignUpValues, signUpSchema,
} from "../schemas/identity";
import { Captcha } from "./captcha";
import { Page } from "./page-frame";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);
const linkStyle = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

/** Goes home, or to the page asked for, and renders it again, so the header sees the new session. */
function useGoHome(next = "/") {
  const router = useRouter();
  return () => { router.replace(next); router.refresh(); };
}

/** A failed try uses up the CAPTCHA token, so each submit asks for a new one. */
function useCaptcha() {
  const [token, setToken] = useState<string>();
  const [round, setRound] = useState(0);
  return { token, element: <Captcha round={round} onToken={setToken} />, renew: () => setRound((value) => value + 1) };
}

export function SignInForm({ next }: { next: string }) {
  const signIn = useSignIn();
  const goHome = useGoHome(next);
  const router = useRouter();
  const captcha = useCaptcha();
  const { register, handleSubmit, formState: { errors } } = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const submit = handleSubmit((form) =>
    signIn.mutate({ ...form, captchaToken: captcha.token }, { onSuccess: (step) => (step === "done" ? goHome() : router.push(withNext("/two-step", next))), onError: captcha.renew }));
  return (
    <Page title={t("identity.signIn.title")}>
      <form noValidate method="post" onSubmit={submit} className="grid gap-4">
        <Input type="email" autoComplete="username" required label={t("identity.email")} error={message(errors.email)} {...register("email")} />
        <Input type="password" autoComplete="current-password" required label={t("identity.password")} error={message(errors.password)} {...register("password")} />
        {captcha.element}
        {signIn.error && <p role="alert" className="text-danger">{signIn.error.message}</p>}
        <Button type="submit" disabled={signIn.isPending || signIn.isSuccess}>{signIn.isPending || signIn.isSuccess ? t("identity.signIn.busy") : t("identity.signIn.submit")}</Button>
      </form>
      <p className="flex flex-wrap gap-x-6"><Link href="/reset" className={linkStyle}>{t("identity.signIn.forgot")}</Link><Link href="/sign-up" className={linkStyle}>{t("identity.signUp.title")}</Link></p>
    </Page>
  );
}

export function SignUpForm() {
  const signUp = useSignUp();
  const captcha = useCaptcha();
  const { register, handleSubmit, formState: { errors } } = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema), defaultValues: { email: "", password: "", dob: "" } });
  const submit = handleSubmit((form) => signUp.mutate({ ...form, captchaToken: captcha.token }, { onError: captcha.renew }));
  if (signUp.isSuccess) return <StateMessage level="h1" title={t("identity.checkEmail.title")} body={t("identity.signUp.sent")} />;
  return (
    <Page title={t("identity.signUp.title")}>
      <form noValidate method="post" onSubmit={submit} className="grid gap-4">
        <Input type="email" autoComplete="email" required label={t("identity.email")} error={message(errors.email)} {...register("email")} />
        <Input type="password" autoComplete="new-password" required label={t("identity.password")} hint={t("identity.passwordHint")} error={message(errors.password)} {...register("password")} />
        <Input type="date" autoComplete="bday" required min="1900-01-01" max={latestAdultBirthDate()} label={t("identity.dob")} hint={t("identity.dobHint")} error={message(errors.dob)} {...register("dob")} />
        <p className="text-sm text-muted">{t("legal.signUp")} <Link href="/legal/privacy" className="font-semibold text-primary underline">{t("legal.privacy")}</Link>, <Link href="/legal/terms" className="font-semibold text-primary underline">{t("legal.terms")}</Link></p>
        {captcha.element}
        {signUp.error && <p role="alert" className="text-danger">{signUp.error.message}</p>}
        <Button type="submit" disabled={signUp.isPending}>{signUp.isPending ? t("ui.saving") : t("identity.signUp.submit")}</Button>
      </form>
      <p><Link href="/sign-in" className={linkStyle}>{t("identity.signUp.have")}</Link></p>
    </Page>
  );
}

export function ResetRequestForm() {
  const reset = useResetRequest();
  const captcha = useCaptcha();
  const { register, handleSubmit, formState: { errors } } = useForm<ResetForm>({ resolver: zodResolver(resetSchema), defaultValues: { email: "" } });
  const submit = handleSubmit((form) => reset.mutate({ ...form, captchaToken: captcha.token }, { onError: captcha.renew }));
  if (reset.isSuccess) return <StateMessage level="h1" title={t("identity.checkEmail.title")} body={t("identity.reset.sent")} />;
  return (
    <Page title={t("identity.reset.title")}>
      <form noValidate method="post" onSubmit={submit} className="grid gap-4">
        <Input type="email" autoComplete="email" required label={t("identity.email")} error={message(errors.email)} {...register("email")} />
        {captcha.element}
        {reset.error && <p role="alert" className="text-danger">{reset.error.message}</p>}
        <Button type="submit" disabled={reset.isPending}>{reset.isPending ? t("ui.saving") : t("identity.reset.submit")}</Button>
      </form>
    </Page>
  );
}

/** The page an email link opens. Nothing happens until the button is pressed. */
export function ConfirmLink({ tokenHash, type }: { tokenHash: string; type: "email" | "recovery" }) {
  const confirm = useConfirmLink();
  const goHome = useGoHome();
  if (confirm.isSuccess && type === "recovery") return <NewPassword />;
  if (confirm.isSuccess) return <StateMessage level="h1" title={t("identity.confirm.done")} body={t("identity.confirm.doneBody")} action={<Button onClick={goHome}>{t("identity.confirm.continue")}</Button>} />;
  return (
    <Page title={t(type === "recovery" ? "identity.reset.title" : "identity.confirm.title")}>
      {confirm.error && <p role="alert" className="text-danger">{confirm.error.message}</p>}
      <Button disabled={confirm.isPending} onClick={() => confirm.mutate({ tokenHash, type })}>{t(type === "recovery" ? "identity.confirm.continue" : "identity.confirm.submit")}</Button>
    </Page>
  );
}

function NewPassword() {
  const twoStep = useTwoStep();
  if (twoStep.isError) return <StateMessage level="h1" title={t("identity.failed")} body={t("error.server.body")} />;
  if (!twoStep.data) return <p role="status">{t("ui.loading")}</p>;
  // Supabase only changes the password of a two-step account after the code.
  if (twoStep.data.factorId && !twoStep.data.secondStepDone) return <Page title={t("identity.twoStep.title")}><CodeCheck factorId={twoStep.data.factorId} onDone={() => void twoStep.refetch()} /></Page>;
  return <PasswordFields />;
}

function PasswordFields() {
  const save = useSetPassword();
  const goHome = useGoHome();
  const { register, handleSubmit, formState: { errors } } = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema), defaultValues: { password: "" } });
  const submit = handleSubmit(({ password }) => save.mutate(password));
  if (save.isSuccess) return <StateMessage level="h1" title={t("identity.reset.done")} body={t("identity.reset.doneBody")} action={<Button onClick={goHome}>{t("identity.confirm.continue")}</Button>} />;
  return (
    <Page title={t("identity.reset.newTitle")}>
      <form noValidate method="post" onSubmit={submit} className="grid gap-4">
        <Input type="password" autoComplete="new-password" required label={t("identity.reset.newPassword")} hint={t("identity.passwordHint")} error={message(errors.password)} {...register("password")} />
        {save.error && <p role="alert" className="text-danger">{save.error.message}</p>}
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t("ui.saving") : t("identity.reset.save")}</Button>
      </form>
    </Page>
  );
}
