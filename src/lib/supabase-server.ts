import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { env } from "./env";

/** Reads as the signed-in user, inside a server component. P7 adds session refresh. */
export async function serverDatabase() {
  const jar = await cookies();
  return createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8_000) }) },
    // Server components cannot write cookies.
    cookies: { getAll: () => jar.getAll(), setAll: () => {} },
  });
}
