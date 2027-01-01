import { z } from "zod";

const percent = z.number().int().min(0).max(100);
const title = z.object({ id: z.uuid(), title: z.string() });
export const creatorHomeSchema = z.object({
  learners: z.number(), completion: percent.nullable(), rating: z.number().nullable(), reviews: z.number(),
  sentBack: title.array(),
  courses: title.extend({ public: z.boolean(), learners: z.number(), completion: percent.nullable(), rating: z.number().nullable() }).array(),
});
export type CreatorHome = z.output<typeof creatorHomeSchema>;

export const STUDENTS_PAGE = 50;
export const studentsSchema = z.object({
  total: z.number(),
  rows: z.object({ id: z.uuid(), name: z.string(), course: z.string(), joinedAt: z.string(), ended: z.boolean(), percent, lastAt: z.string().nullable() }).array(),
});
