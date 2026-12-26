import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

const control = "min-h-11 w-full rounded-control border border-input bg-surface px-3 text-base text-foreground aria-invalid:border-danger";

type FieldProps = { label: string; hint?: string; error?: string };

function Field({ id, label, hint, error, required, children }: FieldProps & { id: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
        {required && <span className="font-normal text-muted"> ({t("ui.required")})</span>}
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm text-danger">{error}</p>}
    </div>
  );
}

function describe(id: string, { hint, error }: FieldProps) {
  return {
    "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
    "aria-invalid": error ? true : undefined,
  };
}

export function Input({ label, hint, error, className, ...props }: FieldProps & Omit<ComponentProps<"input">, "id">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error} required={props.required}>
      <input id={id} className={cn(control, className)} {...describe(id, { label, hint, error })} {...props} />
    </Field>
  );
}

export function Textarea({ label, hint, error, className, ...props }: FieldProps & Omit<ComponentProps<"textarea">, "id">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error} required={props.required}>
      <textarea id={id} rows={4} className={cn(control, "py-2", className)} {...describe(id, { label, hint, error })} {...props} />
    </Field>
  );
}

export function Select({ label, hint, error, className, ...props }: FieldProps & Omit<ComponentProps<"select">, "id">) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error} required={props.required}>
      <select id={id} className={cn(control, className)} {...describe(id, { label, hint, error })} {...props} />
    </Field>
  );
}
