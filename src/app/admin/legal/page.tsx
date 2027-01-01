import type { Metadata } from "next";
import { RequireRight } from "@/features/access/components/require-right";
import { getViewer } from "@/features/access/services/viewer";
import { LegalDesk } from "@/features/legal/components/legal-desk";
import { t } from "@/lib/i18n";
import { LEGAL_RIGHTS } from "../rights";

export const metadata: Metadata = { title: t("staff.title") };

export default async function LegalPage() {
  const viewer = await getViewer();
  return (
    <RequireRight viewer={viewer} right={LEGAL_RIGHTS}>
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("staff.title")}</h1>
        <p className="text-muted">{t("staff.intro")}</p>
        {/* Only chooses what is shown. The database checks every read and every action. */}
        <LegalDesk rights={[...(viewer?.rights ?? [])]} />
      </div>
    </RequireRight>
  );
}
