import { z } from "zod";

export const LEVELS = ["beginner", "intermediate", "advanced", "all_levels"] as const;
export const LANGUAGES = ["en", "hi"] as const;
export const SORTS = ["newest", "price_low", "price_high", "rating"] as const;
export const RATINGS = [3, 4] as const;
export const PAGE_SIZE = 20;

const slug = z.string().max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** A wrong value is ignored, so an old or hand-edited link still works. */
export const filtersSchema = z.object({
  q: z.string().trim().min(1).max(100).optional().catch(undefined),
  category: slug.optional().catch(undefined),
  level: z.enum(LEVELS).optional().catch(undefined),
  language: z.enum(LANGUAGES).optional().catch(undefined),
  price: z.enum(["free", "paid"]).optional().catch(undefined),
  rating: z.coerce.number().pipe(z.union([z.literal(3), z.literal(4)])).optional().catch(undefined),
  sort: z.enum(SORTS).catch("newest"),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type Filters = z.output<typeof filtersSchema>;

export function filtersToHref(filters: Partial<Filters>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value === undefined || (name === "sort" && value === "newest") || (name === "page" && value === 1)) continue;
    query.set(name, String(value));
  }
  return query.size > 0 ? `/courses?${query}` : "/courses";
}

const base = {
  slug, title: z.string(), subtitle: z.string().nullable(), level: z.enum(LEVELS), language: z.string(),
  price_paise: z.number().int().nonnegative(), validity_days: z.number().int().nullable(),
  rating_avg: z.number().nullable(), category_slug: z.string().nullable(), category_name: z.string().nullable(),
  creator_name: z.string().nullable(),
};
export const courseCardSchema = z.object(base);
export type CourseCard = z.output<typeof courseCardSchema>;

export const courseDetailSchema = z.object({
  ...base,
  creator_slug: z.string().nullable(),
  description: z.string().nullable(),
  outcomes: z.array(z.string()),
  uses_ai: z.boolean(),
  sections: z.array(z.object({
    title: z.string(),
    lessons: z.array(z.object({ id: z.uuid(), title: z.string(), type: z.enum(["video", "pdf", "article", "slides"]), is_preview: z.boolean() })),
  })),
});
export type CourseDetail = z.output<typeof courseDetailSchema>;
export const slugSchema = slug;

export const creatorSchema = z.object({ slug, name: z.string(), course_count: z.number().int() });
export type Creator = z.output<typeof creatorSchema>;
