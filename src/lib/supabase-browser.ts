import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { env } from "./env";

/** The signed-in user's own client. The database decides what it may read. */
export const browserDatabase = () => createBrowserClient<Database>(env.supabaseUrl, env.supabaseKey, {
  // Recovery codes are marked experimental by Supabase.
  auth: { experimental: { recoveryCodes: true } },
});
