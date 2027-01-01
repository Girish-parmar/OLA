"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { useDecide, usePublish, useReview, useUnpublish } from "../hooks/use-review";
import { CHECKS, type Decision, EMPTY_FORM, type ReviewCourse, type ReviewForm, type ReviewLesson, reviewProblem } from "../schemas/review";
import { Sender, when } from "./review-queue";
import { CheckBoxes, SignedChecks, WordsToCheck } from "./content-checks";
import { OpenFile, Thumbnail } from "./course-files";

type PlayerSlot = (lesson: ReviewLesson) => ReactNode;
const MAX_COMMENT = 1000;
const day = (date: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date));
const card = "grid gap-3 rounded-card border border-line bg-surface p-4";

function Lines({ items }: { items: string[] }) {
  return items.length ? <ul className="list-disc pl-5">{items.map((item, i) => <li key={i} className="wrap-anywhere">{item}</li>)}</ul> : t("review.none");
}

function About({ course }: { course: ReviewCourse }) {
  const rows: [string, ReactNode][] = [
    [t("builder.subtitle"), course.subtitle ?? t("review.none")],
    [t("builder.description"), <span key="text" className="whitespace-pre-wrap">{course.description ?? t("review.none")}</span>],
    [t("builder.category"), course.category ?? t("review.none")],
    [t("builder.level"), t(`builder.level.${course.level}`)],
    [t("builder.language"), new Intl.DisplayNames("en", { type: "language" }).of(course.language)],
    [t("builder.outcomes"), <Lines key="outcomes" items={course.outcomes} />],
    [t("builder.prerequisites"), <Lines key="prerequisites" items={course.prerequisites} />],
    [t("builder.summary.price"), course.pricePaise ? formatPaise(course.pricePaise) : t("builder.summary.free")],
    [t("builder.summary.access"), course.validityDays ? t("builder.summary.days", { days: course.validityDays }) : t("builder.summary.lifetime")],
    [t("declare.topic"), t(`declare.topic.${course.topic}`)],
    [t("declare.usesAi"), course.usesAi === null ? t("review.none") : t(course.usesAi ? "declare.yes" : "declare.no")],
    ...(course.topic === "finance" ? [[t("declare.priceDate"), course.priceDataUntil ? day(course.priceDataUntil) : t("declare.noPrices")] as [string, ReactNode]] : []),
    [t("review.thumbnail"), course.thumbnail ? <Thumbnail key="thumbnail" versionId={course.id} title={course.title} /> : t("review.none")],
  ];
  return (
    <section aria-labelledby="about" className="grid gap-3">
      <h2 id="about" className="text-xl font-bold">{t("review.about")}</h2>
      <dl className={card}>
        {rows.map(([name, value]) => <div key={name}><dt className="text-sm text-muted">{name}</dt><dd className="wrap-anywhere">{value}</dd></div>)}
      </dl>
    </section>
  );
}

function LessonCard({ lesson, player, comment }: { lesson: ReviewLesson; player: PlayerSlot; comment: ReactNode }) {
  const [watching, setWatching] = useState(false);
  return (
    <li className={card}>
      <h4 className="font-bold wrap-anywhere">{lesson.title}</h4>
      <p className="flex flex-wrap gap-2">
        <Badge>{t(`builder.type.${lesson.type}`)}</Badge>
        {lesson.isPreview && <Badge tone="primary">{t("builder.preview")}</Badge>}
        {lesson.required && <Badge>{t("builder.requiredLesson")}</Badge>}
        {(lesson.type === "pdf" || lesson.type === "slides") && <Badge tone={lesson.scan === "clean" ? "success" : "warning"}>{t(`builder.scan.${lesson.scan ?? "none"}`)}</Badge>}
      </p>
      {lesson.type === "article" && (
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary wrap-anywhere">{t("review.read", { name: lesson.title })}</summary>
          <p className="whitespace-pre-wrap wrap-anywhere">{lesson.body ?? t("review.none")}</p>
        </details>
      )}
      {lesson.type === "video" && (watching ? player(lesson) : <Button variant="secondary" className="justify-self-start" onClick={() => setWatching(true)}>{t("review.watch", { name: lesson.title })}</Button>)}
      {(lesson.type === "pdf" || lesson.type === "slides") && lesson.assetId && lesson.scan === "clean" && <OpenFile assetId={lesson.assetId} title={lesson.title} />}
      {comment}
    </li>
  );
}

