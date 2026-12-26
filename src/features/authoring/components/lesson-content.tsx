"use client";

import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/field";
import { FileUploader } from "@/components/ui/file-uploader";
import { t } from "@/lib/i18n";
import { useUploadVideo, useVideoLessons } from "../hooks/use-video";
import type { Draft, FileKind, Files, Lesson } from "../schemas/builder";
import { VIDEO_TYPES } from "../schemas/video";

type Upload = (kind: FileKind, targetId: string, file: File, onProgress: (percent: number) => void) => Promise<unknown>;
const PDF = { "application/pdf": "PDF" };
const SLIDES = { ...PDF, "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PPTX" };
const DOCUMENT_MB = 50; // shown to people; the server enforces its own setting

function Video({ lesson }: { lesson: Lesson & { id: string } }) {
  const lessons = useVideoLessons();
  const upload = useUploadVideo();
  const video = lessons.data?.find((item) => item.lesson_id === lesson.id);
  // The list is older than a lesson that was just saved.
  if (!video) return <p role="status">{t("ui.loading")}</p>;
  return (
    <>
      <p><Badge tone={video.status === "ready" ? "success" : video.status === "failed" ? "danger" : "neutral"}>{t(`authoring.status.${video.status ?? "none"}`)}</Badge></p>
      <FileUploader label={t(video.asset_id ? "authoring.replace" : "authoring.upload", { name: lesson.title })} types={VIDEO_TYPES}
        maxMegabytes={Math.floor(video.max_bytes / 1024 / 1024)} upload={(file, progress) => upload(lesson.id, file, progress)} />
    </>
  );
}

export function LessonContent({ draft, files, upload, editBody }: { draft: Draft; files: Files | undefined; upload: Upload; editBody: (key: string, body: string) => void }) {
  const lessons = draft.sections.flatMap((section) => section.lessons);
  if (!lessons.length) return <p>{t("builder.noLessons")}</p>;
  return (
    <ul className="grid gap-4">
      {lessons.map((lesson) => {
        const scan = lesson.id ? files?.lessons[lesson.id] : undefined;
        return (
          <li key={lesson.key} className="grid gap-3 rounded-card border border-line bg-surface p-4">
            <h3 className="font-bold wrap-anywhere">{lesson.title}</h3>
            {lesson.type === "article" && <Textarea label={t("builder.article", { name: lesson.title })} rows={8} maxLength={20_000} value={lesson.body} onChange={(event) => editBody(lesson.key, event.target.value)} />}
            {lesson.type !== "article" && !lesson.id && <p role="status">{t("builder.savingLesson")}</p>}
            {lesson.type === "video" && lesson.id && <Video lesson={{ ...lesson, id: lesson.id }} />}
            {(lesson.type === "pdf" || lesson.type === "slides") && lesson.id && (
              <>
                <p><Badge tone={scan === "clean" ? "success" : scan === "infected" || scan === "failed" ? "danger" : "neutral"}>{t(`builder.scan.${scan ?? "none"}`)}</Badge></p>
                <FileUploader label={t("builder.file", { name: lesson.title })} types={lesson.type === "pdf" ? PDF : SLIDES} maxMegabytes={DOCUMENT_MB}
                  upload={async (file, progress) => { await upload(lesson.type === "pdf" ? "document" : "slides", lesson.id!, file, progress); }} />
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
