import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { type ActionConfig, createHandler } from "./pipeline.ts";
import { supabasePorts } from "./supabase-ports.ts";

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
