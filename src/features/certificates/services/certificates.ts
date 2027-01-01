import { ActionError, callAction, callPublicAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import { type Certificate, certificateSchema, type Verified, verifiedSchema } from "../schemas/certificate";

const COLUMNS = "id, public_id, name_snapshot, course_snapshot, issued_at, revoked_at, revoke_reason";

/** Only the person's own: the database sees to it. */
export async function listCertificates(): Promise<{ rows: Certificate[]; total: number }> {
  const { data, error, count } = await browserDatabase().from("certificates").select(COLUMNS, { count: "exact" }).order("issued_at", { ascending: false }).limit(100);
  if (error) throw new Error(t("staff.failed"));
  return { rows: certificateSchema.array().parse(data), total: count ?? 0 };
}
export async function getCertificate(publicId: string): Promise<Certificate | null> {
  const { data, error } = await browserDatabase().from("certificates").select(COLUMNS).eq("public_id", publicId).maybeSingle();
  if (error) throw new Error(t("staff.failed"));
  return certificateSchema.nullable().parse(data);
}

/** Null when no certificate has this code. */
export async function verify(publicId: string): Promise<Verified | null> {
  try {
    return verifiedSchema.parse(await callPublicAction("verify-certificate", { publicId }));
  } catch (error) {
    if (error instanceof ActionError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}
export const revoke = (input: { publicId: string; reason: string }) => callAction("revoke-certificate", input);
