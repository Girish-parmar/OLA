import { z } from "zod";
import { findRoute } from "@/lib/routes";

export const redirectSchema = z.object({ id: z.uuid(), from_path: z.string(), to_path: z.string(), code: z.number() });
export type Redirect = z.output<typeof redirectSchema>;
export const brokenLinkSchema = z.object({ id: z.uuid(), path: z.string(), count: z.number(), last_seen_at: z.string() });
export type BrokenLink = z.output<typeof brokenLinkSchema>;

const reason = z.string().trim().min(10, "access.error.reasonShort").max(500, "access.error.reasonLong");
const address = z.string().trim().max(300, "redirects.error.address").regex(/^\/(?!\/)[A-Za-z0-9._~%/-]*$/, "redirects.error.address");
export const newRedirectSchema = z.object({
  // A fixed page always wins over a redirect, so the redirect would do nothing.
  from: address.refine((path) => !findRoute(path)?.fixed, "redirects.error.inUse"),
  to: address,
  code: z.enum(["301", "302"]),
  reason,
}).refine(({ from, to }) => from !== to, { path: ["to"], message: "redirects.error.same" });
export type NewRedirect = z.output<typeof newRedirectSchema>;
export const removeSchema = z.object({ reason });
export type RemoveForm = z.output<typeof removeSchema>;
