import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
// Many learners may share one address, such as a college. The limit for each person is the tighter one.
const learner = (max: number) => ({ access: { kind: "user" as const, permission: null, userLimit: { max, windowSeconds: HOUR } }, ipLimit: { max: max * 20, windowSeconds: HOUR } });

const second = z.number().int().min(0).max(86_400);
const progressInput = z.strictObject({
  lessonId: z.uuid(), positionS: second,
  watched: z.array(z.tuple([second, second]).refine(([from, to]) => from < to, "A part must end after it starts.")).max(200),
  complete: z.boolean(),
});
/** The database decides who may save and whether that much can have been watched. */
export function saveProgress(admin: SupabaseClient): ActionConfig<typeof progressInput> {
  return {
    ...learner(900), action: "save-progress", input: progressInput,
    service: ({ input, userId }) => callDatabase(admin, "save_progress", { p_user: userId, p_lesson: input.lessonId, p_position: input.positionS, p_ranges: input.watched, p_complete: input.complete }),
  };
}

const questionInput = z.strictObject({ lessonId: z.uuid(), threadId: z.uuid().nullable(), body: z.string().trim().min(1, "Write something first.").max(2000) });
export function postQuestion(admin: SupabaseClient): ActionConfig<typeof questionInput> {
  return {
    ...learner(30), action: "post-question", input: questionInput,
    service: ({ input, userId }) => callDatabase(admin, "post_question", { p_user: userId, p_lesson: input.lessonId, p_thread: input.threadId, p_body: input.body }),
  };
}

const reviewInput = z.strictObject({ courseId: z.uuid(), rating: z.number().int().min(1).max(5), body: z.string().trim().min(10, "Write at least 10 characters, or nothing.").max(2000).nullable() });
export function submitReview(admin: SupabaseClient): ActionConfig<typeof reviewInput> {
  return {
    ...learner(20), action: "submit-review", input: reviewInput,
    service: ({ input, userId }) => callDatabase(admin, "submit_review", { p_user: userId, p_course: input.courseId, p_rating: input.rating, p_body: input.body }),
  };
}
