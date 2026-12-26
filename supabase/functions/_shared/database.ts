import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError, type ErrorCode, STATUS } from "./errors.ts";

/**
 * Calls a database function. Our functions raise P0001 with "CODE: message" for expected
 * failures, and that message is safe to show. Anything else stays an internal error.
 */
export async function callDatabase(admin: SupabaseClient, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await admin.rpc(name, args);
  if (!error) return data;
  const [, code, message] = (error.code === "P0001" && /^([A-Z_]+): (.+)$/s.exec(error.message)) || [];
  if (code && message && Object.hasOwn(STATUS, code)) throw new AppError(code as ErrorCode, message);
  throw new Error(`Database function ${name} failed (${error.code})`);
}
