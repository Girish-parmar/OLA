import { Inbox } from "@/features/notifications/components/inbox";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/learn/notifications");

export default function NotificationsPage() {
  return (
    <Guard path="/learn/notifications">
      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("messages.title")}</h1>
        <Inbox />
      </div>
    </Guard>
  );
}
