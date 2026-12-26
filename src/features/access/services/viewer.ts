import { cache } from "react";
import { serverDatabase } from "@/lib/supabase-server";

/** Server only. Null when signed out. Rights come from live data, not from the session. */
export const getViewer = cache(async (): Promise<{ id: string; rights: ReadonlySet<string> } | null> => {
  const database = await serverDatabase();
  const { data } = await database.auth.getUser();
  if (!data.user) return null;
  const { data: rights, error } = await database.rpc("my_permissions");
  if (error) throw new Error(`Rights read failed (${error.code})`);
  return { id: data.user.id, rights: new Set(rights) };
});
