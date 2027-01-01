"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { FileUploader } from "@/components/ui/file-uploader";
import { StateMessage } from "@/components/ui/state-message";
import { Stepper } from "@/components/ui/stepper";
import { t } from "@/lib/i18n";
import { useAutosave, useCategories, useCourse, useFiles } from "../hooks/use-courses";
import { type Course, type Draft, LANGUAGES, LEVELS } from "../schemas/builder";
import { NO_ANSWERS, toDeclarations } from "../schemas/content";
import { Thumbnail } from "./course-files";
import { Curriculum } from "./curriculum";
import { DeclarationFields } from "./declarations";
import { LessonContent } from "./lesson-content";

const STEPS = ["basics", "curriculum", "lessons", "price", "submit"] as const;
const IMAGES = { "image/jpeg": "JPEG", "image/png": "PNG" };
const THUMBNAIL_MB = 5; // shown to people; the server enforces its own setting

function Editor({ course }: { course: Course }) {
  const { draft, version, state, change, flush, submit } = useAutosave(course);
  const { files, upload } = useFiles(version.versionId);
  const categories = useCategories();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(NO_ANSWERS);
  const declarations = toDeclarations(answers);
  const [refused, setRefused] = useState("");
  const [busy, setBusy] = useState(false);

  const editable = version.status === "draft" || version.status === "changes_requested";
  const locked = version.status === "submitted" || version.status === "approved";
  const set = (patch: Partial<Draft>) => change((current) => ({ ...current, ...patch }));
  const status = typeof state === "string" ? t(`builder.save.${state}`) : "problem" in state ? t(`builder.problem.${state.problem}`) : t("builder.save.failed", { reason: state.error });

  async function send() {
    if (!declarations) return;
    setBusy(true);
    setRefused("");
    try {
      await submit(declarations);
    } catch (error) {
      setRefused((error as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="min-w-0 text-3xl font-extrabold wrap-anywhere">{draft.title || t("builder.untitled")}</h1>
        <Badge>{t(`builder.status.${version.status}`)}</Badge>
      </div>

      {locked && <StateMessage title={t(`builder.locked.${version.status === "submitted" ? "submitted" : "approved"}.title`)} body={t("builder.locked.body")} />}
      {!locked && !editable && (
        <StateMessage title={t("builder.published.title")} body={t("builder.published.body")}
          action={<Button onClick={() => void flush(true)}>{t("builder.published.action")}</Button>} />
      )}
      {version.status === "changes_requested" && course.comments.length > 0 && (
        <section aria-labelledby="comments" className="grid gap-2 rounded-card border border-warning bg-surface p-4">
          <h2 id="comments" className="font-bold">{t("builder.comments")}</h2>
          <ul className="grid gap-1">
            {course.comments.map((comment, i) => {
              const lesson = draft.sections.flatMap((section) => section.lessons).find((item) => item.id === comment.lessonId);
              return <li key={i} className="wrap-anywhere">{lesson ? `${lesson.title}: ${comment.text}` : comment.text}</li>;
            })}
          </ul>
        </section>
      )}

      {editable && (
        <>
          <p role="status" className="text-sm text-muted">{status}{typeof state !== "string" && "error" in state && <> <Button variant="quiet" onClick={() => void flush(true)}>{t("error.server.action")}</Button></>}</p>
          <Stepper steps={STEPS.map((name) => t(`builder.step.${name}`))} current={step} />
          <section aria-labelledby="step" className="grid gap-4">
            <h2 id="step" className="text-xl font-bold">{t(`builder.step.${STEPS[step]!}`)}</h2>

            {step === 0 && (
              <>
                <Input label={t("builder.title")} hint={t("builder.title.hint")} value={draft.title} maxLength={120} required onChange={(event) => set({ title: event.target.value })} />
                <Input label={t("builder.subtitle")} value={draft.subtitle} maxLength={200} onChange={(event) => set({ subtitle: event.target.value })} />
                <Textarea label={t("builder.description")} value={draft.description} maxLength={5000} onChange={(event) => set({ description: event.target.value })} />
                <Select label={t("builder.category")} value={draft.categoryId} disabled={version.published} hint={version.published ? t("builder.category.fixed") : undefined} onChange={(event) => set({ categoryId: event.target.value })}>
                  <option value="">{t("builder.choose")}</option>
                  {categories.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </Select>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label={t("builder.level")} value={draft.level} onChange={(event) => set({ level: event.target.value as Draft["level"] })}>
                    {LEVELS.map((level) => <option key={level} value={level}>{t(`builder.level.${level}`)}</option>)}
                  </Select>
                  <Select label={t("builder.language")} value={draft.language} onChange={(event) => set({ language: event.target.value })}>
                    {LANGUAGES.map((language) => <option key={language} value={language}>{t(`builder.language.${language}`)}</option>)}
                  </Select>
                </div>
                <Textarea label={t("builder.outcomes")} hint={t("builder.lines")} value={draft.outcomes} onChange={(event) => set({ outcomes: event.target.value })} />
                <Textarea label={t("builder.prerequisites")} hint={t("builder.lines")} value={draft.prerequisites} onChange={(event) => set({ prerequisites: event.target.value })} />
                {files?.thumbnail && <div className="grid justify-items-start gap-2"><Badge tone="success">{t("builder.thumbnail.added")}</Badge><Thumbnail versionId={version.versionId} title={draft.title} /></div>}
                <FileUploader label={t("builder.thumbnail")} types={IMAGES} maxMegabytes={THUMBNAIL_MB} upload={async (file, progress) => { await upload("thumbnail", version.versionId, file, progress); }} />
                <p className="text-sm text-muted">{t("builder.thumbnail.hint")}</p>
              </>
            )}

            {step === 1 && <Curriculum draft={draft} change={change} />}

            {step === 2 && (
              <LessonContent draft={draft} files={files} upload={upload}
                editBody={(key, body) => change((current) => ({ ...current, sections: current.sections.map((section) => ({ ...section, lessons: section.lessons.map((lesson) => (lesson.key === key ? { ...lesson, body } : lesson)) })) }))} />
            )}

            {step === 3 && (
              <>
                <Input label={t("builder.price")} hint={t("builder.price.hint")} inputMode="decimal" value={draft.price} onChange={(event) => set({ price: event.target.value })} />
                <Input label={t("builder.validity")} hint={t("builder.validity.hint")} inputMode="numeric" value={draft.validity} onChange={(event) => set({ validity: event.target.value })} />
              </>
            )}

            {step === 4 && (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <dt className="text-muted">{t("builder.summary.sections")}</dt><dd>{draft.sections.length}</dd>
                  <dt className="text-muted">{t("builder.summary.lessons")}</dt><dd>{draft.sections.reduce((sum, section) => sum + section.lessons.length, 0)}</dd>
                  <dt className="text-muted">{t("builder.summary.price")}</dt><dd>{Number(draft.price) > 0 ? `₹${draft.price}` : t("builder.summary.free")}</dd>
                  <dt className="text-muted">{t("builder.summary.access")}</dt><dd>{draft.validity ? t("builder.summary.days", { days: draft.validity }) : t("builder.summary.lifetime")}</dd>
                </dl>
                <DeclarationFields answers={answers} onChange={(patch) => { setRefused(""); setAnswers((current) => ({ ...current, ...patch })); }} />
                <div role="alert" className="text-danger">{refused}</div>
                <Button className="justify-self-start" disabled={!declarations || busy} onClick={() => void send()}>{t("builder.submit")}</Button>
              </>
            )}
          </section>
          <div className="flex justify-between gap-2">
            <Button variant="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>{t("builder.back")}</Button>
            {step < STEPS.length - 1 && <Button onClick={() => { void flush(); setStep(step + 1); }}>{t("builder.next")}</Button>}
          </div>
        </>
      )}
    </div>
  );
}

export function CourseBuilder({ courseId }: { courseId: string }) {
  const course = useCourse(courseId);
  if (course.isError) return <StateMessage level="h1" title={t("authoring.failed")} body={t("error.server.body")} action={<Button onClick={() => void course.refetch()}>{t("error.server.action")}</Button>} />;
  if (course.data === undefined) return <p role="status">{t("ui.loading")}</p>;
  if (course.data === null) return <StateMessage level="h1" title={t("builder.missing.title")} body={t("builder.missing.body")} action={<Link href="/creator/courses" className="font-semibold text-primary underline">{t("authoring.title")}</Link>} />;
  return <Editor course={course.data} />;
}
