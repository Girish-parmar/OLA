import { Upload } from "tus-js-client";
import { callAction } from "@/lib/call-action";
import { browserDatabase } from "@/lib/supabase-browser";
import { uploadTargetSchema, type VideoLesson, videoLessonSchema } from "../schemas/video";

async function read(): Promise<VideoLesson[]> {
  const { data, error } = await browserDatabase().rpc("my_video_lessons");
  if (error) throw new Error(`Lesson list failed (${error.code})`);
  return videoLessonSchema.array().parse(data);
}

/** Your video lessons. Asks the video host about any that are not finished yet. */
export async function listVideoLessons(): Promise<VideoLesson[]> {
  const lessons = await read();
  const waiting = lessons.filter((lesson) => lesson.asset_id && (lesson.status === "uploading" || lesson.status === "processing"));
  if (!waiting.length) return lessons;
  // One that cannot be checked now is simply checked again later.
  await Promise.allSettled(waiting.map((lesson) => callAction("complete-upload", { assetId: lesson.asset_id })));
  return read();
}

/** Sends the file straight to the video host, carrying on from where an earlier try stopped. */
export async function uploadVideo(lessonId: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  const target = uploadTargetSchema.parse(await callAction("create-upload", { lessonId, kind: "video", name: file.name, size: file.size }));
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: target.endpoint,
      headers: target.headers,
      metadata: { filetype: file.type, title: file.name },
      retryDelays: [0, 3_000, 10_000, 30_000],
      chunkSize: 50 * 1024 * 1024,
      removeFingerprintOnSuccess: true,
      fingerprint: async () => `ola-${target.assetId}-${file.size}-${file.lastModified}`,
      onProgress: (sent, total) => onProgress(Math.round((sent / total) * 100)),
      onError: reject,
      onSuccess: () => resolve(),
    });
    void upload.findPreviousUploads().then((earlier) => {
      if (earlier[0]) upload.resumeFromPreviousUpload(earlier[0]);
      upload.start();
    }, reject);
  });
  await callAction("complete-upload", { assetId: target.assetId }).catch(() => undefined);
}
