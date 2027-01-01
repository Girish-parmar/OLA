import { publicVersions } from "@/features/authoring/services/review";
import { callAction } from "@/lib/call-action";
import { env } from "@/lib/env";
import { browserDatabase } from "@/lib/supabase-browser";
import { courseSlug, fromIndia, type Incident, type IncidentForm, type Page, type PolicyForm, type PolicyVersion, readIncidentJson, type Report, type StaffRequest, type Step } from "../schemas/staff";
import type { PolicyKind } from "../schemas/legal";

const LIMIT = 100;
const failed = (code: string) => new Error(`Legal list could not be read (${code})`);
const past = (time: string) => Date.parse(time) < Date.now();

/** Open ones with the least time left first; the others newest first. */
export async function listReports(open: boolean): Promise<Page<Report>> {
  const { data, error, count } = await browserDatabase().from("takedown_reports")
    .select("id, reference, category, url, details, contact_name, contact_email, status, clock_due_at", { count: "exact" })
    .in("status", open ? ["received", "under_review", "appealed"] : ["removed", "rejected"])
    .order(open ? "clock_due_at" : "updated_at", { ascending: open }).limit(LIMIT);
  if (error) throw failed(error.code);
  const slugs = new Map(data.map((row) => [row.id, courseSlug(row.url, env.siteUrl)]));
  const versions = await publicVersions([...new Set([...slugs.values()].filter((slug) => slug !== null))]);
  return { total: count ?? data.length, rows: data.map((row) => ({ ...row, late: open && past(row.clock_due_at), courseVersion: versions.get(slugs.get(row.id) ?? "") ?? null })) };
}

export async function listRequests(open: boolean): Promise<Page<StaffRequest>> {
  const { data, error, count } = await browserDatabase().from("data_requests")
    .select("id, user_id, kind, details, status, due_at, profiles(full_name)", { count: "exact" })
    .in("status", open ? ["received", "in_progress"] : ["completed", "rejected"])
    .order(open ? "due_at" : "updated_at", { ascending: open }).limit(LIMIT);
  if (error) throw failed(error.code);
  return { total: count ?? data.length, rows: data.map(({ profiles, ...row }) => ({ ...row, name: profiles?.full_name ?? null, late: open && past(row.due_at) })) };
}

export async function listSteps(entity: "takedown_reports" | "data_requests", id: string): Promise<Step[]> {
  const { data, error } = await browserDatabase().rpc("legal_history", { p_entity: entity, p_id: id });
  if (error) throw failed(error.code);
  return data;
}

export async function listVersions(kind: PolicyKind): Promise<{ now: string; versions: PolicyVersion[] }> {
  const { data, error } = await browserDatabase().from("policies").select("id, kind, version, body, is_material, effective_at, published_at").eq("kind", kind).order("version", { ascending: false }).limit(LIMIT);
  if (error) throw failed(error.code);
  return { now: new Date().toISOString(), versions: data };
}

export async function listIncidents(open: boolean): Promise<Page<Incident>> {
  const { data, error, count } = await browserDatabase().from("incidents")
    .select("id, title, severity, status, detected_at, report_due_at, details, checklist, timeline", { count: "exact" })
    .in("status", open ? ["open", "contained"] : ["closed"]).order("detected_at", { ascending: false }).limit(LIMIT);
  if (error) throw failed(error.code);
  return {
    total: count ?? data.length,
    rows: data.map(({ checklist, timeline, ...row }) => {
      const read = readIncidentJson(checklist, timeline);
      return { ...row, ...read, late: open && !read.checklist.cert_in && past(row.report_due_at) };
    }),
  };
}

export const decideReport = (input: { reportId: string; decision: string; reason: string }) => callAction("decide-report", input);
export const decideRequest = (input: { requestId: string; decision: string; reason: string }) => callAction("decide-data-request", input);
export const exportFor = (userId: string) => callAction("export-consents", { userId });
export const savePolicy = ({ policyId, kind, form }: { policyId?: string; kind: PolicyKind; form: PolicyForm }) =>
  callAction("save-policy", { ...(policyId ? { policyId } : {}), kind, body: form.body, material: form.material, startDate: form.startDate || null });
export const publishPolicy = (policyId: string) => callAction("publish-policy", { policyId });
export const saveIncident = ({ incident, form }: { incident?: Incident; form: IncidentForm }) =>
  callAction("save-incident", {
    ...(incident ? { incidentId: incident.id } : {}), title: form.title, severity: form.severity, status: form.status,
    detectedAt: incident ? incident.detected_at : fromIndia(form.detectedAt), details: form.details, checklist: form.checklist, ...(form.note ? { note: form.note } : {}),
  });
