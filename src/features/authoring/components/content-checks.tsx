import { Badge } from "@/components/ui/badge";
import { t } from "@/lib/i18n";
import { type ContentCheck, type Rule, wordsToCheck } from "../schemas/content";
import type { ReviewCourse } from "../schemas/review";

const TONES = { pending: "neutral", passed: "success", failed: "danger" } as const;

export function WordsToCheck({ course }: { course: ReviewCourse }) {
  const lessons = course.sections.flatMap((section) => [{ place: section.title, text: section.title }, ...section.lessons.flatMap((lesson) => [{ place: lesson.title, text: lesson.title }, { place: lesson.title, text: lesson.body }])]);
  const words = wordsToCheck([
    { place: t("builder.title"), text: course.title }, { place: t("builder.subtitle"), text: course.subtitle }, { place: t("builder.description"), text: course.description },
    { place: t("builder.outcomes"), text: course.outcomes.join("\n") }, { place: t("builder.prerequisites"), text: course.prerequisites.join("\n") }, ...lessons,
  ], course.topic);
  return (
    <div className="grid gap-1 rounded-card border border-line bg-surface p-4">
      <h3 className="font-bold">{t("check.words")}</h3>
      {words.length > 0 && <ul className="list-disc pl-5">{words.map(({ word, place }) => <li key={`${word} ${place}`} className="wrap-anywhere">{t("check.words.item", { word, place })}</li>)}</ul>}
      <p className="text-sm text-muted">{t(words.length ? "check.words.hint" : "check.words.none")}</p>
    </div>
  );
}

export function CheckBoxes({ checks, ticked, onTick }: { checks: ContentCheck[]; ticked: Partial<Record<Rule, boolean>>; onTick: (rule: Rule, on: boolean) => void }) {
  return checks.map(({ rule }) => (
    <label key={rule} className="flex min-h-11 items-start gap-3">
      <input type="checkbox" className="mt-1 size-5 shrink-0" checked={ticked[rule] ?? false} onChange={(event) => onTick(rule, event.target.checked)} />
      {t(`check.${rule}`)}
    </label>
  ));
}

/** Who signed what, once somebody has decided. */
export function SignedChecks({ checks }: { checks: ContentCheck[] }) {
  return (
    <section aria-labelledby="checks" className="grid gap-3">
      <h2 id="checks" className="text-xl font-bold">{t("check.title")}</h2>
      <ul className="grid gap-3 rounded-card border border-line bg-surface p-4">
        {checks.map(({ rule, result, reviewer }) => (
          <li key={rule} className="grid justify-items-start gap-1">
            <span className="wrap-anywhere">{t(`check.${rule}`)}</span>
            <span className="flex flex-wrap items-center gap-2"><Badge tone={TONES[result]}>{t(`check.result.${result}`)}</Badge>{reviewer && <span className="text-sm text-muted">{t("check.by", { name: reviewer })}</span>}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
