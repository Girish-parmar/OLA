import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { getViewer } from "@/features/access/services/viewer";
import { Inbox } from "@/features/notifications/components/inbox";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("messages.title"), robots: { index: false } };

export default async function NotificationsPage() {
  if (!(await getViewer())) return <StateMessage level="h1" title={t("access.signedOut.title")} body={t("access.signedOut.body")} action={<Button asChild><Link href="/sign-in">{t("nav.signIn")}</Link></Button>} />;
  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6">
      <h1 className="text-3xl font-extrabold">{t("messages.title")}</h1>
      <Inbox />
    </div>
  );
}