function History({ course }: { course: ReviewCourse }) {
  const titles = new Map(course.sections.flatMap((section) => section.lessons).map((lesson) => [lesson.id, lesson.title]));
  return (
    <section aria-labelledby="history" className="grid gap-3">
      <h2 id="history" className="text-xl font-bold">{t("review.history")}</h2>
      <ul className="grid gap-3">
        {course.history.map((review) => (
          <li key={review.id} className={card}>
            <p className="flex flex-wrap items-center gap-2"><Badge>{t(`builder.status.${review.decision}`)}</Badge><span className="text-sm text-muted">{when(review.at)}</span></p>
            {review.comments.length > 0 && (
              <ul className="grid gap-1">
                {review.comments.map((comment, i) => {
                  const title = comment.lessonId && titles.get(comment.lessonId);
                  return <li key={i} className="wrap-anywhere">{title ? `${title}: ${comment.text}` : comment.text}</li>;
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PublishButton({ course }: { course: ReviewCourse }) {
  const publish = usePublish(course.id);
  return (
    <Dialog trigger={<Button>{t("review.publish")}</Button>} title={t("review.publish.title", { name: course.title })} description={t("review.publish.body")}>
      <div role="alert" className="mb-4 text-danger empty:hidden">{publish.error?.message}</div>
      <Button disabled={publish.isPending} onClick={() => publish.mutate(undefined)}>{t("review.publish")}</Button>
    </Dialog>
  );
}

function UnpublishButton({ course }: { course: ReviewCourse }) {
  const unpublish = useUnpublish();
  const [reason, setReason] = useState("");
  const submit = (event: FormEvent) => { event.preventDefault(); unpublish.mutate({ versionId: course.id, reason: reason.trim() }); };
  return (
    <Dialog trigger={<Button variant="danger">{t("review.unpublish")}</Button>} title={t("review.unpublish.title", { name: course.title })} description={t("review.unpublish.body")}>
      <form onSubmit={submit} className="grid gap-4">
        <Input required minLength={10} maxLength={500} autoComplete="off" label={t("review.unpublish.reason")} hint={t("review.unpublish.hint")} value={reason} onChange={(event) => setReason(event.target.value)} />
        <div role="alert" className="text-danger empty:hidden">{unpublish.error?.message}</div>
        <Button type="submit" variant="danger" disabled={unpublish.isPending}>{t("review.unpublish")}</Button>
      </form>
    </Dialog>
  );
}

function Outcome({ course, canPublish }: { course: ReviewCourse; canPublish: boolean }) {
  const { status } = course;
  const key = status === "approved" || status === "changes_requested" || status === "published" || status === "unpublished" ? status : "other";
  const action = status === "published" ? <UnpublishButton course={course} /> : key === "approved" || key === "unpublished" ? <PublishButton course={course} /> : undefined;
  return <StateMessage title={t(`review.done.${key}.title`)} body={t(`review.done.${key}.body`)} action={canPublish ? action : undefined} />;
}

function Body({ course, player, decide }: { course: ReviewCourse; player: PlayerSlot; decide: ReturnType<typeof useDecide> }) {
  const [form, setForm] = useState<ReviewForm>(EMPTY_FORM);
  const [wrong, setWrong] = useState<ReturnType<typeof reviewProblem>>(null);
  const open = course.status === "submitted" && !course.own;
  const edit = (patch: Partial<ReviewForm>) => { setForm((current) => ({ ...current, ...patch })); setWrong(null); };

  function send(decision: Decision) {
    const problem = reviewProblem(decision, form, course.checks.map(({ rule }) => rule));
    setWrong(problem);
    decide.reset();
    if (!problem) decide.mutate({ course, decision, form });
  }

  return (
    <>
      <About course={course} />
      <section aria-labelledby="contents" className="grid gap-4">
        <h2 id="contents" className="text-xl font-bold">{t("review.contents")}</h2>
        {course.sections.map((section) => (
          <div key={section.id} className="grid gap-3">
            <h3 className="text-lg font-semibold wrap-anywhere">{section.title}</h3>
            <ul className="grid gap-3">
              {section.lessons.map((lesson) => (
                <LessonCard key={lesson.id} lesson={lesson} player={player} comment={open && (
                  <Textarea label={t("review.comment", { name: lesson.title })} rows={2} maxLength={MAX_COMMENT} value={form.lessons[lesson.id] ?? ""}
                    onChange={(event) => edit({ lessons: { ...form.lessons, [lesson.id]: event.target.value } })} />
                )} />
              ))}
            </ul>
          </div>
        ))}
      </section>
      {!open && course.checks.length > 0 && <SignedChecks checks={course.checks} />}
      {course.history.length > 0 && <History course={course} />}
      {open && (
        <section aria-labelledby="decision" className="grid gap-4">
          <h2 id="decision" className="text-xl font-bold">{t("review.decision")}</h2>
          <WordsToCheck course={course} />
          {CHECKS.map((check) => (
            <label key={check} className="flex min-h-11 items-start gap-3">
              <input type="checkbox" className="mt-1 size-5 shrink-0" checked={form.checklist[check]} onChange={(event) => edit({ checklist: { ...form.checklist, [check]: event.target.checked } })} />
              {t(`review.check.${check}`)}
            </label>
          ))}
          <CheckBoxes checks={course.checks} ticked={form.checks} onTick={(rule, on) => edit({ checks: { ...form.checks, [rule]: on } })} />
          <Textarea label={t("review.general")} hint={t("review.comment.hint")} maxLength={MAX_COMMENT} value={form.general} onChange={(event) => edit({ general: event.target.value })} />
          <div role="alert" className="text-danger">{wrong && t(`review.problem.${wrong}`)}</div>
          <div className="flex flex-wrap gap-3">
            <Button disabled={decide.isPending} onClick={() => send("approved")}>{t("review.approve")}</Button>
            <Button variant="secondary" disabled={decide.isPending} onClick={() => send("changes_requested")}>{t("review.askChanges")}</Button>
          </div>
        </section>
      )}
    </>
  );
}

export function CourseReview({ versionId, canPublish, player }: { versionId: string; canPublish: boolean; player: PlayerSlot }) {
  const review = useReview(versionId);
  const decide = useDecide();
  const back = <Link href="/admin/courses" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("review.back")}</Link>;
  const course = review.data;
  if (course === undefined && review.isError) return <StateMessage level="h1" title={t("review.failed")} body={t("error.server.body")} action={<Button onClick={() => void review.refetch()}>{t("error.server.action")}</Button>} />;
  if (course === undefined) return <p role="status">{t("ui.loading")}</p>;
  if (course === null) return <StateMessage level="h1" title={t("builder.missing.title")} body={t("review.missing.body")} action={back} />;
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <p>{back}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="min-w-0 text-3xl font-extrabold wrap-anywhere">{course.title}</h1>
          <Badge>{t(`builder.status.${course.status}`)}</Badge>
        </div>
        <Sender item={course} />
      </div>
      {/* Always on the page, so a screen reader hears the result after the buttons have gone. */}
      <div role="status">
        {course.status !== "submitted" && <Outcome course={course} canPublish={canPublish} />}
        {course.status === "submitted" && course.own && <StateMessage title={t("review.own.title")} body={t("review.own.body")} />}
      </div>
      {/* A newer copy starts with an empty form: the old ticks were for the old copy. */}
      <Body key={course.sentAt} course={course} player={player} decide={decide} />
      <div role="alert" className="text-danger">{decide.error?.message}</div>
    </div>
  );
}
