import { getViewer } from "@/features/access/services/viewer";
import { Outbox } from "@/features/notifications/components/outbox";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/admin/messages");

export default async function MessagesPage() {
  const viewer = await getViewer();
  return (
    <Guard path="/admin/messages">
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("outbox.title")}</h1>
        <p className="text-muted">{t("outbox.intro")}</p>
        {/* Only chooses what is shown. The database checks every read and every action. */}
        <Outbox canEdit={viewer?.rights.has("notification.edit") ?? false} />
      </div>
    </Guard>
  );
}
