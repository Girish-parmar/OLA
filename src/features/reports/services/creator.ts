import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import { creatorHomeSchema, studentsSchema } from "../schemas/creator";

/** Only the caller's own courses. The database takes no creator as input. */
export async function getCreatorHome() {
  const { data, error } = await browserDatabase().rpc("creator_home");
  if (error) throw new Error(t("staff.failed"));
  return creatorHomeSchema.parse(data);
}
export async function listStudents(courseId: string, page: number) {
  const { data, error } = await browserDatabase().rpc("creator_students", { p_course: courseId || undefined, p_page: page });
  if (error) throw new Error(t("staff.failed"));
  return studentsSchema.parse(data);
}
