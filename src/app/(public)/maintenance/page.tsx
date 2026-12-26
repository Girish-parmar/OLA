import type { Metadata } from "next";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("error.maintenance.title"), robots: { index: false } };

// P23a adds the switch that sends people here.
export default function MaintenancePage() {
  return <StateMessage level="h1" title={t("error.maintenance.title")} body={t("error.maintenance.body")} />;
}
