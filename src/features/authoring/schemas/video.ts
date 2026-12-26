import { z } from "zod";

export const videoLessonSchema = z.object({
  lesson_id: z.uuid(), course_title: z.string(), lesson_title: z.string(), asset_id: z.uuid().nullable(),
  status: z.enum(["uploading", "processing", "ready", "failed"]).nullable(), duration_s: z.number().nullable(), max_bytes: z.number(),
});
export type VideoLesson = z.output<typeof videoLessonSchema>;

export const uploadTargetSchema = z.object({
  assetId: z.uuid(), endpoint: z.url({ protocol: /^https$/ }), headers: z.record(z.string(), z.string()),
});

/** Browsers name video types differently. The server checks the file name. */
export const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "MP4", "video/quicktime": "MOV", "video/x-matroska": "MKV", "video/matroska": "MKV", "video/webm": "WebM",
};
