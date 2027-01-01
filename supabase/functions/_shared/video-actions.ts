import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import { AppError } from "./errors.ts";
import { finishFileUpload, type Scanner, startFileUpload, startTicketFile } from "./file-uploads.ts";
import type { ActionConfig } from "./pipeline.ts";
import type { VideoHost } from "./video.ts";

/** A playback link must be used to start watching within this time. */
export const PLAYBACK_SECONDS = 300;
/** An interrupted upload can be resumed for this long. */
export const UPLOAD_SECONDS = 6 * 3600;

const HOUR = 3600;
// The database functions decide who may add a video: the course's creator or staff who edit courses.
const uploader = { access: { kind: "user", permission: null, userLimit: { max: 30, windowSeconds: HOUR } }, ipLimit: { max: 60, windowSeconds: HOUR } } as const;
const now = () => Math.floor(Date.now() / 1000);

function need(host: VideoHost | null): VideoHost {
  if (!host) throw new AppError("FEATURE_DISABLED", "Video is not set up yet.");
  return host;
}

const size = z.number().int().positive();
const fileName = (pattern: RegExp, message: string) => z.string().max(200).regex(pattern, message);

const createInput = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("video"), lessonId: z.uuid(), name: fileName(/\.(mp4|mov|mkv|webm)$/i, "Use an MP4, MOV, MKV or WebM file."), size }),
  z.strictObject({ kind: z.literal("document"), lessonId: z.uuid(), name: fileName(/\.pdf$/i, "Use a PDF file."), size }),
  z.strictObject({ kind: z.literal("slides"), lessonId: z.uuid(), name: fileName(/\.(pdf|pptx)$/i, "Use a PDF or PowerPoint (PPTX) file."), size }),
  // A thumbnail belongs to the course version, not to a lesson.
  z.strictObject({ kind: z.literal("thumbnail"), versionId: z.uuid(), name: fileName(/\.(jpe?g|png)$/i, "Use a JPEG or PNG image."), size }),
  // Belongs to the person until their support message is sent.
  z.strictObject({ kind: z.literal("ticket"), name: fileName(/\.(pdf|jpe?g|png)$/i, "Use a PDF, JPEG or PNG file."), size }),
]);

export function createUpload(admin: SupabaseClient, video: VideoHost | null): ActionConfig<typeof createInput> {
  return {
    ...uploader, action: "create-upload", input: createInput,
    async service({ input, userId, ip, requestId }) {
      if (input.kind === "ticket") return startTicketFile(admin, userId, input.name, input.size);
      if (input.kind !== "video") {
        return startFileUpload(admin, userId, input.kind, input.kind === "thumbnail" ? input.versionId : input.lessonId, input.size);
      }
      const host = need(video);
      // Checked before anything is made at the host, and again when it is recorded.
      const title = await callDatabase(admin, "prepare_video", { p_user: userId, p_lesson: input.lessonId, p_size: input.size });
      const earlier = await callDatabase(admin, "resume_video", { p_user: userId, p_lesson: input.lessonId, p_size: input.size }) as
        { assetId: string; videoId: string } | null;
      const videoId = earlier?.videoId ?? await host.create(String(title));
      const assetId = earlier?.assetId ?? await callDatabase(admin, "add_video", {
        p_user: userId, p_lesson: input.lessonId, p_provider_id: videoId, p_size: input.size, p_ip: ip, p_request_id: requestId,
      });
      return { assetId, ...(await host.uploadTarget(videoId, now() + UPLOAD_SECONDS)) };
    },
  };
}

const completeInput = z.strictObject({ assetId: z.uuid() });

/** Checks an uploaded file, or asks the video host how far it has got. Call again while the answer is "processing". */
export function completeUpload(admin: SupabaseClient, video: VideoHost | null, scanner: Scanner | null = null): ActionConfig<typeof completeInput> {
  return {
    ...uploader, action: "complete-upload", input: completeInput,
    access: { ...uploader.access, userLimit: { max: 600, windowSeconds: HOUR } },
    ipLimit: { max: 1200, windowSeconds: HOUR },
    async service({ input, userId, ip, requestId }) {
      const file = await finishFileUpload(admin, scanner, { userId, assetId: input.assetId, ip, requestId });
      if (file) return file;
      const videoId = await callDatabase(admin, "video_of_upload", { p_user: userId, p_asset: input.assetId });
      const state = await need(video).state(String(videoId));
      const { error } = await admin.from("video_assets").update({ status: state.status, duration_s: state.durationS }).eq("id", input.assetId);
      if (error) throw new Error(`Video status not saved (${error.code})`);
      return state;
    },
  };
}

const playInput = z.strictObject({ lessonId: z.uuid() });

export function getPlayback(admin: SupabaseClient, video: VideoHost | null): ActionConfig<typeof playInput> {
  return {
    action: "get-playback", input: playInput,
    access: { kind: "optional" },
    ipLimit: { max: 120, windowSeconds: 300 },
    async service({ input, userId }) {
      const videoId = await callDatabase(admin, "video_to_play", { p_user: userId, p_lesson: input.lessonId });
      const expires = now() + PLAYBACK_SECONDS;
      return { url: await need(video).playbackUrl(String(videoId), expires), expiresAt: new Date(expires * 1000).toISOString() };
    },
  };
}

const usageInput = z.strictObject({});
type Totals = { videos: number; seconds: number; bytes: number; deliveryCentsPerGb: number; storageCentsPerGb: number; warningCents: number };
const GB = 1_000_000_000;

/** Stored video, data delivered this month (UTC) and an estimate of its cost in US cents (CR-6). */
export function getVideoUsage(admin: SupabaseClient, video: VideoHost | null): ActionConfig<typeof usageInput> {
  return {
    action: "get-video-usage", input: usageInput,
    access: { kind: "user", permission: "setting.view", userLimit: { max: 60, windowSeconds: HOUR } },
    ipLimit: { max: 120, windowSeconds: HOUR },
    async service() {
      const totals = await callDatabase(admin, "video_totals", {}) as Totals;
      const today = new Date();
      let deliveredBytes: number | null = null;
      let delivery: "ok" | "not_set_up" | "failed" = "not_set_up";
      try {
        deliveredBytes = video ? await video.delivered(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)), today) : null;
        if (deliveredBytes !== null) delivery = "ok";
      } catch {
        delivery = "failed"; // The rest of the page is still useful.
      }
      const estimateCents = Math.round((totals.bytes / GB) * totals.storageCentsPerGb + ((deliveredBytes ?? 0) / GB) * totals.deliveryCentsPerGb);
      return {
        videos: totals.videos, seconds: totals.seconds, storedBytes: totals.bytes, deliveredBytes, delivery,
        estimateCents, warningCents: totals.warningCents, over: estimateCents >= totals.warningCents,
      };
    },
  };
}
