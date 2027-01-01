import { z } from "zod";
import { FLAGS, type FlagKey } from "@/lib/routes";

export const siteRulesSchema = z.object({
  flags: z.record(z.string(), z.boolean()),
  redirects: z.record(z.string(), z.object({ to: z.string(), code: z.union([z.literal(301), z.literal(302)]) })),
});
export type SiteRules = z.output<typeof siteRulesSchema>;

export const flagSchema = z.object({ key: z.enum(FLAGS), enabled: z.boolean(), updated_at: z.string() });
export type Flag = z.output<typeof flagSchema>;

export const switchSchema = z.object({
  reason: z.string().trim().min(10, "access.error.reasonShort").max(500, "access.error.reasonLong"),
  code: z.string().trim().regex(/^\d{6}$/, "identity.error.code"),
});
export type SwitchForm = z.output<typeof switchSchema>;
export type SwitchChange = SwitchForm & { key: FlagKey; enabled: boolean };
