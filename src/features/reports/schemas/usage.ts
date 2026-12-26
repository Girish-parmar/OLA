import { z } from "zod";

export const videoUsageSchema = z.object({
  videos: z.number(), seconds: z.number(), storedBytes: z.number(), deliveredBytes: z.number().nullable(),
  delivery: z.enum(["ok", "not_set_up", "failed"]), estimateCents: z.number(), warningCents: z.number(), over: z.boolean(),
});
export type VideoUsage = z.output<typeof videoUsageSchema>;
