import { z } from "zod";

export const verifiedSchema = z.object({ name: z.string(), course: z.string(), date: z.string(), grade: z.string().nullable(), status: z.enum(["valid", "revoked"]) });
export type Verified = z.output<typeof verifiedSchema>;

export const certificateSchema = z.object({
  id: z.uuid(), public_id: z.string(), name_snapshot: z.string(), course_snapshot: z.string(), issued_at: z.string(), revoked_at: z.string().nullable(), revoke_reason: z.string().nullable(),
});
export type Certificate = z.output<typeof certificateSchema>;

const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
export const day = (value: string) => date.format(new Date(value));
