import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const reason = z.string().trim().min(10, "Give a reason of at least 10 characters.").max(500, "Use 500 characters or fewer.");
const path = z.string().trim().startsWith("/", "Start with /.").max(300);
const saveInput = z.strictObject({ from: path, to: path, code: z.union([z.literal(301), z.literal(302)]), reason });
const deleteInput = z.strictObject({ id: z.uuid(), reason });

const staff = {
  ipLimit: { max: 120, windowSeconds: 3600 },
  access: { kind: "user", permission: "traffic.edit", userLimit: { max: 60, windowSeconds: 3600 } },
} as const;

// The database refuses loops, other websites and protected pages.
export function saveRedirect(admin: SupabaseClient): ActionConfig<typeof saveInput> {
  return {
    ...staff, action: "save-redirect", input: saveInput,
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "save_redirect", { p_user: userId, p_from: input.from, p_to: input.to, p_code: input.code, p_reason: input.reason, p_ip: ip, p_request_id: requestId }),
  };
}

export function deleteRedirect(admin: SupabaseClient): ActionConfig<typeof deleteInput> {
  return {
    ...staff, action: "delete-redirect", input: deleteInput,
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "delete_redirect", { p_user: userId, p_redirect: input.id, p_reason: input.reason, p_ip: ip, p_request_id: requestId }),
  };
}
