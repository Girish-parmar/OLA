import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";

const me = async () => (await browserDatabase().auth.getSession()).data.session?.user.id ?? "";

export async function readMyName(): Promise<string> {
  const { data, error } = await browserDatabase().from("profiles").select("full_name").eq("user_id", await me()).single();
  if (error) throw new Error(t("staff.failed"));
  return data.full_name ?? "";
}
/** The database lets people change only their own name. */
export async function saveMyName(name: string): Promise<void> {
  const { data, error } = await browserDatabase().from("profiles").update({ full_name: name }).eq("user_id", await me()).select("user_id");
  if (error || !data.length) throw new Error(t("profile.failed"));
}

/** Null until the creator has chosen one. */
export async function readMyAddress(): Promise<string | null> {
  const { data, error } = await browserDatabase().from("profiles").select("creator_slug").eq("user_id", await me()).single();
  if (error) throw new Error(t("staff.failed"));
  return data.creator_slug;
}
export async function saveMyAddress(address: string): Promise<void> {
  const { error } = await browserDatabase().rpc("set_creator_address", { p_slug: address });
  if (error) throw new Error(/^[A-Z_]+: (.+)$/.exec(error.message)?.[1] ?? t("staff.failed"));
}
