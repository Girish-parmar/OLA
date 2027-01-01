import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { getSupportDetails } from "@/features/support/services/details";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("grievance.title"), description: t("grievance.description"), alternates: { canonical: "/grievance" } };

const FIELDS = ["name", "email", "phone", "address"] as const;

export default async function GrievancePage() {
  await connection(); // for each visit, so a new officer shows at once
  const { officer, acknowledgeHours, resolveDays, reopenDays } = await getSupportDetails();
  return (
    <div className="grid max-w-prose grid-cols-1 gap-6">
      <h1 className="text-3xl font-extrabold">{t("grievance.title")}</h1>
      <section className="grid grid-cols-1 gap-3">
        <h2 className="text-2xl font-semibold">{t("grievance.officer")}</h2>
        {officer
          ? <dl className="grid grid-cols-1 gap-2">{FIELDS.filter((field) => officer[field].trim()).map((field) => <div key={field}><dt className="text-sm text-muted">{t(`grievance.officer.${field}`)}</dt><dd className="whitespace-pre-line wrap-anywhere">{officer[field]}</dd></div>)}</dl>
          : <p>{t("grievance.officer.none")}</p>}
      </section>
      <section className="grid grid-cols-1 gap-3">
        <h2 className="text-2xl font-semibold">{t("grievance.how")}</h2>
        <ol className="grid list-decimal gap-2 pl-5">
          <li>{t("grievance.how.write")}</li>
          <li>{t("grievance.how.times", { hours: acknowledgeHours, days: resolveDays })}</li>
          <li>{t("grievance.how.reopen", { days: reopenDays })}</li>
        </ol>
        <Button asChild className="justify-self-start"><Link href="/contact">{t("grievance.write")}</Link></Button>
      </section>
    </div>
  );
}
