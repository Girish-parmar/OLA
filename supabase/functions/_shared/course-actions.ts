import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const limited = (max: number) => ({ userLimit: { max, windowSeconds: HOUR } });
const ipLimit = { max: 1200, windowSeconds: HOUR };

const title = z.string().trim().min(2, "Use at least 2 characters for every title.").max(120, "Use 120 characters or fewer for a title.");
const optional = (max: number, min = 0) => z.string().trim().min(min).max(max).nullable().default(null).catch(null);
const list = z.array(z.string().trim().min(1).max(200)).max(20).default([]);

const lesson = z.strictObject({
  id: z.uuid().optional(),
  title,
  type: z.enum(["video", "pdf", "article", "slides"]),
  isPreview: z.boolean().default(false),
  required: z.boolean().default(true),
  body: z.string().max(20_000, "An article can hold 20,000 characters.").optional(),
});
const saveInput = z.strictObject({
  courseId: z.uuid().optional(),
  title,
  subtitle: optional(200, 2),
  description: z.string().trim().max(5000, "Use 5,000 characters or fewer for the description.").nullable().default(null),
  categoryId: z.uuid().nullable().default(null),
  level: z.enum(["all_levels", "beginner", "intermediate", "advanced"]).default("all_levels"),
  language: z.string().regex(/^[a-z]{2}$/).default("en"),
  outcomes: list,
  prerequisites: list,
  pricePaise: z.int().min(0).max(100_000_000).refine((value) => value === 0 || value >= 100, "The price is free or at least ₹1."),
  validityDays: z.int().min(1).max(3650, "Access lasts 1 to 3,650 days, or a lifetime.").nullable(),
  sections: z.array(z.strictObject({ id: z.uuid().optional(), title, lessons: z.array(lesson).max(100) })).max(50),
});

// The database functions check ownership and every workflow rule again, in the same transaction as the change.
export function saveCourseDraft(admin: SupabaseClient): ActionConfig<typeof saveInput> {
  return {
    action: "save-course-draft", input: saveInput, ipLimit, maxBodyBytes: 1024 * 1024,
    access: { kind: "user", permission: null, ...limited(600) },
    service: ({ input: { courseId, ...data }, userId, ip, requestId }) =>
      callDatabase(admin, "save_course_draft", { p_user: userId, p_course: courseId ?? null, p_data: data, p_ip: ip, p_request_id: requestId }),
  };
}

const submitInput = z.strictObject({
  versionId: z.uuid(),
  copyrightDeclared: z.literal(true, "Confirm that you have the right to use everything in this course."),
  claimsDeclared: z.literal(true, "Confirm that the course makes no false or unproved claims."),
  topic: z.enum(["none", "finance", "health", "law"], "Say whether the course is about finance, health or law."),
  usesAi: z.boolean("Say whether any material was made with AI."),
  /** The newest share price shown, or null when the course shows none. */
  priceDataUntil: z.iso.date("Give the date of the newest share price.").nullable(),
});

export function submitCourse(admin: SupabaseClient): ActionConfig<typeof submitInput> {
  return {
    action: "submit-course", input: submitInput, ipLimit, access: { kind: "user", permission: null, ...limited(30) },
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "submit_course", {
        p_user: userId, p_version: input.versionId, p_topic: input.topic === "none" ? null : input.topic, p_uses_ai: input.usesAi,
        p_price_data_until: input.priceDataUntil, p_ip: ip, p_request_id: requestId,
      }),
  };
}

const decideInput = z.strictObject({
  versionId: z.uuid(),
  decision: z.enum(["approved", "changes_requested"]),
  checklist: z.strictObject({ quality: z.boolean(), copyright: z.boolean(), pricing: z.boolean() }),
  /** One answer for each content check of this version. Approving needs all of them ticked. */
  checks: z.strictObject({
    topic: z.boolean(), ai_label: z.boolean(), claims: z.boolean(), recognition: z.boolean(), testimonials: z.boolean(),
    regulated_topic: z.boolean().optional(), market_data: z.boolean().optional(),
  }),
  comments: z.array(z.strictObject({ lessonId: z.uuid().optional(), text: z.string().trim().min(5).max(1000) })).max(100).default([]),
});

export function decideCourse(admin: SupabaseClient): ActionConfig<typeof decideInput> {
  return {
    action: "decide-course", input: decideInput, ipLimit, access: { kind: "user", permission: "course.approve", ...limited(120) },
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "decide_course", {
        p_user: userId, p_version: input.versionId, p_decision: input.decision, p_checklist: input.checklist, p_checks: input.checks,
        p_comments: input.comments, p_ip: ip, p_request_id: requestId,
      }),
  };
}

const publishInput = z.strictObject({ versionId: z.uuid() });

export function publishCourse(admin: SupabaseClient, refresh: () => Promise<boolean>): ActionConfig<typeof publishInput> {
  return {
    action: "publish-course", input: publishInput, ipLimit, access: { kind: "user", permission: "course.publish", ...limited(60) },
    async service({ input, userId, ip, requestId }) {
      const result = await callDatabase(admin, "publish_course", { p_user: userId, p_version: input.versionId, p_ip: ip, p_request_id: requestId });
      await refresh(); // If the site cannot be told, the change still shows within about 5 minutes.
      return result;
    },
  };
}

const unpublishInput = z.strictObject({
  versionId: z.uuid(),
  reason: z.string().trim().min(10, "Give a reason of 10 to 500 characters.").max(500, "Give a reason of 10 to 500 characters."),
});

/** Takes a published course down. publish-course puts the same version back. */
export function unpublishCourse(admin: SupabaseClient, refresh: () => Promise<boolean>): ActionConfig<typeof unpublishInput> {
  return {
    action: "unpublish-course", input: unpublishInput, ipLimit, access: { kind: "user", permission: "course.publish", ...limited(60) },
    async service({ input, userId, ip, requestId }) {
      const result = await callDatabase(admin, "unpublish_course", { p_user: userId, p_version: input.versionId, p_reason: input.reason, p_ip: ip, p_request_id: requestId });
      await refresh(); // If the site cannot be told, its saved pages may show the course for about 5 more minutes.
      return result;
    },
  };
}
