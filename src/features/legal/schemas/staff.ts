import { z } from "zod";
import type { DataRequest, PolicyKind, REPORT_CATEGORIES } from "./legal";

export type ReportStatus = "received" | "under_review" | "removed" | "rejected" | "appealed";
export type Report = {
  id: string; reference: string; category: (typeof REPORT_CATEGORIES)[number]; url: string; details: string; contact_name: string; contact_email: string;
  status: ReportStatus; clock_due_at: string; late: boolean; courseVersion: string | null;
};
export type StaffRequest = DataRequest & { user_id: string; details: string | null; name: string | null; late: boolean };
export type { Page } from "@/components/ui/staff-list";
export type Step = { at: string; by_name: string | null; status: string; reason: string };

export const REPORT_STEPS: Record<ReportStatus, ReportStatus[]> = {
  received: ["under_review", "removed", "rejected"], under_review: ["removed", "rejected"], appealed: ["removed", "rejected"], removed: ["appealed"], rejected: ["appealed"],
};
export const REQUEST_STEPS: Record<DataRequest["status"], ("in_progress" | "completed" | "rejected")[]> = {
  received: ["in_progress", "completed", "rejected"], in_progress: ["completed", "rejected"], completed: [], rejected: [],
};
export const validReason = (reason: string) => reason.trim().length >= 10 && reason.trim().length <= 500;

/** The course named in a web address on this site, or null. */
export function courseSlug(url: string, site: string): string | null {
  try {
    const address = new URL(url);
    if (address.origin !== new URL(site).origin) return null;
    return /^\/(?:courses|learn)\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/|$)/.exec(address.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

export type PolicyVersion = { id: string; kind: PolicyKind; version: number; body: string; is_material: boolean; effective_at: string | null; published_at: string | null };
export type PolicyState = "draft" | "current" | "scheduled" | "past";
/** `versions` are of one document, newest first. */
export function policyStates(versions: PolicyVersion[], now: string): Map<string, PolicyState> {
  const live = (version: PolicyVersion) => version.published_at !== null && Date.parse(version.effective_at!) <= Date.parse(now);
  const current = versions.find(live);
  return new Map(versions.map((version) => [version.id,
    version.published_at === null ? "draft" : version === current ? "current" : !live(version) && (!current || version.version > current.version) ? "scheduled" : "past"]));
}

const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
export const dayInIndia = (time: string | Date) => indiaDay.format(new Date(time));
export const policySchema = z.object({
  body: z.string().trim().min(20, "staff.policy.error.body").max(100_000, "staff.policy.error.body"),
  material: z.boolean(),
  startDate: z.string().refine((value) => value === "" || (z.iso.date().safeParse(value).success && value >= dayInIndia(new Date())), "staff.policy.error.date"),
});
export type PolicyForm = z.input<typeof policySchema>;

export const SEVERITIES = ["low", "medium", "high", "critical"] as const;
export const INCIDENT_STATES = ["open", "contained", "closed"] as const;
export const INCIDENT_CHECKS = ["contained", "logs_kept", "cert_in", "people_told"] as const;
const checklistSchema = z.object({ contained: z.boolean(), logs_kept: z.boolean(), cert_in: z.boolean(), people_told: z.boolean() });
const notesSchema = z.array(z.object({ at: z.string(), text: z.string() }));
export type Incident = {
  id: string; title: string; severity: (typeof SEVERITIES)[number]; status: (typeof INCIDENT_STATES)[number]; detected_at: string; report_due_at: string; details: string;
  checklist: z.output<typeof checklistSchema>; notes: z.output<typeof notesSchema>; late: boolean;
};
export const readIncidentJson = (checklist: unknown, timeline: unknown) => ({ checklist: checklistSchema.parse(checklist), notes: notesSchema.parse(timeline) });

/** The field holds India time without a zone. */
export const fromIndia = (local: string) => `${local.length === 16 ? `${local}:00` : local}+05:30`;
export const incidentSchema = z.object({
  title: z.string().trim().min(2, "staff.incident.error.title").max(120, "staff.incident.error.title"),
  severity: z.enum(SEVERITIES),
  status: z.enum(INCIDENT_STATES),
  detectedAt: z.string().refine((value) => value !== "" && Date.parse(fromIndia(value)) <= Date.now(), "staff.incident.error.detected"),
  details: z.string().trim().min(10, "staff.incident.error.details").max(5000, "staff.incident.error.details"),
  checklist: checklistSchema,
  note: z.string().trim().max(2000, "staff.incident.error.note").refine((value) => value === "" || value.length >= 5, "staff.incident.error.note"),
});
export type IncidentForm = z.input<typeof incidentSchema>;
export const localIndia = (time: string) => new Date(Date.parse(time) + 5.5 * 3_600_000).toISOString().slice(0, 16);
