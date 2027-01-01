import { callAction } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { browserDatabase } from "@/lib/supabase-browser";
import { type BrokenLink, brokenLinkSchema, type NewRedirect, type Redirect, redirectSchema } from "../schemas/redirects";

export async function listRedirects(): Promise<{ rows: Redirect[]; total: number }> {
  const { data, error, count } = await browserDatabase().from("redirects").select("id, from_path, to_path, code", { count: "exact" }).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(t("staff.failed"));
  return { rows: redirectSchema.array().parse(data), total: count ?? 0 };
}

export async function listBrokenLinks(): Promise<{ rows: BrokenLink[]; total: number }> {
  const { data, error, count } = await browserDatabase().from("broken_links").select("id, path, count, last_seen_at", { count: "exact" })
    .order("count", { ascending: false }).order("last_seen_at", { ascending: false }).limit(50);
  if (error) throw new Error(t("staff.failed"));
  return { rows: brokenLinkSchema.array().parse(data), total: count ?? 0 };
}

export const addRedirect = ({ code, ...form }: NewRedirect) => callAction("save-redirect", { ...form, code: Number(code) });
export const removeRedirect = (id: string, reason: string) => callAction("delete-redirect", { id, reason });

/** Nobody is told when this fails: the visitor already sees that the page is missing. */
export async function noteBrokenLink(path: string): Promise<void> {
  await browserDatabase().rpc("note_broken_link", { p_path: path });
}
