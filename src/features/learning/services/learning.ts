import { z } from "zod";
import { callAction, callOptionalAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import { type LearningState, type Marks, marksSchema, type Progress, progressSchema, type Questions, questionsSchema, stateSchema, type WaitingQuestions, waitingQuestionsSchema } from "../schemas/learning";
import type { Part } from "../schemas/watched";

/** Messages of our own database functions are written for people, after a code. */
function fail(error: { message: string }): never {
  const [, text] = /^[A-Z_]+: (.+)$/.exec(error.message) ?? [];
  throw new Error(text ?? t("staff.failed"));
}

export async function getState(slug: string): Promise<LearningState | null> {
  const { data, error } = await browserDatabase().rpc("learning_state", { p_slug: slug });
  if (error) fail(error);
  return stateSchema.nullable().parse(data);
}
export async function getArticle(lessonId: string): Promise<string | null> {
  const { data, error } = await browserDatabase().rpc("lesson_article", { p_lesson: lessonId });
  if (error) fail(error);
  return z.string().nullable().parse(data);
}

/** `leaving` lets the browser finish sending after the page has closed. */
export const saveProgress = async (input: { lessonId: string; positionS: number; watched: Part[]; complete: boolean }, leaving = false): Promise<Progress> =>
  progressSchema.parse(await callAction("save-progress", input, undefined, leaving));

export async function getFileLink(assetId: string): Promise<string> {
  return z.object({ url: z.url() }).parse(await callOptionalAction("get-file", { assetId })).url;
}

/** `origin` is the lesson as first made, where marks are kept. */
export async function listMarks(origin: string): Promise<Marks> {
  const database = browserDatabase();
  const [notes, bookmarks] = await Promise.all([
    database.from("notes").select("id, at_s, body").eq("lesson_id", origin).order("at_s", { nullsFirst: true }).order("created_at"),
    database.from("bookmarks").select("id, at_s").eq("lesson_id", origin).order("at_s"),
  ]);
  if (notes.error || bookmarks.error) throw new Error(t("staff.failed"));
  return marksSchema.parse({ notes: notes.data, bookmarks: bookmarks.data });
}
/** `body` null removes the note. */
export async function saveNote(input: { lessonId: string; id: string | null; at: number | null; body: string | null }): Promise<void> {
  const { error } = await browserDatabase().rpc("save_note", { p_lesson: input.lessonId, p_note: input.id!, p_at: input.at!, p_body: input.body! });
  if (error) fail(error);
}
export async function setBookmark(input: { lessonId: string; at: number; on: boolean }): Promise<void> {
  const { error } = await browserDatabase().rpc("set_bookmark", { p_lesson: input.lessonId, p_at: input.at, p_on: input.on });
  if (error) fail(error);
}

export async function listQuestions(lessonId: string, limit: number): Promise<Questions> {
  const { data, error } = await browserDatabase().rpc("lesson_questions", { p_lesson: lessonId, p_limit: limit });
  if (error) fail(error);
  return questionsSchema.parse(data);
}
export const postQuestion = (input: { lessonId: string; threadId: string | null; body: string }) => callAction("post-question", input);
export const submitReview = (input: { courseId: string; rating: number; body: string | null }) => callAction("submit-review", input);

/** For a creator: questions on their own courses that wait for an answer. */
export async function listWaitingQuestions(): Promise<WaitingQuestions> {
  const { data, error } = await browserDatabase().rpc("creator_questions");
  if (error) throw new Error(t("staff.failed"));
  return waitingQuestionsSchema.parse(data);
}
