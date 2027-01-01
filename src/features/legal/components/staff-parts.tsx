"use client";

import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { card, Due, OpenOrClosed, StaffList, when } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useSteps } from "../hooks/use-legal-staff";
import { validReason } from "../schemas/staff";

export { card, Due, OpenOrClosed, StaffList, when };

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
