import { MyCourses } from "@/features/learning/components/my-courses";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/learn/courses");

export default function MyCoursesPage() {
  return (
    <Guard path="/learn/courses">
      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6"><h1 className="text-3xl font-extrabold">{t("learner.courses")}</h1><MyCourses /></div>
    </Guard>
  );
}
