import { callAction, callPublicAction } from "@/lib/call-action";
import { browserDatabase } from "@/lib/supabase-browser";
import { type ConsentPurpose, type DataRequest, reportAnswerSchema, type ReportForm, type RequestForm } from "../schemas/legal";

export async function acceptPolicies(ids: string[]): Promise<void> {
  for (const policyId of ids) await callAction("accept-policy", { policyId });
}

/** Only your own, even for staff who may read everyone's. */
export async function loadPrivacy(): Promise<{ consents: ConsentPurpose[]; requests: DataRequest[] }> {
  const db = browserDatabase();
  const { data: session } = await db.auth.getSession();
  const me = session.session?.user.id ?? "";
  const [consents, requests] = await Promise.all([
    db.from("consents").select("purpose").eq("user_id", me).is("withdrawn_at", null),
    db.from("data_requests").select("id, kind, status, due_at").eq("user_id", me).order("created_at", { ascending: false }).limit(20),
  ]);
  const error = consents.error ?? requests.error;
  if (error) throw new Error(`Privacy choices could not be read (${error.code})`);
  return { consents: consents.data!.map((row) => row.purpose), requests: requests.data! };
}

export const setConsent = async (input: { purpose: ConsentPurpose; granted: boolean }) => { await callAction("set-consent", input); };
export const exportConsents = () => callAction("export-consents", {});
export const createDataRequest = async ({ kind, details }: RequestForm) => { await callAction("create-data-request", { kind, ...(details ? { details } : {}) }); };
export const reportContent = async (form: ReportForm) => reportAnswerSchema.parse(await callPublicAction("report-content", form));
