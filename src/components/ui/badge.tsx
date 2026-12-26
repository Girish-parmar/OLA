import { cva, type VariantProps } from "class-variance-authority";
import type { ReactNode } from "react";

const badgeStyles = cva("inline-flex items-center rounded-full border px-3 py-0.5 text-sm font-semibold", {
  variants: {
    tone: {
      neutral: "border-input text-foreground",
      primary: "border-primary text-primary",
      success: "border-success text-success",
      warning: "border-warning text-warning",
      danger: "border-danger text-danger",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ tone, children }: VariantProps<typeof badgeStyles> & { children: ReactNode }) {
  return <span className={badgeStyles({ tone })}>{children}</span>;
}
