"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t, type TextKey } from "@/lib/i18n";
import { usePublishPolicy, useSavePolicy, useVersions } from "../hooks/use-legal-staff";
import { POLICY_KINDS, type PolicyKind } from "../schemas/legal";
import { dayInIndia, type PolicyForm, policySchema, policyStates, type PolicyVersion } from "../schemas/staff";
import { card, when } from "./staff-parts";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

export function Policies({ canEdit, canPublish }: { canEdit: boolean; canPublish: boolean }) {
  const [kind, setKind] = useState<PolicyKind>("terms");
  const [editing, setEditing] = useState(false);
  const query = useVersions(kind);
  const versions = query.data?.versions ?? [];
  const states = query.data ? policyStates(versions, query.data.now) : new Map();
  const draft = versions.find((version) => version.published_at === null);
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="max-w-80">
        <Select label={t("staff.policy.kind")} value={kind} onChange={(event) => { setKind(event.target.value as PolicyKind); setEditing(false); }}>
          {POLICY_KINDS.map((item) => <option key={item} value={item}>{t(`legal.${item}`)}</option>)}
        </Select>
      </div>
      {query.isError && <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />}
      {!query.data && !query.isError && <p role="status">{t("ui.loading")}</p>}
      {query.data && (
        <>
          {canEdit && !editing && <Button className="justify-self-start" onClick={() => setEditing(true)}>{t(draft ? "staff.policy.edit" : "staff.policy.new")}</Button>}
          {canEdit && editing && <Editor key={kind} kind={kind} draft={draft} latest={versions[0]} onDone={() => setEditing(false)} />}
          <h2 className="text-lg font-semibold">{t("staff.policy.versions")}</h2>
          {versions.length === 0 && <p className="text-muted">{t("staff.policy.none")}</p>}
          <ul className="grid grid-cols-1 gap-3">
            {versions.map((version) => (
              <li key={version.id} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{t("staff.policy.version", { version: version.version })}</h3><Badge tone={states.get(version.id) === "current" ? "success" : "neutral"}>{t(`staff.policy.state.${states.get(version.id) as "draft"}`)}</Badge></div>
                <p className="text-sm text-muted">{version.effective_at ? t("staff.policy.starts", { when: when(version.effective_at) }) : t("staff.policy.noDate")}</p>
                <details>
                  <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">{t("staff.policy.body")}</summary>
                  <p className="whitespace-pre-wrap wrap-anywhere">{version.body}</p>
                </details>
                {canPublish && !editing && version === draft && <PublishButton version={version} />}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Editor({ kind, draft, latest, onDone }: { kind: PolicyKind; draft?: PolicyVersion; latest?: PolicyVersion; onDone: () => void }) {
  const save = useSavePolicy();
  const { register, handleSubmit, formState: { errors } } = useForm<PolicyForm>({
    resolver: zodResolver(policySchema),
    defaultValues: { body: latest?.body ?? "", material: draft?.is_material ?? true, startDate: draft?.effective_at ? dayInIndia(draft.effective_at) : "" },
  });
  const submit = handleSubmit((form) => save.mutate({ policyId: draft?.id, kind, form }, { onSuccess: () => { toast.success(t("staff.saved")); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className={card}>
      <Textarea required rows={14} maxLength={100_000} label={t("staff.policy.body")} hint={t("staff.policy.body.hint")} error={message(errors.body)} {...register("body")} />
      <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0" {...register("material")} />{t("staff.policy.material")}</label>
      <Input type="date" label={t("staff.policy.start")} hint={t("staff.policy.start.hint")} error={message(errors.startDate)} {...register("startDate")} />
      <div role="alert" className="text-danger empty:hidden">{save.error?.message}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>{t("staff.policy.save")}</Button>
        <Button variant="quiet" onClick={onDone}>{t("staff.incident.cancel")}</Button>
      </div>
    </form>
  );
}

function PublishButton({ version }: { version: PolicyVersion }) {
  const publish = usePublishPolicy();
  return (
    <Dialog trigger={<Button className="justify-self-start">{t("staff.policy.publish")}</Button>} title={t("staff.policy.publish.title", { name: t(`legal.${version.kind}`), version: version.version })} description={t("staff.policy.publish.body")}>
      <div role="alert" className="mb-4 text-danger empty:hidden">{publish.error?.message}</div>
      <Button disabled={publish.isPending} onClick={() => publish.mutate(version.id, { onSuccess: () => { toast.success(t("staff.saved")); } })}>{t("staff.policy.publish")}</Button>
    </Dialog>
  );
}
