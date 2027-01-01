import type { Metadata } from "next";
import { RequireRight } from "@/features/access/components/require-right";
import { getViewer } from "@/features/access/services/viewer";
import { Outbox } from "@/features/notifications/components/outbox";
import { t } from "@/lib/i18n";
import { MESSAGE_RIGHTS } from "../rights";

export const metadata: Metadata = { title: t("outbox.title") };

export default async function MessagesPage() {
  const viewer = await getViewer();
  return (
    <RequireRight viewer={viewer} right={MESSAGE_RIGHTS}>
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("outbox.title")}</h1>
        <p className="text-muted">{t("outbox.intro")}</p>
        {/* Only chooses what is shown. The database checks every read and every action. */}
        <Outbox canEdit={viewer?.rights.has("notification.edit") ?? false} />
      </div>
    </RequireRight>
  );
}
