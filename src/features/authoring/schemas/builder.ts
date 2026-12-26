import { z } from "zod";

export const LESSON_TYPES = ["video", "article", "pdf", "slides"] as const;
export const LEVELS = ["all_levels", "beginner", "intermediate", "advanced"] as const;
export const LANGUAGES = ["en", "hi"] as const;
export type LessonType = (typeof LESSON_TYPES)[number];
export type CourseState = "draft" | "submitted" | "changes_requested" | "approved" | "published" | "unpublished" | "archived";

/** `key` stays the same on screen. `id` is set by the server after the first save. */
export type Lesson = { key: string; id?: string; title: string; type: LessonType; isPreview: boolean; required: boolean; body: string };
export type Section = { key: string; id?: string; title: string; lessons: Lesson[] };
export type Draft = {
  title: string; subtitle: string; description: string; categoryId: string; level: (typeof LEVELS)[number]; language: string;
  outcomes: string; prerequisites: string; price: string; validity: string; sections: Section[];
};
export type Version = { courseId: string; versionId: string; status: CourseState; published: boolean };
export type Course = { draft: Draft; version: Version; comments: { lessonId?: string; text: string }[] };

export const savedSchema = z.object({
  courseId: z.uuid(), versionId: z.uuid(), versionNo: z.number(), status: z.string(),
  sections: z.array(z.object({ id: z.uuid(), lessons: z.array(z.object({ id: z.uuid() })) })),
});
export type Saved = z.output<typeof savedSchema>;

export const fileTargetSchema = z.object({ assetId: z.uuid(), bucket: z.string(), objectName: z.string(), token: z.string() });
export type FileKind = "thumbnail" | "document" | "slides";
export type FileResult = "ready" | "clean" | "pending" | "infected" | "failed";
export type Files = { thumbnail: boolean; lessons: Record<string, Exclude<FileResult, "ready">> };

const lines = (value: string) => value.split("\n").map((line) => line.trim()).filter(Boolean);
const PRICE = /^\d{1,6}(\.\d{1,2})?$/;

export type Problem = "title" | "names" | "price" | "validity" | "lines";

/** What stops an autosave. The server checks everything again. */
export function problem(draft: Draft): Problem | null {
  const short = (value: string) => value.trim().length < 2;
  if (short(draft.title)) return "title";
  if (draft.sections.some((section) => short(section.title) || section.lessons.some((lesson) => short(lesson.title)))) return "names";
  const price = draft.price.trim();
  if (price !== "" && (!PRICE.test(price) || (Number(price) > 0 && Number(price) < 1))) return "price";
  if (draft.validity !== "" && !(/^\d+$/.test(draft.validity) && Number(draft.validity) >= 1 && Number(draft.validity) <= 3650)) return "validity";
  const all = [lines(draft.outcomes), lines(draft.prerequisites)];
  return all.some((list) => list.length > 20 || list.some((line) => line.length > 200)) ? "lines" : null;
}

export function toInput(draft: Draft, courseId: string | null): Record<string, unknown> {
  return {
    ...(courseId ? { courseId } : {}),
    title: draft.title.trim(),
    subtitle: draft.subtitle.trim().length >= 2 ? draft.subtitle.trim() : null,
    description: draft.description.trim() || null,
    categoryId: draft.categoryId || null,
    level: draft.level,
    language: draft.language,
    outcomes: lines(draft.outcomes),
    prerequisites: lines(draft.prerequisites),
    pricePaise: Math.round(Number(draft.price.trim() || "0") * 100),
    validityDays: draft.validity === "" ? null : Number(draft.validity),
    sections: draft.sections.map((section) => ({
      ...(section.id ? { id: section.id } : {}),
      title: section.title.trim(),
      lessons: section.lessons.map((lesson) => ({
        ...(lesson.id ? { id: lesson.id } : {}),
        title: lesson.title.trim(), type: lesson.type, isPreview: lesson.isPreview, required: lesson.required,
        ...(lesson.type === "article" ? { body: lesson.body } : {}),
      })),
    })),
  };
}

/** Puts the ids from a save onto what is on screen now, which may have moved on since it was sent. */
export function withIds(current: Draft, sent: Draft, saved: Saved): Draft {
  const ids = new Map<string, string>();
  sent.sections.forEach((section, i) => {
    ids.set(section.key, saved.sections[i]!.id);
    section.lessons.forEach((lesson, j) => ids.set(lesson.key, saved.sections[i]!.lessons[j]!.id));
  });
  if (sent.sections.every((section) => section.id === ids.get(section.key) && section.lessons.every((lesson) => lesson.id === ids.get(lesson.key)))) return current;
  return {
    ...current,
    sections: current.sections.map((section) => ({
      ...section, id: ids.get(section.key) ?? section.id,
      lessons: section.lessons.map((lesson) => ({ ...lesson, id: ids.get(lesson.key) ?? lesson.id })),
    })),
  };
}

/** Moves a section or lesson. `to` counts in the list it lands in; a move off either end does nothing. */
export function moveSection(draft: Draft, from: number, to: number): Draft {
  if (from === to || to < 0 || to >= draft.sections.length) return draft;
  const sections = [...draft.sections];
  sections.splice(to, 0, ...sections.splice(from, 1));
  return { ...draft, sections };
}

export function moveLesson(draft: Draft, key: string, section: number, to: number): Draft {
  const source = draft.sections.findIndex((item) => item.lessons.some((lesson) => lesson.key === key));
  const lesson = draft.sections[source]?.lessons.find((item) => item.key === key);
  if (!lesson || !draft.sections[section] || to < 0) return draft;
  const sections = draft.sections.map((item) => ({ ...item, lessons: item.lessons.filter((other) => other.key !== key) }));
  if (to > sections[section]!.lessons.length) return draft;
  sections[section]!.lessons.splice(to, 0, lesson);
  return { ...draft, sections };
}
