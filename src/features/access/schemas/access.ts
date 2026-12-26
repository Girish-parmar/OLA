import { z } from "zod";

export const personSchema = z.object({
  user_id: z.uuid(),
  full_name: z.string().nullable(),
  masked_email: z.string().nullable(),
  state: z.enum(["pending", "active", "suspended", "banned", "deletion_requested", "deleted"]),
  is_self: z.boolean(),
  roles: z.array(z.object({ id: z.uuid(), name: z.string(), expires_at: z.string().nullable(), reason: z.string() })),
  total: z.number(),
});
export type Person = z.output<typeof personSchema>;

export type Role = { id: string; name: string; rights: string[] };

/** Today's date in India, as YYYY-MM-DD. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

/** A role ends when the chosen day ends in India. */
export const endOfDayInIndia = (date: string) => new Date(`${date}T23:59:59+05:30`).toISOString();

export const reasonSchema = z.string().trim().min(10, "access.error.reasonShort").max(500, "access.error.reasonLong");

export const assignSchema = z.object({
  roleId: z.uuid("access.error.role"),
  endDate: z.union([z.literal(""), z.iso.date("access.error.date")])
    .refine((date) => date === "" || date >= todayInIndia(), "access.error.date"),
  reason: reasonSchema,
});
export type AssignForm = z.output<typeof assignSchema>;

export const revokeSchema = z.object({ reason: reasonSchema });
export type RevokeForm = z.output<typeof revokeSchema>;
