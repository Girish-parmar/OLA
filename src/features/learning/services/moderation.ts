import { callAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import { type PostKind, type StaffReviews, staffReviewsSchema } from "../schemas/learning";

/** Staff only. The database checks it. */
export async function listStaffReviews(hidden: boolean): Promise<StaffReviews> {
  const { data, error } = await browserDatabase().rpc("staff_reviews", { p_hidden: hidden });
  if (error) throw new Error(t("staff.failed"));
  return staffReviewsSchema.parse(data);
}
export const moderatePost = (input: { kind: PostKind; id: string; hide: boolean; reason: string }) => callAction("moderate-post", input);
