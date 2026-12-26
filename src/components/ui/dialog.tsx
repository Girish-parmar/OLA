"use client";

import { X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";

type DialogProps = { trigger: ReactNode; title: string; description: string; children?: ReactNode; open?: boolean; onOpenChange?: (open: boolean) => void };

export function Dialog({ trigger, title, description, children, open, onOpenChange }: DialogProps) {
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 bg-black/60" />
        <Primitive.Content className="fixed inset-x-4 top-1/2 mx-auto max-h-[85dvh] max-w-md -translate-y-1/2 overflow-y-auto rounded-card border border-line bg-surface p-6">
          <Primitive.Title className="pr-12 text-xl font-semibold">{title}</Primitive.Title>
          <Primitive.Description className="mt-2 text-muted">{description}</Primitive.Description>
          <div className="mt-6">{children}</div>
          <Primitive.Close aria-label={t("ui.close")} className="absolute top-3 right-3 grid size-11 place-items-center rounded-control">
            <X aria-hidden className="size-5" />
          </Primitive.Close>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
