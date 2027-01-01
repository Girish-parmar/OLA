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
import { useNewRecoveryCodes, useRemoveAuthenticator, useStartSetup, useTwoStep, useVerifyCode, useVerifyRecoveryCode } from "../hooks/use-identity";
import { type CodeForm, codeSchema, recoverySchema, type TwoStepState } from "../schemas/identity";
import { Page } from "./page-frame";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

/** Asks for the app's code, or a recovery code. Used at sign-in and before a password change. */
export function CodeCheck({ factorId, onDone }: { factorId: string; onDone: () => void }) {
  const [recovery, setRecovery] = useState(false);
  return (
    <div className="grid gap-4">
      {recovery ? <RecoveryForm onDone={onDone} /> : <CodeField factorId={factorId} onDone={onDone} />}
      <Button variant="quiet" className="justify-self-start px-0" onClick={() => setRecovery((value) => !value)}>
        {t(recovery ? "identity.twoStep.useApp" : "identity.twoStep.useRecovery")}
      </Button>
    </div>
  );
}

function CodeField({ factorId, onDone }: { factorId: string; onDone: () => void }) {
  const verify = useVerifyCode();
  const { register, handleSubmit, formState: { errors } } = useForm<CodeForm>({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } });
  const submit = handleSubmit(({ code }) => verify.mutate({ factorId, code }, { onSuccess: onDone }));
  return (
    <form noValidate method="post" onSubmit={submit} className="grid gap-4">
      <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required label={t("identity.twoStep.code")} hint={t("identity.twoStep.codeHint")} error={message(errors.code)} {...register("code")} />
      {verify.error && <p role="alert" className="text-danger">{verify.error.message}</p>}
      <Button type="submit" disabled={verify.isPending || verify.isSuccess}>{t("identity.twoStep.verify")}</Button>
    </form>
  );
}

function RecoveryForm({ onDone }: { onDone: () => void }) {
  const verify = useVerifyRecoveryCode();
  const { register, handleSubmit, formState: { errors } } = useForm<CodeForm>({ resolver: zodResolver(recoverySchema), defaultValues: { code: "" } });
  const submit = handleSubmit(({ code }) => verify.mutate(code, { onSuccess: onDone }));
  return (
    <form noValidate method="post" onSubmit={submit} className="grid gap-4">
      <Input autoComplete="off" spellCheck={false} required label={t("identity.twoStep.recovery")} hint={t("identity.twoStep.recoveryHint")} error={message(errors.code)} {...register("code")} />
      {verify.error && <p role="alert" className="text-danger">{verify.error.message}</p>}
      <Button type="submit" disabled={verify.isPending || verify.isSuccess}>{t("identity.twoStep.verify")}</Button>
    </form>
  );
}

/** `next` is the page that asked for the code. */
export function TwoStep({ next }: { next: string }) {
  const state = useTwoStep();
  const router = useRouter();
  const goHome = () => { router.replace(next); router.refresh(); };
  if (state.isError) return <StateMessage level="h1" title={t("identity.twoStep.title")} body={t("identity.failed")} action={<Button onClick={() => void state.refetch()}>{t("error.server.action")}</Button>} />;
  if (!state.data) return <Page title={t("identity.twoStep.title")}><p role="status">{t("ui.loading")}</p></Page>;
  return <Steps state={state.data} goHome={goHome} />;
}

function Steps({ state, goHome }: { state: TwoStepState; goHome: () => void }) {
  // Chosen once, so the screen does not jump away while recovery codes are showing.
  const [view] = useState(() => (!state.factorId ? "setup" : state.secondStepDone ? "manage" : "verify"));
  if (view === "setup") return <Setup required={state.required} onDone={goHome} />;
  if (view === "verify") return <Page title={t("identity.twoStep.title")}><CodeCheck factorId={state.factorId!} onDone={goHome} /></Page>;
  return <Manage state={state} />;
}

function Setup({ required, onDone }: { required: boolean; onDone: () => void }) {
  const start = useStartSetup();
  const codes = useNewRecoveryCodes();
  const [verified, setVerified] = useState(false);
  if (verified) {
    return (
      <Page title={t("identity.twoStep.saveTitle")}>
        {codes.data ? <Codes codes={codes.data} onDone={onDone} /> : codes.isError ? (
          <><p role="alert" className="text-danger">{t("identity.twoStep.noCodes")}</p><Button onClick={onDone}>{t("identity.confirm.continue")}</Button></>
        ) : <p role="status">{t("ui.loading")}</p>}
      </Page>
    );
  }
  return (
    <Page title={t("identity.twoStep.setupTitle")}>
      <p className="text-muted">{t(required ? "identity.twoStep.required" : "identity.twoStep.optional")}</p>
      {start.data ? (
        <>
          <p>{t("identity.twoStep.scan")}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: image made by Supabase */}
          <img src={start.data.qr} alt={t("identity.twoStep.qrAlt")} width={200} height={200} className="justify-self-center rounded-card bg-white p-2" />
          <p className="text-sm text-muted">{t("identity.twoStep.manual")} <code className="font-semibold text-foreground wrap-anywhere">{start.data.secret}</code></p>
          <CodeField factorId={start.data.factorId} onDone={() => { setVerified(true); codes.mutate(); }} />
        </>
      ) : (
        <>
          {start.error && <p role="alert" className="text-danger">{start.error.message}</p>}
          <Button disabled={start.isPending} onClick={() => start.mutate()}>{t("identity.twoStep.start")}</Button>
          <p><Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">{t("identity.twoStep.later")}</Link></p>
        </>
      )}
    </Page>
  );
}

function Codes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <>
      <p>{t("identity.twoStep.saveBody")}</p>
      <ul className="grid grid-cols-1 gap-2 rounded-card border border-line bg-surface p-4 sm:grid-cols-2">
        {codes.map((code) => <li key={code}><code className="font-semibold wrap-anywhere">{code}</code></li>)}
      </ul>
      <Button onClick={onDone}>{t("identity.twoStep.saved")}</Button>
    </>
  );
}

function Manage({ state }: { state: TwoStepState }) {
  const codes = useNewRecoveryCodes();
  const remove = useRemoveAuthenticator();
  if (codes.data) return <Page title={t("identity.twoStep.saveTitle")}><Codes codes={codes.data} onDone={() => codes.reset()} /></Page>;
  return (
    <Page title={t("identity.twoStep.onTitle")}>
      <p className="text-muted">{t("identity.twoStep.onBody")}</p>
      {(codes.error || remove.error) && <p role="alert" className="text-danger">{(codes.error ?? remove.error)!.message}</p>}
      <Button variant="secondary" disabled={codes.isPending} onClick={() => codes.mutate()}>{t("identity.twoStep.newCodes")}</Button>
      {/* Required roles set up the new app straight away, on this same screen. */}
      <Button
        variant="danger" disabled={remove.isPending}
        onClick={() => remove.mutate(state.factorId!, { onSuccess: () => window.location.reload() })}
      >
        {t(state.required ? "identity.twoStep.replace" : "identity.twoStep.off")}
      </Button>
    </Page>
  );
}
