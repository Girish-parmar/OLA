import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const limits = {
  access: { kind: "user", permission: "role.assign", userLimit: { max: 30, windowSeconds: HOUR } },
  ipLimit: { max: 60, windowSeconds: HOUR },
} as const;

const change = {
  userId: z.uuid(),
  roleId: z.uuid(),
  reason: z.string().trim().min(10, "Give a reason of at least 10 characters.").max(500, "Use 500 characters or fewer."),
};
const assignInput = z.strictObject({ ...change, expiresAt: z.iso.datetime({ offset: true }).nullable().default(null) });
const revokeInput = z.strictObject(change);

// The database function checks every rule again, in the same transaction as the change and its audit row.
export function assignRole(admin: SupabaseClient): ActionConfig<typeof assignInput> {
  return {
    ...limits, action: "assign-role", input: assignInput,
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "assign_role", {
        p_actor: userId, p_user: input.userId, p_role: input.roleId, p_expires_at: input.expiresAt,
        p_reason: input.reason, p_ip: ip, p_request_id: requestId,
      }),
  };
}

export function revokeRole(admin: SupabaseClient): ActionConfig<typeof revokeInput> {
  return {
    ...limits, action: "revoke-role", input: revokeInput,
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "revoke_role", {
        p_actor: userId, p_user: input.userId, p_role: input.roleId, p_reason: input.reason, p_ip: ip, p_request_id: requestId,
      }),
  };
}
