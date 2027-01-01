import { Check } from "lucide-react";
import Link from "next/link";
import { t } from "@/lib/i18n";
import type { LearningState, Syllabus } from "../schemas/learning";

export function LessonList({ course, state, current }: { course: Syllabus; state: LearningState | null | undefined; current: string }) {
  const open = state?.enrolled || state?.teaches;
  return (
    <div className="grid grid-cols-1 gap-4">
      {state?.enrolled && (
        <div className="grid gap-1">
          <p className="text-sm font-semibold">{t("learn.percent", { percent: state.percent })}</p>
          <progress aria-label={t("learn.progress")} value={state.percent} max={100} className="h-2 w-full appearance-none overflow-hidden rounded-full border-0 bg-line [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-primary" />
        </div>
      )}
      {course.sections.map((section, index) => (
        <section key={index} className="grid grid-cols-1 gap-2">
          <h3 className="font-semibold wrap-anywhere">{section.title}</h3>
          <ol className="rounded-card border border-line bg-surface">
            {section.lessons.map((lesson) => {
              const done = state?.lessons.find(({ id }) => id === lesson.id)?.completed;
              return (
                <li key={lesson.id} className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 last:border-0">
                  {open || lesson.is_preview
                    ? <Link href={`/learn/${course.slug}/${lesson.id}`} aria-current={lesson.id === current ? "page" : undefined} className="inline-flex min-h-11 min-w-0 items-center font-semibold underline underline-offset-4 wrap-anywhere aria-[current]:text-primary">{lesson.title}</Link>
                    : <><span className="min-h-11 min-w-0 content-center wrap-anywhere">{lesson.title}</span><span className="text-sm text-muted">{t("player.locked")}</span></>}
                  {done && <span className="text-success"><Check aria-hidden className="size-5" /><span className="sr-only">{t("learn.completed")}</span></span>}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
