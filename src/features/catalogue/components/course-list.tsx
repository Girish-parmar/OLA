import Link from "next/link";
import { t } from "@/lib/i18n";
import type { CourseCard } from "../schemas/catalogue";
import { CourseCover } from "./course-cover";
import { priceLabel } from "./labels";

export function CourseList({ courses }: { courses: CourseCard[] }) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map((course) => (
        <li key={course.slug} className="group relative flex min-w-0 flex-col gap-3">
          <CourseCover course={course}>
            <h3 className="text-xl font-extrabold wrap-anywhere">
              <Link href={`/courses/${course.slug}`} className="underline-offset-4 outline-none group-hover:underline after:absolute after:inset-0 after:rounded-card focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary">
                {course.title}
              </Link>
            </h3>
          </CourseCover>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 text-sm text-muted">
              {course.subtitle && <p className="text-foreground">{course.subtitle}</p>}
              {course.creator_name && <p>{t("course.by", { name: course.creator_name })}</p>}
              {course.rating_avg !== null && <p>{t("course.rating", { rating: course.rating_avg.toFixed(1) })}</p>}
            </div>
            <p className="shrink-0 font-heading text-lg font-extrabold">{priceLabel(course.price_paise)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
