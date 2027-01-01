import { z } from "zod";
import type { ContentCheck, Rule, Topic } from "./content";
import type { CourseState, Files, LessonType, LEVELS } from "./builder";

export const CHECKS = ["quality", "copyright", "pricing"] as const;
export type Checklist = Record<(typeof CHECKS)[number], boolean>;
export type Decision = "approved" | "changes_requested";

export type QueueItem = { id: string; title: string; versionNo: number; creator: string | null; sentAt: string | null; own: boolean };
export type QueueStatus = "submitted" | "approved" | "unpublished";
export type Queue = { items: QueueItem[]; total: number };

const commentsSchema = z.array(z.object({ lessonId: z.string().optional(), text: z.string() }));
export type Comment = z.output<typeof commentsSchema>[number];
export const readComments = (value: unknown) => commentsSchema.parse(value);

export type ReviewLesson = { id: string; title: string; type: LessonType; isPreview: boolean; required: boolean; body: string | null; assetId: string | null; scan: Files["lessons"][string] | null };
export type ReviewCourse = QueueItem & {
  status: CourseState; subtitle: string | null; description: string | null; category: string | null; level: (typeof LEVELS)[number]; language: string;
  outcomes: string[]; prerequisites: string[]; pricePaise: number; validityDays: number | null; thumbnail: boolean;
  topic: Topic; usesAi: boolean | null; priceDataUntil: string | null; checks: ContentCheck[];
  sections: { id: string; title: string; lessons: ReviewLesson[] }[];
  history: { id: string; decision: CourseState; at: string; comments: Comment[] }[];
};

/** What the reviewer has filled in. `lessons` holds comments by lesson id. */
export type ReviewForm = { checklist: Checklist; checks: Partial<Record<Rule, boolean>>; general: string; lessons: Record<string, string> };
export const EMPTY_FORM: ReviewForm = { checklist: { quality: false, copyright: false, pricing: false }, checks: {}, general: "", lessons: {} };

export function toComments(form: ReviewForm): Comment[] {
  const comments: Comment[] = Object.entries(form.lessons).map(([lessonId, text]) => ({ lessonId, text: text.trim() }));
  return [...comments, { text: form.general.trim() }].filter((comment) => comment.text !== "");
}

/** What stops a decision. The server checks everything again. */
export function reviewProblem(decision: Decision, form: ReviewForm, rules: Rule[]): "checklist" | "comments" | "short" | null {
  const comments = toComments(form);
  if (comments.some(({ text }) => text.length < 5 || text.length > 1000)) return "short";
  if (decision === "approved") return CHECKS.every((check) => form.checklist[check]) && rules.every((rule) => form.checks[rule]) ? null : "checklist";
  return comments.length ? null : "comments";
}
