"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t, type TextKey } from "@/lib/i18n";
import { useCreateDataRequest, useExportConsents, usePrivacy, useSetConsent } from "../hooks/use-legal";
import { CONSENT_PURPOSES, type DataRequest, REQUEST_KINDS, type RequestForm, requestSchema } from "../schemas/legal";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);
const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const failed = (error: Error) => { toast.error(error.message); };

function download(content: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: "consent-history.json" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function PrivacySettings() {
  const privacy = usePrivacy();
  const consent = useSetConsent();
  const history = useExportConsents();
  return (
    <section aria-labelledby="privacy" className="grid gap-4">
      <h2 id="privacy" className="text-xl font-bold">{t("legal.settings.title")}</h2>
      {privacy.isError && <StateMessage title={t("legal.settings.failed")} body={t("error.server.body")} action={<Button onClick={() => void privacy.refetch()}>{t("error.server.action")}</Button>} />}
      {!privacy.data && !privacy.isError && <p role="status">{t("ui.loading")}</p>}
      {privacy.data && (
        <>
          {CONSENT_PURPOSES.map((purpose) => (
            <label key={purpose} className="flex min-h-11 items-start gap-3">
              <input type="checkbox" className="mt-1 size-5 shrink-0" disabled={consent.isPending}
                checked={consent.isPending && consent.variables.purpose === purpose ? consent.variables.granted : privacy.data.consents.includes(purpose)}
                onChange={(event) => {
                  const granted = event.target.checked;
                  consent.mutate({ purpose, granted }, { onSuccess: () => { toast.success(t(granted ? "legal.consent.on" : "legal.consent.off")); }, onError: failed });
                }} />
              {t(`legal.consent.${purpose}`)}
            </label>
          ))}
          <p className="text-sm text-muted">{t("legal.consent.hint")}</p>
          <Button variant="secondary" className="justify-self-start" disabled={history.isPending} onClick={() => history.mutate(undefined, { onSuccess: download, onError: failed })}>{t("legal.export.submit")}</Button>
          <DataRequests requests={privacy.data.requests} />
        </>
      )}
    </section>
  );
}

function DataRequests({ requests }: { requests: DataRequest[] }) {
  const create = useCreateDataRequest();
  const { register, handleSubmit, reset, control, formState: { errors } } = useForm<RequestForm>({ resolver: zodResolver(requestSchema), defaultValues: { details: "" } });
  const kind = useWatch({ control, name: "kind" });
  const submit = handleSubmit((form) => create.mutate(form, { onSuccess: () => { reset(); toast.success(t("legal.request.sent")); } }));
  return (
    <>
      <h3 className="text-lg font-semibold">{t("legal.request.title")}</h3>
      {requests.length > 0 && (
        <ul className="grid gap-2">
          {requests.map((request) => (
            <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-4">
              <span className="grid">
                <strong>{t(`legal.request.${request.kind}`)}</strong>
                {(request.status === "received" || request.status === "in_progress") && <span className="text-sm text-muted">{t("legal.request.due", { date: day.format(new Date(request.due_at)) })}</span>}
              </span>
              <Badge>{t(`legal.request.status.${request.status}`)}</Badge>
            </li>
          ))}
        </ul>
      )}
      <form noValidate onSubmit={submit} className="grid gap-4">
        <Select required label={t("legal.request.kind")} error={message(errors.kind)} {...register("kind")}>
          <option value="">{t("legal.request.choose")}</option>
          {REQUEST_KINDS.map((item) => <option key={item} value={item}>{t(`legal.request.${item}`)}</option>)}
        </Select>
        {kind && (
          <Textarea label={t("legal.request.details")} maxLength={2000} required={kind === "correct" || kind === "nominate"} error={message(errors.details)}
            hint={t(kind === "correct" || kind === "nominate" ? `legal.request.details.${kind}` : "legal.request.details.other")} {...register("details")} />
        )}
        <div role="alert" className="text-danger empty:hidden">{create.error?.message}</div>
        <Button type="submit" variant="secondary" className="justify-self-start" disabled={create.isPending}>{t("legal.request.submit")}</Button>
      </form>
    </>
  );
}
