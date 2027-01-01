import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { getViewer } from "@/features/access/services/viewer";
import { MyTickets } from "@/features/support/components/my-tickets";
import { getSupportDetails } from "@/features/support/services/details";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("support.title"), robots: { index: false } };

export default async function SupportPage() {
  if (!(await getViewer())) return <StateMessage level="h1" title={t("access.signedOut.title")} body={t("access.signedOut.body")} action={<Button asChild><Link href="/sign-in">{t("nav.signIn")}</Link></Button>} />;
  const { reopenDays } = await getSupportDetails();
  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6">
      <h1 className="text-3xl font-extrabold">{t("support.title")}</h1>
      <p>{t("support.intro")}</p>
      <Button asChild className="justify-self-start"><Link href="/contact">{t("support.new")}</Link></Button>
      <MyTickets reopenDays={reopenDays} />
    </div>
  );
}
