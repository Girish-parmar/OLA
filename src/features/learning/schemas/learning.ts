import { z } from "zod";

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export const progressSchema = z.object({ positionS: z.number(), watchedPct: z.number(), completed: z.boolean(), percent: z.number() });
export type Progress = z.output<typeof progressSchema>;

export const stateSchema = z.object({
  courseId: z.uuid(), teaches: z.boolean(), enrolled: z.boolean(), percent: z.number(), lastLessonId: z.uuid().nullable(), certificate: z.string().nullable(),
  lessons: z.array(z.object({ id: z.uuid(), origin: z.uuid(), positionS: z.number(), watchedPct: z.number(), completed: z.boolean() })),
  files: z.array(z.object({ id: z.uuid(), lessonId: z.uuid(), title: z.string(), kind: z.enum(["document", "slides", "resource"]) })),
  review: z.object({ rating: z.number(), body: z.string().nullable(), hidden: z.boolean() }).nullable(),
});
export type LearningState = z.output<typeof stateSchema>;

export const marksSchema = z.object({
  notes: z.array(z.object({ id: z.uuid(), at_s: z.number().nullable(), body: z.string() })),
  bookmarks: z.array(z.object({ id: z.uuid(), at_s: z.number() })),
});
export type Marks = z.output<typeof marksSchema>;

/** Hidden ones reach only people who may hide posts. */
const post = { id: z.uuid(), name: z.string(), body: z.string(), at: z.string(), hidden: z.boolean() };
export const questionsSchema = z.object({
  mayHide: z.boolean(), total: z.number(), rows: z.array(z.object({ ...post, mayReply: z.boolean(), posts: z.array(z.object({ ...post, fromTeacher: z.boolean() })) })),
});
export type Questions = z.output<typeof questionsSchema>;

export const reviewsSchema = z.object({ total: z.number(), rows: z.array(z.object({ id: z.uuid(), name: z.string(), rating: z.number(), body: z.string().nullable(), at: z.string() })) });
export type Reviews = z.output<typeof reviewsSchema>;

export const staffReviewsSchema = z.object({
  total: z.number(),
  rows: z.array(z.object({ id: z.uuid(), name: z.string(), rating: z.number(), body: z.string().nullable(), at: z.string(), slug: z.string(), course: z.string(), reason: z.string().nullable() })),
});
export type StaffReviews = z.output<typeof staffReviewsSchema>;
export type PostKind = "review" | "question" | "answer";

export const noteForm = z.object({ body: z.string().trim().min(1, "learn.error.note").max(2000, "learn.error.note") });
export const questionForm = z.object({ body: z.string().trim().min(5, "learn.error.question").max(2000, "learn.error.question") });
export const answerForm = z.object({ body: z.string().trim().min(1, "learn.error.note").max(2000, "learn.error.note") });
export type TextForm = { body: string };
export const reviewForm = z.object({
  rating: z.coerce.number<string>().int().min(1, "learn.error.rating").max(5, "learn.error.rating"),
  body: z.string().trim().max(2000, "learn.error.review").refine((text) => text === "" || text.length >= 10, "learn.error.review"),
});

/** What the lesson page needs to know about the public course. */
export type Syllabus = { slug: string; title: string; sections: { title: string; lessons: { id: string; title: string; type: "video" | "pdf" | "article" | "slides"; is_preview: boolean }[] }[] };

export function clock(seconds: number): string {
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60];
  const two = (value: number) => String(value).padStart(2, "0");
  return hours ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
}

export const waitingQuestionsSchema = z.object({
  total: z.number(),
  rows: z.object({
    id: z.uuid(), lessonId: z.uuid(), lesson: z.string(), course: z.string(), name: z.string(), body: z.string(), at: z.string(),
    posts: z.object({ id: z.uuid(), name: z.string(), fromTeacher: z.boolean(), body: z.string(), at: z.string() }).array(),
  }).array(),
});
export type WaitingQuestions = z.output<typeof waitingQuestionsSchema>;
