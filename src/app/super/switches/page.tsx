import { Switches } from "@/features/traffic/components/switches";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/super/switches");

export default function SwitchesPage() {
  return (
    <Guard path="/super/switches">
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("switches.title")}</h1>
        <p className="text-muted">{t("switches.intro")}</p>
        <Switches />
      </div>
    </Guard>
  );
}
