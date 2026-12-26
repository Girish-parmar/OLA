import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { env } from "./env";

/** Reads what a visitor may see. It never carries a user's session. */
export const publicDatabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
  // A stuck database shows the error page instead of a page that never loads.
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8_000) }) },
  auth: { persistSession: false, autoRefreshToken: false },
});
