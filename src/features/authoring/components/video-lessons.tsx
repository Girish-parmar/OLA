"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileUploader } from "@/components/ui/file-uploader";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useUploadVideo, useVideoLessons } from "../hooks/use-video";
import { VIDEO_TYPES } from "../schemas/video";

export function VideoLessons() {
  const lessons = useVideoLessons();
  const upload = useUploadVideo();
  if (lessons.isError) return <StateMessage title={t("authoring.failed")} body={t("error.server.body")} action={<Button onClick={() => void lessons.refetch()}>{t("error.server.action")}</Button>} />;
  if (!lessons.data) return <p role="status">{t("ui.loading")}</p>;
  if (!lessons.data.length) return <StateMessage title={t("authoring.empty.title")} body={t("authoring.empty.body")} />;
  return (
    <ul className="grid gap-4">
      {lessons.data.map((lesson) => (
        <li key={lesson.lesson_id} className="grid gap-3 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="min-w-0 text-lg font-bold wrap-anywhere">{lesson.lesson_title}</h2>
            <Badge tone={lesson.status === "ready" ? "success" : lesson.status === "failed" ? "danger" : "neutral"}>{t(`authoring.status.${lesson.status ?? "none"}`)}</Badge>
          </div>
          <p className="text-sm text-muted wrap-anywhere">{lesson.course_title}</p>
          <FileUploader
            label={t(lesson.asset_id ? "authoring.replace" : "authoring.upload", { name: lesson.lesson_title })}
            types={VIDEO_TYPES}
            maxMegabytes={Math.floor(lesson.max_bytes / 1024 / 1024)}
            upload={(file, progress) => upload(lesson.lesson_id, file, progress)}
          />
        </li>
      ))}
    </ul>
  );
}
