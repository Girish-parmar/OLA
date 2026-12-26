import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** `current` counts from 0. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label={t("ui.steps")} className="flex flex-wrap gap-x-6 gap-y-2">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? "step" : undefined} className={cn("flex items-center gap-2", index === current ? "font-semibold" : "text-muted")}>
          <span className={cn("grid size-8 place-items-center rounded-full border border-input text-sm", index <= current && "border-primary bg-primary text-on-primary")}>
            {index < current ? <Check aria-hidden className="size-4" /> : index + 1}
          </span>
          {step}
          {index < current && <span className="sr-only">({t("ui.stepDone")})</span>}
        </li>
      ))}
    </ol>
  );
}
