import { unstable_cache } from "next/cache";
import { cache } from "react";
import { z } from "zod";
import { publicDatabase } from "@/lib/supabase-public";
import {
  type CourseCard, courseCardSchema, type CourseDetail, courseDetailSchema, type Creator, creatorSchema, type Filters, PAGE_SIZE, slugSchema,
} from "../schemas/catalogue";

export { filtersSchema, filtersToHref, PAGE_SIZE } from "../schemas/catalogue";

export const CATALOGUE_TAG = "catalogue";

const searchRows = z.array(courseCardSchema.extend({ total: z.number() }));

/**
 * Keeps public data for 5 minutes, or until /api/revalidate clears it. If the database is down,
 * the last good answer is used. Saved answers outlive a deployment, so change the version
 * whenever the shape of the data changes.
 */
function cached<Args extends (string | number)[], Result>(name: string, read: (...args: Args) => Promise<Result>) {
  return cache(unstable_cache(read, [name, "v2"], { tags: [CATALOGUE_TAG], revalidate: 300 }));
}

type SearchOptions = { featured?: boolean; creator?: string; pageSize?: number };

/** Always fresh. Search terms are endless, so saving each answer would only fill the cache. */
export async function searchCourses(filters: Partial<Filters>, options: SearchOptions = {}): Promise<{ courses: CourseCard[]; total: number }> {
  const { data, error } = await publicDatabase.rpc("catalogue_search", {
    p_query: filters.q, p_category: filters.category, p_level: filters.level, p_language: filters.language,
    p_price: filters.price, p_min_rating: filters.rating, p_sort: filters.sort, p_page: filters.page,
    p_featured: options.featured, p_creator: options.creator, p_page_size: options.pageSize ?? PAGE_SIZE,
  });
  if (error) throw new Error(`Catalogue search failed (${error.code})`);
  const rows = searchRows.parse(data);
  return { courses: rows, total: rows[0]?.total ?? 0 };
}

export const getHomeCourses = cached("home-courses", async () => {
  const [featured, newest] = await Promise.all([
    searchCourses({}, { featured: true, pageSize: 3 }),
    searchCourses({}, { pageSize: 9 }),
  ]);
  return { featured: featured.courses, newest: newest.courses };
});

const readCourse = cached("course", async (slug: string): Promise<CourseDetail | null> => {
  const { data, error } = await publicDatabase.rpc("course_detail", { p_slug: slug });
  if (error) throw new Error(`Course read failed (${error.code})`);
  return data === null ? null : courseDetailSchema.parse(data);
});

export async function getCourse(slug: string): Promise<CourseDetail | null> {
  return slugSchema.safeParse(slug).success ? readCourse(slug) : null;
}

export const listCategories = cached("categories", async (): Promise<{ slug: string; name: string }[]> => {
  const { data, error } = await publicDatabase.from("categories").select("slug, name").order("name").limit(100);
  if (error) throw new Error(`Category read failed (${error.code})`);
  return data;
});

async function readCreators(options: { slug?: string; limit?: number; offset?: number }): Promise<Creator[]> {
  const { data, error } = await publicDatabase.rpc("creator_list", { p_slug: options.slug, p_limit: options.limit, p_offset: options.offset });
  if (error) throw new Error(`Creator read failed (${error.code})`);
  return z.array(creatorSchema).parse(data);
}

export const listTopCreators = cached("top-creators", () => readCreators({ limit: 6 }));

const readCreatorPage = cached("creator", async (slug: string, page: number) => {
  const [[creator], { courses }] = await Promise.all([readCreators({ slug }), searchCourses({ page }, { creator: slug })]);
  return creator ? { creator, courses } : null;
});

export async function getCreatorPage(slug: string, page: number) {
  return slugSchema.safeParse(slug).success ? readCreatorPage(slug, page) : null;
}

const BATCH = 1000;
/** The limit one sitemap file may hold is 50,000 addresses. */
const SITEMAP_LIMIT = 24_000;

async function readAll<Row>(readBatch: (offset: number) => Promise<Row[]>): Promise<Row[]> {
  const rows: Row[] = [];
  while (rows.length < SITEMAP_LIMIT) {
    const batch = await readBatch(rows.length);
    rows.push(...batch);
    if (batch.length < BATCH) break;
  }
  return rows;
}

export const getSitemapEntries = cached("sitemap", async () => {
  const [courses, creators] = await Promise.all([
    readAll(async (offset) => {
      const { data, error } = await publicDatabase.from("courses").select("slug, updated_at")
        .eq("status", "published").is("deleted_at", null).order("slug").range(offset, offset + BATCH - 1);
      if (error) throw new Error(`Sitemap read failed (${error.code})`);
      return data;
    }),
    readAll((offset) => readCreators({ limit: BATCH, offset })),
  ]);
  return { courses, creators: creators.map((creator) => creator.slug) };
});
