import type { Metadata } from "next";
import { ReportForm } from "@/features/legal/components/report-form";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("report.title"), description: t("report.description"), alternates: { canonical: "/report" } };

export default function ReportPage() {
  return (
    <div className="mx-auto grid w-full max-w-md gap-4">
      <h1 className="text-3xl font-extrabold">{t("report.title")}</h1>
      <p>{t("report.description")}</p>
      <p className="text-muted">{t("report.intro")}</p>
      <ReportForm />
    </div>
  );
}
