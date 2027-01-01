import { ReportForm } from "@/features/legal/components/report-form";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/report", { description: t("report.description") });

export default async function ReportPage({ searchParams }: PageProps<"/report">) {
  // Filled in by the Report links next to reviews. The form checks it like anything typed.
  const { url } = await searchParams;
  return (
    <div className="mx-auto grid w-full max-w-md gap-4">
      <h1 className="text-3xl font-extrabold">{t("report.title")}</h1>
      <p>{t("report.description")}</p>
      <p className="text-muted">{t("report.intro")}</p>
      <ReportForm url={typeof url === "string" ? url.slice(0, 2000) : ""} />
    </div>
  );
}
