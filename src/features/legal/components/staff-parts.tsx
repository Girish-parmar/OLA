"use client";

import { useState } from "react";
import { DecisionButton } from "@/components/ui/decision-button";
import { card, Due, OpenOrClosed, StaffList, when } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useSteps } from "../hooks/use-legal-staff";

export { card, DecisionButton, Due, OpenOrClosed, StaffList, when };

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
