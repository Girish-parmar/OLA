import { RightsGrid } from "@/features/access/components/rights-grid";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/super/roles/rights");

export default function RightsPage() {
  return <Guard path="/super/roles/rights"><div className="grid gap-6"><h1 className="text-3xl font-extrabold">{t("access.rights")}</h1><p className="max-w-prose text-muted">{t("access.rightsBody")}</p><RightsGrid /></div></Guard>;
}
