import { z } from "zod";

export const myCourseSchema = z.object({
  id: z.uuid(), slug: z.string(), title: z.string(), access: z.enum(["open", "ended", "closed"]), endsAt: z.string().nullable(), started: z.boolean(), percent: z.number(),
  lesson: z.object({ id: z.uuid(), title: z.string() }).nullable(), certificate: z.string().nullable(),
});
export type MyCourse = z.output<typeof myCourseSchema>;

/** The course is empty when it is no longer public. */
export const wishSchema = z.object({
  id: z.uuid(), course_id: z.uuid(),
  courses: z.object({ slug: z.string(), version: z.object({ title: z.string(), price_paise: z.number() }).nullable() }).nullable(),
}).transform(({ id, course_id, courses }) => ({ id, courseId: course_id, course: courses?.version ? { slug: courses.slug, title: courses.version.title, pricePaise: courses.version.price_paise } : null }));
export type Wish = z.output<typeof wishSchema>;

/** The course to go on with: the last used one that is not finished. */
export function splitCourses(courses: readonly MyCourse[]): { first: MyCourse | undefined; others: MyCourse[] } {
  const open = courses.filter(({ access, lesson }) => access === "open" && lesson);
  const first = open.find(({ percent }) => percent < 100) ?? open[0];
  return { first, others: open.filter((course) => course !== first).slice(0, 3) };
}
