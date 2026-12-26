import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { type ActionConfig, createHandler } from "./pipeline.ts";
import { refreshCatalogue } from "./refresh.ts";
import { supabasePorts } from "./supabase-ports.ts";
import { bunny, type VideoHost } from "./video.ts";

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Starts one Edge Function. Everything testable lives in the action, not here. */
export function serve<Schema extends z.ZodType>(action: (admin: SupabaseClient) => ActionConfig<Schema>): void {
  const admin = createClient(required("SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const origins = required("ALLOWED_ORIGINS").split(",").map((origin) => origin.trim()).filter(Boolean);
  Deno.serve(createHandler(action(admin), supabasePorts(admin, origins)));
}

/** Null until all three video keys are set, so the actions say so instead of failing. */
export function videoFromEnv(): VideoHost | null {
  const libraryId = Deno.env.get("VIDEO_LIBRARY_ID");
  const apiKey = Deno.env.get("VIDEO_API_KEY");
  const tokenKey = Deno.env.get("VIDEO_TOKEN_KEY");
  const statsKey = Deno.env.get("VIDEO_STATS_API_KEY");
  const pullZoneId = Deno.env.get("VIDEO_PULL_ZONE_ID");
  const statistics = statsKey && pullZoneId ? { apiKey: statsKey, pullZoneId } : undefined;
  return libraryId && apiKey && tokenKey ? bunny({ libraryId, apiKey, tokenKey, statistics }) : null;
}

/** Tells the website to rebuild its public course pages. */
export function refreshFromEnv(): () => Promise<boolean> {
  const site = Deno.env.get("SITE_URL");
  const secret = Deno.env.get("REVALIDATE_SECRET");
  return async () => (site && secret ? refreshCatalogue(site, secret) : false);
}
