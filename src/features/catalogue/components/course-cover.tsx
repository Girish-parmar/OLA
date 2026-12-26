import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { CourseCard } from "../schemas/catalogue";
import { languageLabel, levelLabel } from "./labels";

/** Courses in one subject share a cover colour. */
function coverColour(category: string | null): string {
  const sum = Array.from(category ?? "").reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return sum % 2 === 0 ? "bg-cover-teal" : "bg-cover-saffron";
}

/** An exercise-book cover: cloth spine, name label, ruled lines. */
export function CourseCover({ course, children }: { course: CourseCard; children: ReactNode }) {
  const lines = [
    { name: t("catalogue.filter.category"), value: course.category_name },
    { name: t("catalogue.filter.level"), value: levelLabel(course.level) },
    { name: t("catalogue.filter.language"), value: languageLabel(course.language) },
  ].filter((line) => line.value !== null);
  return (
    <div className={cn("flex rounded-card border border-line border-l-16 border-l-label-ink/40 p-4", coverColour(course.category_slug))}>
      <div className="flex min-h-48 w-full min-w-0 flex-col justify-between gap-4 rounded-control bg-label p-4 text-label-ink outline-1 -outline-offset-6 outline-label-ink/25">
        {children}
        <dl className="grid gap-1 text-sm">
          {lines.map((line) => (
            <div key={line.name} className="flex justify-between gap-3 border-b border-label-ink/25">
              <dt className="opacity-80">{line.name}</dt>
              <dd className="font-semibold">{line.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
