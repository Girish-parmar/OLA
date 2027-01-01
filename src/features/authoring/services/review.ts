import { callAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import { type Decision, type Queue, type QueueStatus, readComments, type ReviewCourse, type ReviewForm, toComments } from "../schemas/review";

const LIMIT = 100;
const failed = (code: string) => new Error(`Courses could not be read (${code})`);

async function myId(): Promise<string | undefined> {
  const { data } = await browserDatabase().auth.getSession();
  return data.session?.user.id;
}

/** Oldest first. The database returns only what this person may see. */
export async function listQueue(status: QueueStatus): Promise<Queue> {
  const me = await myId();
  const { data, error, count } = await browserDatabase().from("course_versions")
    .select("id, title, version_no, copyright_declared_at, courses!course_versions_course_id_fkey!inner(creator_id, profiles(full_name))", { count: "exact" })
    .eq("status", status).is("courses.deleted_at", null).order("copyright_declared_at").order("id").limit(LIMIT);
  if (error) throw failed(error.code);
  return {
    total: count ?? data.length,
    items: data.map((row) => ({
      id: row.id, title: row.title, versionNo: row.version_no, sentAt: row.copyright_declared_at,
      creator: row.courses.profiles?.full_name ?? null, own: row.courses.creator_id === me,
    })),
  };
}

export async function loadReview(versionId: string): Promise<ReviewCourse | null> {
  const db = browserDatabase();
  const [me, version, sections, files, reviews, checks] = await Promise.all([
    myId(),
    db.from("course_versions")
      .select("id, status, version_no, title, subtitle, description, level, language, outcomes, prerequisites, price_paise, validity_days, thumbnail_key, copyright_declared_at, uses_ai, price_data_until, courses!course_versions_course_id_fkey!inner(creator_id, regulated_topic, categories(name), profiles(full_name))")
      .eq("id", versionId).is("courses.deleted_at", null).maybeSingle(),
    db.from("sections").select("id, title, lessons(id, title, type, is_preview, required, position, lesson_contents(body))").eq("version_id", versionId).order("position").limit(50),
    db.from("lesson_assets").select("id, lesson_id, scan_status, lessons!inner(sections!inner(version_id))").eq("lessons.sections.version_id", versionId),
    db.from("course_reviews_admin").select("id, decision, comments, created_at").eq("version_id", versionId).order("created_at", { ascending: false }).limit(LIMIT),
    db.from("content_checks").select("rule, result, profiles(full_name)").eq("version_id", versionId).order("rule"),
  ]);
  const error = version.error ?? sections.error ?? files.error ?? reviews.error ?? checks.error;
  if (error) throw failed(error.code);
  const v = version.data;
  if (!v) return null;
  const assets = new Map(files.data!.map((file) => [file.lesson_id, file]));
  return {
    id: v.id, title: v.title, versionNo: v.version_no, status: v.status, sentAt: v.copyright_declared_at,
    creator: v.courses.profiles?.full_name ?? null, own: v.courses.creator_id === me,
    subtitle: v.subtitle, description: v.description, category: v.courses.categories?.name ?? null, level: v.level, language: v.language,
    outcomes: v.outcomes, prerequisites: v.prerequisites, pricePaise: v.price_paise, validityDays: v.validity_days, thumbnail: v.thumbnail_key !== null,
    topic: v.courses.regulated_topic ?? "none", usesAi: v.uses_ai, priceDataUntil: v.price_data_until,
    checks: checks.data!.map(({ rule, result, profiles }) => ({ rule, result, reviewer: profiles?.full_name ?? null })),
    sections: sections.data!.map((section) => ({
      id: section.id, title: section.title,
      lessons: [...section.lessons].sort((a, b) => a.position - b.position).map((lesson) => ({
        id: lesson.id, title: lesson.title, type: lesson.type, isPreview: lesson.is_preview, required: lesson.required,
        body: lesson.lesson_contents?.body ?? null, assetId: assets.get(lesson.id)?.id ?? null, scan: assets.get(lesson.id)?.scan_status ?? null,
      })),
    })),
    history: reviews.data!.map((review) => ({ id: review.id, decision: review.decision, at: review.created_at, comments: readComments(review.comments) })),
  };
}

/** Refuses when the copy on screen is no longer the one waiting, so nobody approves what they have not seen. */
export async function decideCourse(seen: ReviewCourse, decision: Decision, form: ReviewForm): Promise<void> {
  const now = await browserDatabase().from("course_versions").select("status, copyright_declared_at").eq("id", seen.id).maybeSingle();
  if (now.error) throw new Error(t("ui.actionFailed"));
  if (now.data?.status !== "submitted" || now.data.copyright_declared_at !== seen.sentAt) throw new Error(t("review.changed"));
  await callAction("decide-course", { versionId: seen.id, decision, checklist: form.checklist, comments: toComments(form),
    checks: Object.fromEntries(seen.checks.map(({ rule }) => [rule, form.checks[rule] ?? false])),
  });
}

export const publishCourse = async (versionId: string) => { await callAction("publish-course", { versionId }); };
export const unpublishCourse = async ({ versionId, reason }: { versionId: string; reason: string }) => { await callAction("unpublish-course", { versionId, reason }); };

/** The public version of each course, by the name in its web address. */
export async function publicVersions(slugs: string[]): Promise<Map<string, string>> {
  if (!slugs.length) return new Map();
  const { data, error } = await browserDatabase().from("courses").select("slug, published_version_id").in("slug", slugs).is("deleted_at", null);
  if (error) throw failed(error.code);
  return new Map(data.flatMap((course) => (course.published_version_id ? [[course.slug, course.published_version_id] as const] : [])));
}
