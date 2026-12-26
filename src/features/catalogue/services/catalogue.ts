import { z } from "zod";
import { publicDatabase } from "@/lib/supabase-public";
import { type CourseCard, courseCardSchema, type CourseDetail, courseDetailSchema, type Filters, PAGE_SIZE, slugSchema } from "../schemas/catalogue";

export { filtersSchema, filtersToHref, PAGE_SIZE } from "../schemas/catalogue";

const searchRows = z.array(courseCardSchema.extend({ total: z.number() }));

export async function searchCourses(
  filters: Partial<Filters>, options: { featured?: boolean; pageSize?: number } = {},
): Promise<{ courses: CourseCard[]; total: number }> {
  const { data, error } = await publicDatabase.rpc("catalogue_search", {
    p_query: filters.q, p_category: filters.category, p_level: filters.level, p_language: filters.language,
    p_price: filters.price, p_min_rating: filters.rating, p_sort: filters.sort, p_page: filters.page,
    p_featured: options.featured, p_page_size: options.pageSize ?? PAGE_SIZE,
  });
  if (error) throw new Error(`Catalogue search failed (${error.code})`);
  const rows = searchRows.parse(data);
  return { courses: rows, total: rows[0]?.total ?? 0 };
}

export async function getCourse(slug: string): Promise<CourseDetail | null> {
  if (!slugSchema.safeParse(slug).success) return null;
  const { data, error } = await publicDatabase.rpc("course_detail", { p_slug: slug });
  if (error) throw new Error(`Course read failed (${error.code})`);
  return data === null ? null : courseDetailSchema.parse(data);
}

export async function listCategories(): Promise<{ slug: string; name: string }[]> {
  const { data, error } = await publicDatabase.from("categories").select("slug, name").order("name").limit(100);
  if (error) throw new Error(`Category read failed (${error.code})`);
  return data;
}
