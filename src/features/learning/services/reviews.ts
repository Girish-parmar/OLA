import { unstable_cache } from "next/cache";
import { publicDatabase } from "@/lib/supabase-public";
import { type Reviews, reviewsSchema } from "../schemas/learning";

/** Server only. Kept for 5 minutes, like the course page it is on. */
export const getReviews = unstable_cache(async (slug: string): Promise<Reviews> => {
  const { data, error } = await publicDatabase.rpc("course_reviews", { p_slug: slug });
  if (error) throw new Error(`Reviews read failed (${error.code})`);
  return reviewsSchema.nullable().parse(data) ?? { total: 0, rows: [] };
}, ["course-reviews", "v1"], { tags: ["catalogue"], revalidate: 300 });
