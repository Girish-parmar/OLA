"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useSteps } from "../hooks/use-legal-staff";
import { type Page, validReason } from "../schemas/staff";

const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
export const when = (value: string) => time.format(new Date(value));
export const card = "grid grid-cols-1 gap-3 rounded-card border border-line bg-surface p-4";

export function OpenOrClosed({ open, onChange }: { open: boolean; onChange: (open: boolean) => void }) {
  return (
    <div className="max-w-56">
      <Select label={t("staff.show")} value={open ? "open" : "closed"} onChange={(event) => onChange(event.target.value === "open")}>
        <option value="open">{t("staff.show.open")}</option>
        <option value="closed">{t("staff.show.closed")}</option>
      </Select>
    </div>
  );
}

/** Loading, error, empty and "there are more" for every list on this page. */
export function StaffList<Row extends { id: string }>({ query, children }: { query: UseQueryResult<Page<Row>>; children: (row: Row) => ReactNode }) {
  if (query.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (!query.data) return <p role="status">{t("ui.loading")}</p>;
  const { rows, total } = query.data;
  if (!rows.length) return <p className="text-muted">{t("staff.empty")}</p>;
  return (
    <>
      <ul className="grid grid-cols-1 gap-3">{rows.map((row) => <li key={row.id} className={card}>{children(row)}</li>)}</ul>
      {total > rows.length && <p className="text-muted">{t("staff.more", { shown: rows.length, total })}</p>}
    </>
  );
}

export const Due = ({ at, late }: { at: string; late: boolean }) => (
  <p className="flex flex-wrap items-center gap-2 text-sm">{late && <Badge tone="danger">{t("staff.late")}</Badge>}{t("staff.due", { when: when(at) })}</p>
);

/** A button that asks for a reason before it does anything. */
export function DecisionButton({ label, name, body, decide }: { label: string; name: string; body: string; decide: (reason: string) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validReason(reason)) return setError(t("staff.reason.error"));
    setBusy(true);
    try {
      await decide(reason.trim());
      setOpen(false);
      setReason("");
      toast.success(t("staff.saved"));
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  }
  return (
    <Dialog open={open} onOpenChange={setOpen} title={`${label}: ${name}`} description={body} trigger={<Button variant="secondary" aria-label={`${label}: ${name}`}>{label}</Button>}>
      <form noValidate onSubmit={(event) => void submit(event)} className="grid grid-cols-1 gap-4">
        <Input required maxLength={500} autoComplete="off" label={t("staff.reason")} hint={t("staff.reason.hint")} error={error || undefined} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} />
        <Button type="submit" disabled={busy}>{label}</Button>
      </form>
    </Dialog>
  );
}

/** Who did what, and why. Read only when opened. */
export function Steps({ entity, id, statusName }: { entity: "takedown_reports" | "data_requests"; id: string; statusName: (status: string) => string }) {
  const [open, setOpen] = useState(false);
  const steps = useSteps(entity, id, open);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">{t("staff.steps")}</summary>
      {steps.isError && <p>{t("staff.failed")}</p>}
      {open && !steps.data && !steps.isError && <p role="status">{t("ui.loading")}</p>}
      {steps.data?.length === 0 && <p className="text-muted">{t("staff.steps.none")}</p>}
      {steps.data?.map((step) => (
        <p key={step.at + step.status} className="text-sm wrap-anywhere">{t("staff.step", { when: when(step.at), name: step.by_name ?? t("staff.step.someone"), status: statusName(step.status), reason: step.reason })}</p>
      ))}
    </details>
  );
}
