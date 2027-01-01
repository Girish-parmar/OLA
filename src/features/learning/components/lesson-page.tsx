"use client";

import Link from "next/link";
import { type ReactNode, useRef } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { StateMessage } from "@/components/ui/state-message";
import { Tabs } from "@/components/ui/tabs";
import { t } from "@/lib/i18n";
import { useArticle, useLearningState, useMarkComplete, useSetBookmark, useShowProgress } from "../hooks/use-learning";
import { clock, type LearningState, type Syllabus } from "../schemas/learning";
import { FileList } from "./files";
import { LessonList } from "./lesson-list";
import { Notes } from "./notes";
import { Player, type PlayerHandle } from "./player";
import { QuestionList } from "./questions";
import { ReviewForm } from "./review-form";

type Lesson = Syllabus["sections"][number]["lessons"][number];

export function LessonPage({ course, lesson }: { course: Syllabus; lesson: Lesson }) {
  const query = useLearningState(course.slug);
  const state = query.data;
  const all = course.sections.flatMap(({ lessons }) => lessons);
  const open = state?.enrolled || state?.teaches || false;
  const next = all.slice(all.findIndex(({ id }) => id === lesson.id) + 1).find((item) => open || item.is_preview);
  const last = state?.enrolled ? all.find(({ id }) => id === state.lastLessonId && id !== lesson.id) : undefined;
  // Beside the video on a wide screen, behind a button on a phone.
  const lessons = (
    <div className="lg:hidden">
      <Dialog title={t("player.lessons")} description={course.title} trigger={<Button variant="secondary">{t("learn.showLessons")}</Button>}>
        <LessonList course={course} state={state} current={lesson.id} />
      </Dialog>
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="grid min-w-0 grid-cols-1 content-start gap-6">
        <div className="grid gap-1">
          <p><Link href={`/courses/${course.slug}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("player.back")}: {course.title}</Link></p>
          <h1 className="text-2xl font-extrabold wrap-anywhere">{lesson.title}</h1>
          {state?.certificate && <p><Link href={`/learn/certificates/${state.certificate}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("learn.certificate")}</Link></p>}
          {last && <p><Link href={`/learn/${course.slug}/${last.id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{t("learn.continue", { lesson: last.title })}</Link></p>}
        </div>
        {query.isError ? <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />
          : query.isPending ? <p role="status" className="grid aspect-video place-items-center rounded-card border border-line">{t("ui.loading")}</p>
          : open || lesson.is_preview ? <OpenLesson course={course} lesson={lesson} state={state ?? null} next={next} lessons={lessons} />
          // The server refuses too. This only explains it.
          : <StateMessage title={t("learn.closed")} body={t("learn.closedBody")} action={<div className="flex flex-wrap justify-center gap-3"><Button asChild><Link href={`/courses/${course.slug}`}>{t("player.back")}</Link></Button>{lessons}</div>} />}
      </div>
      <aside aria-labelledby="lesson-list" className="hidden content-start gap-4 lg:grid">
        <h2 id="lesson-list" className="text-xl font-bold">{t("player.lessons")}</h2>
        <LessonList course={course} state={state} current={lesson.id} />
      </aside>
    </div>
  );
}

function OpenLesson({ course, lesson, state, next, lessons }: { course: Syllabus; lesson: Lesson; state: LearningState | null; next: Lesson | undefined; lessons: ReactNode }) {
  const player = useRef<PlayerHandle>(null);
  const mine = state?.lessons.find(({ id }) => id === lesson.id);
  const origin = mine?.origin ?? lesson.id;
  const learns = state?.enrolled ?? false;
  const show = useShowProgress(course.slug, lesson.id);
  const complete = useMarkComplete(course.slug, lesson.id);
  const bookmark = useSetBookmark(origin);
  const files = state?.files ?? [];
  const isVideo = lesson.type === "video";
  const onBookmark = (at: number) => bookmark.mutate({ lessonId: lesson.id, at, on: true }, { onSuccess: () => toast.success(t("learn.bookmarked", { time: clock(at) })), onError: (error) => toast.error(error.message) });
  return (
    <>
      {isVideo && <Player lessonId={lesson.id} title={lesson.title} startAt={mine?.positionS ?? 0} saves={learns} onProgress={show} onBookmark={learns ? onBookmark : undefined} handle={player} />}
      {lesson.type === "article" && <Article lessonId={lesson.id} />}
      {(lesson.type === "pdf" || lesson.type === "slides") && <FileList files={files.filter(({ lessonId }) => lessonId === lesson.id)} empty={t("learn.file.missing")} />}
      <div className="flex flex-wrap items-center gap-3">
        {learns && (mine?.completed ? <Badge tone="success">{t("learn.completed")}</Badge>
          : <Button variant="secondary" disabled={complete.isPending} onClick={() => complete.mutate(player.current?.time() ?? 0, { onError: (error) => toast.error(error.message) })}>{t("learn.markComplete")}</Button>)}
        {next && <Button asChild><Link href={`/learn/${course.slug}/${next.id}`} aria-label={`${t("learn.next")}: ${next.title}`}>{t("learn.next")}</Link></Button>}
        {lessons}
      </div>
      {state && (learns || state.teaches) && (
        <Tabs label={t("learn.tabs")} items={[
          ...(learns ? [{ id: "notes", title: t("learn.notes"), content: <Notes lessonId={lesson.id} origin={origin} time={isVideo ? () => player.current?.time() ?? 0 : null} onSeek={(at) => player.current?.seek(at)} /> }] : []),
          { id: "questions", title: t("learn.questions"), content: <QuestionList lessonId={lesson.id} mayAsk={learns} /> },
          { id: "files", title: t("learn.files"), content: <FileList files={files} empty={t("learn.file.none")} /> },
        ]} />
      )}
      {state && learns && <ReviewForm slug={course.slug} state={state} />}
    </>
  );
}

function Article({ lessonId }: { lessonId: string }) {
  const article = useArticle(lessonId);
  if (article.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void article.refetch()}>{t("error.server.action")}</Button>} />;
  if (article.isPending) return <p role="status">{t("ui.loading")}</p>;
  return <p className="max-w-prose whitespace-pre-line wrap-anywhere">{article.data ?? t("learn.article.missing")}</p>;
}
