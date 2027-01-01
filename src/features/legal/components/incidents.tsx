"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { t, type TextKey } from "@/lib/i18n";
import { useIncidents, useSaveIncident } from "../hooks/use-legal-staff";
import { type Incident, INCIDENT_CHECKS, INCIDENT_STATES, type IncidentForm, incidentSchema, localIndia, SEVERITIES } from "../schemas/staff";
import { card, OpenOrClosed, StaffList, when } from "./staff-parts";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

export function Incidents({ canEdit }: { canEdit: boolean }) {
  const [open, setOpen] = useState(true);
  const [editing, setEditing] = useState<string | null>(null); // an incident, or "new"
  const incidents = useIncidents(open);
  const done = () => setEditing(null);
  return (
    <div className="grid grid-cols-1 gap-4">
      {canEdit && (editing === "new" ? <div className={card}><Editor onDone={done} /></div> : <Button className="justify-self-start" onClick={() => setEditing("new")}>{t("staff.incident.new")}</Button>)}
      <OpenOrClosed open={open} onChange={setOpen} />
      <StaffList query={incidents}>
        {(incident) => (editing === incident.id ? <Editor incident={incident} onDone={done} /> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="min-w-0 font-bold wrap-anywhere">{incident.title}</h2><Badge>{t(`staff.incident.status.${incident.status}`)}</Badge></div>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone={incident.severity === "critical" || incident.severity === "high" ? "danger" : "warning"}>{t(`staff.incident.severity.${incident.severity}`)}</Badge>
              {t("staff.incident.found", { when: when(incident.detected_at) })}
            </p>
            {open && !incident.checklist.cert_in && <p className="flex flex-wrap items-center gap-2 text-sm">{incident.late && <Badge tone="danger">{t("staff.late")}</Badge>}{t("staff.incident.report", { when: when(incident.report_due_at) })}</p>}
            <p className="whitespace-pre-line wrap-anywhere">{incident.details}</p>
            <ul className="grid gap-1 text-sm">{INCIDENT_CHECKS.map((check) => <li key={check}><span aria-hidden="true">{incident.checklist[check] ? "☑" : "☐"}</span> {t(`staff.incident.check.${check}`)}{incident.checklist[check] && <span className="sr-only"> ({t("ui.stepDone")})</span>}</li>)}</ul>
            {incident.notes.length > 0 && <h3 className="font-semibold">{t("staff.incident.notes")}</h3>}
            {incident.notes.map((note, i) => <p key={i} className="text-sm wrap-anywhere"><span className="text-muted">{when(note.at)}</span> {note.text}</p>)}
            {canEdit && <Button variant="secondary" className="justify-self-start" aria-label={`${t("staff.incident.edit")}: ${incident.title}`} onClick={() => setEditing(incident.id)}>{t("staff.incident.edit")}</Button>}
          </>
        ))}
      </StaffList>
    </div>
  );
}

function Editor({ incident, onDone }: { incident?: Incident; onDone: () => void }) {
  const save = useSaveIncident();
  const { register, handleSubmit, formState: { errors } } = useForm<IncidentForm>({
    resolver: zodResolver(incidentSchema),
    defaultValues: incident
      ? { title: incident.title, severity: incident.severity, status: incident.status, detectedAt: localIndia(incident.detected_at), details: incident.details, checklist: incident.checklist, note: "" }
      : { title: "", severity: "medium", status: "open", detectedAt: "", details: "", checklist: { contained: false, logs_kept: false, cert_in: false, people_told: false }, note: "" },
  });
  const submit = handleSubmit((form) => save.mutate({ incident, form }, { onSuccess: () => { toast.success(t("staff.saved")); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-4">
      <Input required maxLength={120} label={t("staff.incident.title")} error={message(errors.title)} {...register("title")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t("staff.incident.severity")} {...register("severity")}>{SEVERITIES.map((item) => <option key={item} value={item}>{t(`staff.incident.severity.${item}`)}</option>)}</Select>
        <Select label={t("staff.incident.status")} {...register("status")}>{INCIDENT_STATES.map((item) => <option key={item} value={item}>{t(`staff.incident.status.${item}`)}</option>)}</Select>
      </div>
      {!incident && <Input type="datetime-local" required label={t("staff.incident.detected")} hint={t("staff.incident.detected.hint")} error={message(errors.detectedAt)} {...register("detectedAt")} />}
      <Textarea required maxLength={5000} label={t("staff.incident.details")} error={message(errors.details)} {...register("details")} />
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">{t("staff.incident.checklist")}</legend>
        {INCIDENT_CHECKS.map((check) => <label key={check} className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0" {...register(`checklist.${check}`)} />{t(`staff.incident.check.${check}`)}</label>)}
      </fieldset>
      <Textarea rows={2} maxLength={2000} label={t("staff.incident.note")} error={message(errors.note)} {...register("note")} />
      <div role="alert" className="text-danger empty:hidden">{save.error?.message}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>{t("staff.incident.save")}</Button>
        <Button variant="quiet" onClick={onDone}>{t("staff.incident.cancel")}</Button>
      </div>
    </form>
  );
}
