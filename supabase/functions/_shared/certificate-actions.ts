import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const code = z.string().max(40).regex(/^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/, "A code has 20 letters and digits.");
const reason = z.string().trim().min(10, "Give a reason of 10 to 500 characters.").max(500, "Give a reason of 10 to 500 characters.");

const verifyInput = z.strictObject({ publicId: code });
/** For everyone. The answer holds only what a certificate shows, and the limit stops people trying codes. */
export function verifyCertificate(admin: SupabaseClient): ActionConfig<typeof verifyInput> {
  return {
    action: "verify-certificate", input: verifyInput, ipLimit: { max: 60, windowSeconds: HOUR }, access: { kind: "public" },
    service: ({ input }) => callDatabase(admin, "verify_certificate", { p_public_id: input.publicId }),
  };
}

const staff = (permission: string) => ({ ipLimit: { max: 600, windowSeconds: HOUR }, access: { kind: "user" as const, permission, userLimit: { max: 120, windowSeconds: HOUR } } });
const revokeInput = z.strictObject({ publicId: code, reason });
export function revokeCertificate(admin: SupabaseClient): ActionConfig<typeof revokeInput> {
  return {
    ...staff("certificate.edit"), action: "revoke-certificate", input: revokeInput,
    service: ({ input, userId, ip, requestId }) => callDatabase(admin, "revoke_certificate", { p_user: userId, p_public_id: input.publicId, p_reason: input.reason, p_ip: ip, p_request_id: requestId }),
  };
}

const postInput = z.strictObject({ kind: z.enum(["review", "question", "answer"]), id: z.uuid(), hide: z.boolean(), reason });
/** CR-13. Hides or shows; the words never change. */
export function moderatePost(admin: SupabaseClient): ActionConfig<typeof postInput> {
  return {
    ...staff("moderation.edit"), action: "moderate-post", input: postInput,
    service: ({ input, userId, ip, requestId }) => callDatabase(admin, "moderate_post", { p_user: userId, p_kind: input.kind, p_id: input.id, p_hide: input.hide, p_reason: input.reason, p_ip: ip, p_request_id: requestId }),
  };
}
