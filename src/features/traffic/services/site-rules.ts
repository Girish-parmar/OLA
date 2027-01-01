import { publicDatabase } from "@/lib/supabase-public";
import type { FlagKey } from "@/lib/routes";
import { type SiteRules, siteRulesSchema } from "../schemas/traffic";

const KEEP_MS = 10_000;
let known: SiteRules = { flags: {}, redirects: {} };
let readAt = 0;
let reading: Promise<void> | null = null;

/** Switches and redirects, kept for 10 seconds by each web server. If they cannot be read, the last known ones are used. */
export async function siteRules(): Promise<SiteRules> {
  if (Date.now() - readAt > KEEP_MS) reading ??= read().finally(() => { reading = null; });
  // Everyone waits for a running read, so the first visitors after a start do not slip past a closed site.
  if (reading) await reading;
  return known;
}

async function read(): Promise<void> {
  // Set before reading, so a slow database is asked once in 10 seconds and not by every visit.
  readAt = Date.now();
  try {
    const { data, error } = await publicDatabase.rpc("site_rules").abortSignal(AbortSignal.timeout(2_000));
    if (!error) known = siteRulesSchema.parse(data);
  } catch {
    // Pages must still open.
  }
}

/** A switch that was never read counts as on, so a database problem does not close pages. */
export const isOn = async (key: Exclude<FlagKey, "maintenance">) => (await siteRules()).flags[key] ?? true;
