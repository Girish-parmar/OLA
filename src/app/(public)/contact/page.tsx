import type { Metadata } from "next";
import Link from "next/link";
import { getViewer } from "@/features/access/services/viewer";
import { TicketForm } from "@/features/support/components/ticket-form";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("contact.title"), description: t("contact.description"), alternates: { canonical: "/contact" } };

const link = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

export default async function ContactPage() {
  const viewer = await getViewer();
  // The server treats a person who has not finished two-step sign-in as a visitor too.
  const visitor = !viewer || viewer.needsSecondStep;
  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-1 gap-4">
      <h1 className="text-3xl font-extrabold">{t("contact.title")}</h1>
      <p>{t("contact.body")}</p>
      {visitor ? <p className="text-muted">{t("ticket.signIn")}</p> : <p><Link href="/learn/support" className={link}>{t("ticket.mine")}</Link></p>}
      <TicketForm visitor={visitor} />
      <div>
        <p className="text-muted">{t("ticket.report")}</p>
        <p className="flex flex-wrap gap-x-6"><Link href="/report" className={link}>{t("ticket.report.link")}</Link><Link href="/grievance" className={link}>{t("grievance.title")}</Link></p>
      </div>
    </div>
  );
}
