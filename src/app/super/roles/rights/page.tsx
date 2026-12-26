import type { Metadata } from "next";
import { RightsGrid } from "@/features/access/components/rights-grid";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("access.rights") };

export default function RightsPage() {
  return <div className="grid gap-6"><h1 className="text-3xl font-extrabold">{t("access.rights")}</h1><p className="max-w-prose text-muted">{t("access.rightsBody")}</p><RightsGrid /></div>;
}
