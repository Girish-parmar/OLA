"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function SubmitButton({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" aria-busy={pending}>{pending ? t("ui.loading") : children}</Button>;
}
