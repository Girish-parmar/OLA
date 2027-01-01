import { readTwoStep, verifyCode } from "@/features/identity/services/identity";
import { callAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { FLAGS } from "@/lib/routes";
import { browserDatabase } from "@/lib/supabase-browser";
import { type Flag, flagSchema, type SwitchChange } from "../schemas/traffic";

export async function listFlags(): Promise<Flag[]> {
  const { data, error } = await browserDatabase().from("feature_flags").select("key, enabled, updated_at").in("key", [...FLAGS]).order("key");
  if (error) throw new Error(t("staff.failed"));
  return flagSchema.array().parse(data);
}

/** The code is checked first. The database then asks that it was entered in this session a moment ago. */
export async function setFlag({ key, enabled, reason, code }: SwitchChange): Promise<void> {
  const { factorId } = await readTwoStep();
  if (!factorId) throw new Error(t("switches.noApp"));
  await verifyCode(factorId, code);
  await callAction("set-flag", { key, value: enabled, reason });
}
