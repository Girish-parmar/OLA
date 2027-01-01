import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import { type MyCourse, myCourseSchema, type Wish, wishSchema } from "../schemas/my-learning";

/** Only the caller's own. The database takes no person as input. */
export async function listMyCourses(): Promise<MyCourse[]> {
  const { data, error } = await browserDatabase().rpc("my_learning");
  if (error) throw new Error(t("staff.failed"));
  return myCourseSchema.array().parse(data);
}

const COURSE = "id, course_id, courses(slug, version:course_versions!courses_published_version_fk(title, price_paise))";
export async function listWishes(): Promise<{ rows: Wish[]; total: number }> {
  const { data, error } = await browserDatabase().from("wishlists").select(COURSE).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(t("staff.failed"));
  return { rows: wishSchema.array().parse(data), total: data.length };
}
/** Null for a visitor. */
export async function readWish(slug: string): Promise<{ courseId: string; on: boolean } | null> {
  const database = browserDatabase();
  if (!(await database.auth.getSession()).data.session) return null;
  // People can read only their own saved courses, so the list holds one row at most.
  const { data, error } = await database.from("courses").select("id, wishlists(id)").eq("slug", slug).single();
  if (error) throw new Error(t("staff.failed"));
  return { courseId: data.id, on: data.wishlists.length > 0 };
}
export async function setWish({ courseId, on }: { courseId: string; on: boolean }): Promise<void> {
  const { error } = await browserDatabase().rpc("set_wish", { p_course: courseId, p_on: on });
  if (error) throw new Error(/^[A-Z_]+: (.+)$/.exec(error.message)?.[1] ?? t("staff.failed"));
}
