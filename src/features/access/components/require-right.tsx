import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";

/** Shows the page only with the right. This is for clear screens: the database protects the data itself. */
export function RequireRight({ viewer, right, children }: { viewer: { rights: ReadonlySet<string>; needsSecondStep: boolean } | null; right: string; children: ReactNode }) {
  if (!viewer) return <StateMessage level="h1" title={t("access.signedOut.title")} body={t("access.signedOut.body")} />;
  if (viewer.needsSecondStep) redirect("/two-step");
  if (!viewer.rights.has(right)) return <StateMessage level="h1" title={t("access.denied.title")} body={t("access.denied.body")} />;
  return children;
}
