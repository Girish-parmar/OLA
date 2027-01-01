"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { Tabs } from "@/components/ui/tabs";
import { t, type TextKey } from "@/lib/i18n";
import { useEmails, useSaveTemplate, useSendTest, useTemplates } from "../hooks/use-messages";
import { preview, type Status, STATUSES, type Template, type TemplateForm, templateSchema } from "../schemas/messages";

const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const when = (value: string) => time.format(new Date(value));
const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);
const card = "grid grid-cols-1 gap-3 rounded-card border border-line bg-surface p-4";
const TONES = { queued: "neutral", sending: "neutral", sent: "success", failed: "danger", skipped: "warning" } as const;

export function Outbox({ canEdit }: { canEdit: boolean }) {
  return (
    <Tabs label={t("outbox.title")} items={[
      { id: "templates", title: t("outbox.tab.templates"), content: <Templates canEdit={canEdit} /> },
      { id: "log", title: t("outbox.tab.log"), content: <Log /> },
    ]} />
  );
}

const Failed = ({ retry }: { retry: () => void }) => <StateMessage title={t("outbox.failed")} body={t("error.server.body")} action={<Button onClick={retry}>{t("error.server.action")}</Button>} />;

function Templates({ canEdit }: { canEdit: boolean }) {
  const templates = useTemplates();
  const test = useSendTest();
  const [editing, setEditing] = useState<string | null>(null);
  if (templates.isError) return <Failed retry={() => void templates.refetch()} />;
  if (!templates.data) return <p role="status">{t("ui.loading")}</p>;
  return (
    <ul className="grid grid-cols-1 gap-3">
      {templates.data.map((template) => {
        const name = `${template.title}, ${t(`messages.channel.${template.channel}`)}`;
        return (
          <li key={template.id} className={card}>
            {editing === template.id ? <Editor template={template} onDone={() => setEditing(null)} /> : (
              <>
                <h2 className="font-bold wrap-anywhere">{template.title}</h2>
                <p className="flex flex-wrap gap-2"><Badge>{t(`messages.channel.${template.channel}`)}</Badge>{template.is_urgent && template.channel === "email" && <Badge tone="warning">{t("outbox.urgent")}</Badge>}</p>
                <p className="whitespace-pre-line wrap-anywhere">{template.body}</p>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" aria-label={`${t("outbox.edit")}: ${name}`} onClick={() => setEditing(template.id)}>{t("outbox.edit")}</Button>
                    <Button variant="quiet" aria-label={`${t("outbox.test")}: ${name}`} disabled={test.isPending}
                      onClick={() => test.mutate(template.id, { onSuccess: () => { toast.success(t(`outbox.tested.${template.channel}`)); }, onError: (error) => { toast.error(error.message); } })}>{t("outbox.test")}</Button>
                  </div>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Editor({ template, onDone }: { template: Template; onDone: () => void }) {
  const save = useSaveTemplate();
  const { register, handleSubmit, control, formState: { errors } } = useForm<TemplateForm>({
    resolver: zodResolver(templateSchema(template.variables)), defaultValues: { title: template.title, body: template.body },
  });
  const { title = "", body = "" } = useWatch({ control });
  const submit = handleSubmit((form) => save.mutate({ templateId: template.id, ...form, seen: template.updated_at }, { onSuccess: () => { toast.success(t("outbox.saved")); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-4">
      <p className="text-sm text-muted wrap-anywhere">{template.variables.length ? t("outbox.variables", { names: template.variables.map((name) => `{${name}}`).join(", ") }) : t("outbox.noVariables")}</p>
      <Input required maxLength={150} autoComplete="off" label={t("outbox.subject")} error={message(errors.title)} {...register("title")} />
      <Textarea required rows={6} maxLength={5000} label={t("outbox.text")} error={message(errors.body)} {...register("body")} />
      <section aria-label={t("outbox.preview")} className="grid grid-cols-1 gap-2 rounded-control border border-line p-3">
        <h2 className="text-sm text-muted">{t("outbox.preview")}</h2>
        <p className="font-bold wrap-anywhere">{preview(title, template.variables)}</p>
        <p className="whitespace-pre-line wrap-anywhere">{preview(body, template.variables)}</p>
      </section>
      <div role="alert" className="text-danger empty:hidden">{save.error?.message}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>{t("outbox.save")}</Button>
        <Button variant="quiet" onClick={onDone}>{t("outbox.cancel")}</Button>
      </div>
    </form>
  );
}

function Log() {
  const [status, setStatus] = useState<Status | null>(null);
  const emails = useEmails(status);
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="max-w-56">
        <Select label={t("outbox.show")} value={status ?? ""} onChange={(event) => setStatus((event.target.value || null) as Status | null)}>
          <option value="">{t("outbox.status.all")}</option>
          {STATUSES.map((item) => <option key={item} value={item}>{t(`outbox.status.${item}`)}</option>)}
        </Select>
      </div>
      {emails.isError && <Failed retry={() => void emails.refetch()} />}
      {!emails.data && !emails.isError && <p role="status">{t("ui.loading")}</p>}
      {emails.data?.rows.length === 0 && <p className="text-muted">{t("outbox.none")}</p>}
      <ul className="grid grid-cols-1 gap-3">
        {emails.data?.rows.map((row) => (
          <li key={row.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="min-w-0 font-bold wrap-anywhere">{row.title}</h2><Badge tone={TONES[row.status]}>{t(`outbox.status.${row.status}`)}</Badge></div>
            <p className="wrap-anywhere">{row.receiver}</p>
            <p className="text-sm text-muted">
              {row.sent_at ? t("outbox.sentAt", { when: when(row.sent_at) }) : t("outbox.made", { when: when(row.created_at) })}. {t("outbox.tries", { count: row.attempts })}.
              {row.status === "queued" && row.attempts > 0 && ` ${t("outbox.next", { when: when(row.send_at) })}.`}
              {row.last_error && ` ${t("outbox.reason", { code: row.last_error })}.`}
            </p>
          </li>
        ))}
      </ul>
      {emails.data && emails.data.total > emails.data.rows.length && <p className="text-muted">{t("outbox.more", { shown: emails.data.rows.length, total: emails.data.total })}</p>}
    </div>
  );
}
