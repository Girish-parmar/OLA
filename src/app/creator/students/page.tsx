import { Students } from "@/features/reports/components/students";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/creator/students");

export default function StudentsPage() {
  return (
    <Guard path="/creator/students">
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("students.title")}</h1>
        <p className="text-muted">{t("students.intro")}</p>
        <Students />
      </div>
    </Guard>
  );
}
