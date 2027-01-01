import { CourseList } from "@/features/authoring/components/course-list";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/creator/courses");

export default function CreatorCoursesPage() {
  return (
    <Guard path="/creator/courses">
      <div className="grid max-w-2xl gap-6">
        <h1 className="text-3xl font-extrabold">{t("authoring.title")}</h1>
        <p className="text-muted">{t("authoring.intro")}</p>
        <CourseList />
      </div>
    </Guard>
  );
}
