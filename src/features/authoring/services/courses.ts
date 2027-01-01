import { Upload } from "tus-js-client";
import { z } from "zod";
import { callAction, ActionError } from "@/lib/call-action";
import { env } from "@/lib/env";
import { browserDatabase } from "@/lib/supabase-browser";
import { type Course, type CourseState, type Draft, type FileKind, type FileResult, type Files, fileTargetSchema, savedSchema, toInput } from "../schemas/builder";
import type { Declarations } from "../schemas/content";

const failed = (code: string) => new Error(`Courses could not be read (${code})`);

export async function listMyCourses(): Promise<{ id: string; title: string; status: CourseState }[]> {
  const db = browserDatabase();
  const { data: session } = await db.auth.getSession();
  const { data, error } = await db.from("courses")
    .select("id, course_versions!course_versions_course_id_fkey(title, status, version_no)")
    .eq("creator_id", session.session?.user.id ?? "").is("deleted_at", null).order("created_at", { ascending: false }).limit(200);
  if (error) throw failed(error.code);
  return data.flatMap((course) => {
    const latest = [...course.course_versions].sort((a, b) => b.version_no - a.version_no)[0];
    return latest ? [{ id: course.id, title: latest.title, status: latest.status }] : [];
  });
}

export async function listCategories(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await browserDatabase().from("categories").select("id, name").is("deleted_at", null).order("name").limit(100);
  if (error) throw failed(error.code);
  return data;
}

/** The latest version of one of your own courses, or null. */
export async function loadCourse(courseId: string): Promise<Course | null> {
  const db = browserDatabase();
  const { data: session } = await db.auth.getSession();
  const course = await db.from("courses").select("id, category_id, published_version_id")
    .eq("id", courseId).eq("creator_id", session.session?.user.id ?? "").is("deleted_at", null).maybeSingle();
  if (course.error) throw failed(course.error.code);
  if (!course.data) return null;
  const version = await db.from("course_versions")
    .select("id, status, title, subtitle, description, level, language, outcomes, prerequisites, price_paise, validity_days")
    .eq("course_id", courseId).order("version_no", { ascending: false }).limit(1).single();
  if (version.error) throw failed(version.error.code);
  const v = version.data;
  const sections = await db.from("sections")
    .select("id, title, position, lessons(id, title, type, is_preview, required, position, lesson_contents(body))")
    .eq("version_id", v.id).order("position").limit(50);
  if (sections.error) throw failed(sections.error.code);
  const review = await db.from("course_reviews_admin").select("comments").eq("version_id", v.id).order("created_at", { ascending: false }).limit(1);
  if (review.error) throw failed(review.error.code);

  return {
    version: { courseId, versionId: v.id, status: v.status, published: course.data.published_version_id !== null },
    comments: (review.data[0]?.comments ?? []) as Course["comments"],
    draft: {
      title: v.title, subtitle: v.subtitle ?? "", description: v.description ?? "", categoryId: course.data.category_id ?? "",
      level: v.level, language: v.language, outcomes: v.outcomes.join("\n"), prerequisites: v.prerequisites.join("\n"),
      price: v.price_paise ? String(v.price_paise / 100) : "", validity: v.validity_days ? String(v.validity_days) : "",
      sections: sections.data.map((section) => ({
        key: section.id, id: section.id, title: section.title,
        lessons: [...section.lessons].sort((a, b) => a.position - b.position).map((lesson) => ({
          key: lesson.id, id: lesson.id, title: lesson.title, type: lesson.type, isPreview: lesson.is_preview, required: lesson.required,
          body: lesson.lesson_contents?.body ?? "",
        })),
      })),
    },
  };
}

/** Which files are already attached, and what the safety check said. */
export async function loadFiles(versionId: string): Promise<Files> {
  const db = browserDatabase();
  const version = await db.from("course_versions").select("thumbnail_key").eq("id", versionId).single();
  if (version.error) throw failed(version.error.code);
  const assets = await db.from("lesson_assets").select("lesson_id, scan_status, lessons!inner(sections!inner(version_id))").eq("lessons.sections.version_id", versionId);
  if (assets.error) throw failed(assets.error.code);
  return { thumbnail: version.data.thumbnail_key !== null, lessons: Object.fromEntries(assets.data.map((asset) => [asset.lesson_id, asset.scan_status])) };
}

export const saveDraft = async (draft: Draft, courseId: string | null) => savedSchema.parse(await callAction("save-course-draft", toInput(draft, courseId)));

export const submitCourse = async (versionId: string, declarations: Declarations) => { await callAction("submit-course", { versionId, ...declarations }); };

/** Kept so that "Try again" carries on with the same upload. */
const unfinished = new Map<string, ReturnType<typeof fileTargetSchema.parse>>();

export async function uploadFile(kind: FileKind, targetId: string, file: File, onProgress: (percent: number) => void): Promise<FileResult> {
  return (await sendFile({ kind, ...(kind === "thumbnail" ? { versionId: targetId } : { lessonId: targetId }) }, file, onProgress)).status;
}

/** Sends a file straight to private storage, in parts, then has the server check it. */
export async function sendFile(purpose: Record<string, string>, file: File, onProgress: (percent: number) => void): Promise<{ assetId: string; status: FileResult }> {
  const id = `${Object.values(purpose).join("-")}-${file.name}-${file.size}-${file.lastModified}`;
  const target = unfinished.get(id) ?? fileTargetSchema.parse(await callAction("create-upload", { ...purpose, name: file.name, size: file.size }));
  unfinished.set(id, target);
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: `${env.supabaseUrl}/storage/v1/upload/resumable/sign`,
      headers: { "x-signature": target.token, apikey: env.supabaseKey },
      metadata: { bucketName: target.bucket, objectName: target.objectName, contentType: file.type },
      chunkSize: 6 * 1024 * 1024, // the size storage expects
      uploadDataDuringCreation: true,
      retryDelays: [0, 3_000, 10_000],
      removeFingerprintOnSuccess: true,
      fingerprint: async () => `ola-${target.assetId}`,
      onProgress: (sent, total) => onProgress(Math.round((sent / total) * 100)),
      onError: reject,
      onSuccess: () => resolve(),
    });
    void upload.findPreviousUploads().then((earlier) => {
      if (earlier[0]) upload.resumeFromPreviousUpload(earlier[0]);
      upload.start();
    }, reject);
  });
  try {
    const result = await callAction("complete-upload", { assetId: target.assetId }) as { status: FileResult };
    unfinished.delete(id);
    return { assetId: target.assetId, status: result.status };
  } catch (error) {
    if (error instanceof ActionError && error.code !== "NETWORK") unfinished.delete(id);
    throw error;
  }
}

const linkSchema = z.object({ url: z.url() });
/** A link to one private file that works for 5 minutes. */
export const fileLink = async (file: { assetId: string } | { versionId: string }) => linkSchema.parse(await callAction("get-file", file)).url;
