import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const ipLimit = { max: 600, windowSeconds: HOUR };
const staff = (permission: string) => ({ kind: "user" as const, permission, userLimit: { max: 120, windowSeconds: HOUR } });
const text = (min: number, max: number, message = `Write ${min} to ${max.toLocaleString("en-IN")} characters.`) => z.string().trim().min(min, message).max(max, message);
const reason = text(10, 500, "Give a reason of 10 to 500 characters.");

const policyInput = z.strictObject({
  policyId: z.uuid().optional(),
  kind: z.enum(["terms", "privacy", "cookies", "refund", "creator_agreement", "copyright", "community"]),
  body: text(20, 100_000),
  material: z.boolean(),
  startDate: z.iso.date("Give a real date.").nullable(),
});
export function savePolicy(admin: SupabaseClient): ActionConfig<typeof policyInput> {
  return {
    action: "save-policy", input: policyInput, ipLimit, maxBodyBytes: 512 * 1024, access: staff("policy.edit"),
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "save_policy", {
        p_user: userId, p_policy: input.policyId ?? null, p_kind: input.kind, p_body: input.body, p_material: input.material,
        p_start: input.startDate, p_ip: ip, p_request_id: requestId,
      }),
  };
}

const publishInput = z.strictObject({ policyId: z.uuid() });
export function publishPolicy(admin: SupabaseClient): ActionConfig<typeof publishInput> {
  return {
    action: "publish-policy", input: publishInput, ipLimit, access: staff("policy.publish"),
    service: ({ input, userId, ip, requestId }) => callDatabase(admin, "publish_policy", { p_user: userId, p_policy: input.policyId, p_ip: ip, p_request_id: requestId }),
  };
}

const reportInput = z.strictObject({ reportId: z.uuid(), decision: z.enum(["under_review", "removed", "rejected", "appealed"]), reason });
export function decideReport(admin: SupabaseClient): ActionConfig<typeof reportInput> {
  return {
    action: "decide-report", input: reportInput, ipLimit, access: staff("moderation.edit"),
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "decide_report", { p_user: userId, p_report: input.reportId, p_decision: input.decision, p_reason: input.reason, p_ip: ip, p_request_id: requestId }),
  };
}

const requestInput = z.strictObject({ requestId: z.uuid(), decision: z.enum(["in_progress", "completed", "rejected"]), reason });
export function decideDataRequest(admin: SupabaseClient): ActionConfig<typeof requestInput> {
  return {
    action: "decide-data-request", input: requestInput, ipLimit, access: staff("consent.edit"),
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "decide_data_request", { p_user: userId, p_request: input.requestId, p_decision: input.decision, p_reason: input.reason, p_ip: ip, p_request_id: requestId }),
  };
}

const incidentInput = z.strictObject({
  incidentId: z.uuid().optional(),
  title: text(2, 120),
  severity: z.enum(["low", "medium", "high", "critical"]),
  status: z.enum(["open", "contained", "closed"]),
  detectedAt: z.iso.datetime({ offset: true, error: "Give the date and time." }),
  details: text(10, 5000),
  checklist: z.strictObject({ contained: z.boolean(), logs_kept: z.boolean(), cert_in: z.boolean(), people_told: z.boolean() }),
  note: text(5, 2000).optional(),
});
export function saveIncident(admin: SupabaseClient): ActionConfig<typeof incidentInput> {
  return {
    action: "save-incident", input: incidentInput, ipLimit, access: staff("incident.edit"),
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "save_incident", {
        p_user: userId, p_incident: input.incidentId ?? null, p_title: input.title, p_severity: input.severity, p_status: input.status,
        p_detected_at: input.detectedAt, p_details: input.details, p_checklist: input.checklist, p_note: input.note ?? null, p_ip: ip, p_request_id: requestId,
      }),
  };
}
