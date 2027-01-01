import { getViewer } from "@/features/access/services/viewer";
import { LegalDesk } from "@/features/legal/components/legal-desk";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/admin/legal");

export default async function LegalPage() {
  const viewer = await getViewer();
  return (
    <Guard path="/admin/legal">
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("staff.title")}</h1>
        <p className="text-muted">{t("staff.intro")}</p>
        {/* Only chooses what is shown. The database checks every read and every action. */}
        <LegalDesk rights={[...(viewer?.rights ?? [])]} />
      </div>
    </Guard>
  );
}
