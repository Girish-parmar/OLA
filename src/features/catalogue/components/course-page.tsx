import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import type { CourseDetail } from "../schemas/catalogue";
import { CourseCover } from "./course-cover";
import { accessLabel, priceLabel } from "./labels";

/** `buy` is the button and `note` the line below it. They, `save` and the reviews come from the page, because other modules own them. */
export function CoursePage({ course, buy, note, save, reviews }: { course: CourseDetail; buy: ReactNode; note: string | null; save: ReactNode; reviews: ReactNode }) {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <article className="grid min-w-0 content-start gap-8">
        <CourseCover course={course}>
          <div className="grid gap-2">
            <h1 className="text-3xl font-extrabold wrap-anywhere sm:text-4xl">{course.title}</h1>
            {course.subtitle && <p className="text-lg">{course.subtitle}</p>}
            {course.creator_name && (
              <p>
                {course.creator_slug
                  ? <Link href={`/creators/${course.creator_slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-label-ink">{t("course.by", { name: course.creator_name })}</Link>
                  : t("course.by", { name: course.creator_name })}
              </p>
            )}
            {course.rating_avg !== null && <p>{t("course.rating", { rating: course.rating_avg.toFixed(1) })}</p>}
          </div>
        </CourseCover>
        {save}

        {course.outcomes.length > 0 && (
          <section className="grid gap-4">
            <h2 className="text-2xl font-semibold">{t("course.outcomes")}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {course.outcomes.map((outcome) => (
                <li key={outcome} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />{outcome}</li>
              ))}
            </ul>
          </section>
        )}

        {course.sections.length > 0 && (
          <section className="grid gap-4">
            <h2 className="text-2xl font-semibold">{t("course.syllabus")}</h2>
            {course.sections.map((section, index) => (
              <details key={index} open={index === 0} className="rounded-card border border-line bg-surface">
                <summary className="min-h-11 p-4 font-semibold">
                  {section.title}{" "}
                  <span className="font-normal text-muted">
                    ({section.lessons.length === 1 ? t("course.lessons.one") : t("course.lessons.many", { count: section.lessons.length })})
                  </span>
                </summary>
                <ol className="border-t border-line">
                  {section.lessons.map((lesson) => (
                    <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 last:border-0">
                      <span className="min-w-0 wrap-anywhere">{lesson.title} <span className="text-sm text-muted">{t(`course.lesson.${lesson.type}`)}</span></span>
                      {lesson.is_preview && <PreviewLink href={`/learn/${course.slug}/${lesson.id}`} title={lesson.title} label={t(lesson.type === "video" ? "course.watchPreview" : "course.preview")} />}
                    </li>
                  ))}
                </ol>
              </details>
            ))}
          </section>
        )}

        {course.description && (
          <section className="grid gap-4">
            <h2 className="text-2xl font-semibold">{t("course.about")}</h2>
            <p className="max-w-prose whitespace-pre-line">{course.description}</p>
          </section>
        )}
        {reviews}
      </article>

      {/* Stays at the bottom of the screen on a phone and beside the text on a wide screen. */}
      <aside className="sticky bottom-0 -mx-4 self-end border-t border-line bg-surface p-4 lg:top-8 lg:bottom-auto lg:mx-0 lg:self-start lg:rounded-card lg:border">
        <div className="flex items-end justify-between gap-4 lg:grid lg:items-stretch">
          <div>
            <p className="font-heading text-2xl font-extrabold">{priceLabel(course.price_paise)}</p>
            <p className="text-sm text-muted">
              {course.price_paise > 0 && <>{t("course.gst")} · </>}{t("course.access")}: {accessLabel(course.validity_days)}
            </p>
            {course.uses_ai && <p className="text-sm text-muted">{t("course.usesAi")}</p>}
          </div>
          {buy}
        </div>
        {note && <p id="enrolment-note" className="mt-2 text-sm text-muted">{note}</p>}
      </aside>
    </div>
  );
}

function PreviewLink({ href, title, label }: { href: string; title: string; label: string }) {
  return <Link href={href} aria-label={`${label}: ${title}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{label}</Link>;
}
