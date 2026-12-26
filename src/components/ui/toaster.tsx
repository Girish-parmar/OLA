"use client";

import { Toaster as Primitive } from "sonner";
import { t } from "@/lib/i18n";

/** Put this once in a layout, then call `toast()` from "sonner". */
export function Toaster() {
  return (
    <Primitive
      theme="system"
      position="bottom-center"
      closeButton
      toastOptions={{
        closeButtonAriaLabel: t("ui.close"),
        style: { background: "var(--surface)", color: "var(--foreground)", borderColor: "var(--input)", fontFamily: "inherit" },
      }}
    />
  );
}
