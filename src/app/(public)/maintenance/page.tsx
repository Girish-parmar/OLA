import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/maintenance");

// src/proxy.ts shows this in place of every page while maintenance mode is on.
export default function MaintenancePage() {
  return <StateMessage level="h1" title={t("error.maintenance.title")} body={t("error.maintenance.body")} />;
}
