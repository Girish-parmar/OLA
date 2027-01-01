"use client";

import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { validReason } from "@/lib/reason";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { Input } from "./field";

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
