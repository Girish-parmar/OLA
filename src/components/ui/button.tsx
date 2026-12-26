import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const buttonStyles = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 py-2 font-semibold whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:border disabled:border-input disabled:bg-transparent disabled:text-muted",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary hover:bg-primary/90",
        secondary: "border border-input bg-surface text-foreground hover:border-primary hover:text-primary",
        quiet: "text-primary underline-offset-4 hover:underline",
        danger: "border border-danger bg-surface text-danger hover:bg-danger/10",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles> & { asChild?: boolean };

export function Button({ variant, asChild, className, type = "button", ...props }: ButtonProps) {
  const styles = cn(buttonStyles({ variant }), className);
  return asChild ? <Slot.Root className={styles} {...props} /> : <button type={type} className={styles} {...props} />;
}
