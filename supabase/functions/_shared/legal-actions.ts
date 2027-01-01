import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import { AppError } from "./errors.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const ipLimit = { max: 300, windowSeconds: HOUR };
const signedIn = (max: number) => ({ kind: "user" as const, permission: null, userLimit: { max, windowSeconds: HOUR } });

const acceptInput = z.strictObject({ policyId: z.uuid() });
export function acceptPolicy(admin: SupabaseClient): ActionConfig<typeof acceptInput> {
  return {
    action: "accept-policy", input: acceptInput, ipLimit, access: signedIn(60),
    service: ({ input, userId, ip }) => callDatabase(admin, "accept_policy", { p_user: userId, p_policy: input.policyId, p_ip: ip }),
  };
}

const consentInput = z.strictObject({ purpose: z.enum(["marketing_email"]), granted: z.boolean() });
export function setConsent(admin: SupabaseClient): ActionConfig<typeof consentInput> {
  return {
    action: "set-consent", input: consentInput, ipLimit, access: signedIn(60),
    service: ({ input, userId, ip }) => callDatabase(admin, "set_consent", { p_user: userId, p_purpose: input.purpose, p_granted: input.granted, p_ip: ip }),
  };
}

const details = z.string().trim().min(10, "Write 10 to 2,000 characters.").max(2000, "Write 10 to 2,000 characters.");
const requestInput = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.enum(["access", "erase"]), details: details.optional() }),
  z.strictObject({ kind: z.enum(["correct", "nominate"]), details }),
]);
export function createDataRequest(admin: SupabaseClient): ActionConfig<typeof requestInput> {
  return {
    action: "create-data-request", input: requestInput, ipLimit, access: signedIn(10),
    async service({ input, userId, sessionId, ip, requestId }) {
      // Someone else at an unlocked phone must not be able to delete the account.
      if (input.kind === "erase" && !(await callDatabase(admin, "signed_in_lately", { p_user: userId, p_session: sessionId }))) {
        throw new AppError("UNAUTHENTICATED", "For your safety, sign in again first.");
      }
      return callDatabase(admin, "create_data_request", { p_user: userId, p_kind: input.kind, p_details: input.details ?? null, p_ip: ip, p_request_id: requestId });
    },
  };
}

const exportInput = z.strictObject({ userId: z.uuid().optional() });
export function exportConsents(admin: SupabaseClient): ActionConfig<typeof exportInput> {
  return {
    action: "export-consents", input: exportInput, ipLimit, access: signedIn(30),
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "export_consents", { p_actor: userId, p_user: input.userId ?? userId, p_ip: ip, p_request_id: requestId }),
  };
}

const reportInput = z.strictObject({
  category: z.enum(["court_order", "intimate_imagery", "copyright", "impersonation", "unlawful_content"]),
  url: z.url({ protocol: /^https?$/, error: "Give a full web address." }).max(2000),
  details: z.string().trim().min(20, "Write 20 to 5,000 characters.").max(5000, "Write 20 to 5,000 characters."),
  name: z.string().trim().min(2, "Use 2 to 120 characters.").max(120, "Use 2 to 120 characters."),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Give a valid email address.")),
});
/** Open to everyone: the person harmed may have no account. */
export function reportContent(admin: SupabaseClient): ActionConfig<typeof reportInput> {
  return {
    action: "report-content", input: reportInput, ipLimit: { max: 5, windowSeconds: HOUR }, access: { kind: "public" },
    service: ({ input, ip }) =>
      callDatabase(admin, "report_content", { p_category: input.category, p_url: input.url, p_details: input.details, p_name: input.name, p_email: input.email, p_ip: ip }),
  };
}
