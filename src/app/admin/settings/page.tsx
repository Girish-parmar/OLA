import { getViewer } from "@/features/access/services/viewer";
import { RedirectSettings } from "@/features/traffic/components/redirects";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/admin/settings");

export default async function SettingsPage() {
  const viewer = await getViewer();
  return (
    <Guard path="/admin/settings">
      <div className="grid max-w-2xl grid-cols-1 gap-8">
        <h1 className="text-3xl font-extrabold">{t("settings.title")}</h1>
        <RedirectSettings canEdit={viewer?.rights.has("traffic.edit") ?? false} />
      </div>
    </Guard>
  );
}
