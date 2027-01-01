import { browserDatabase } from "@/lib/supabase-browser";
import { CATEGORIES, type Preference } from "../schemas/preferences";

// The frozen design lets people write this table directly. The database allows only their own rows.
export async function loadPreferences(): Promise<Preference[]> {
  const { data, error } = await browserDatabase().from("notification_preferences").select("category, channel, enabled").in("category", [...CATEGORIES]);
  if (error) throw new Error(`Message choices could not be read (${error.code})`);
  return data as Preference[];
}

export async function savePreference(preference: Preference): Promise<void> {
  const db = browserDatabase();
  const { data } = await db.auth.getSession();
  const { error } = await db.from("notification_preferences").upsert({ ...preference, user_id: data.session?.user.id }, { onConflict: "user_id,category,channel" });
  if (error) throw new Error(`Message choice could not be saved (${error.code})`);
}
