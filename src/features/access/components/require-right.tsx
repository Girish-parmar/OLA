import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";

/** Shows the page only with the right, or any one of several. This is for clear screens: the database protects the data itself. */
export function RequireRight({ viewer, right, children }: { viewer: { rights: ReadonlySet<string>; needsSecondStep: boolean } | null; right: string | readonly string[]; children: ReactNode }) {
  if (!viewer) return <StateMessage level="h1" title={t("access.signedOut.title")} body={t("access.signedOut.body")} />;
  if (viewer.needsSecondStep) redirect("/two-step");
  if (![right].flat().some((one) => viewer.rights.has(one))) return <StateMessage level="h1" title={t("access.denied.title")} body={t("access.denied.body")} />;
  return children;
}
