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

const reason = change.reason;
const rights = z.array(z.string().max(100)).max(200);
const createInput = z.strictObject({ name: z.string().trim().min(2, "Give a name of at least 2 characters.").max(120), cloneRoleId: z.uuid(), reason });
const updateInput = z.strictObject({ roleId: z.uuid(), add: rights.default([]), remove: rights.default([]), reason });

// Only people who may appoint admins change what roles can do (CR-4).
const roleAdmin = { ...limits, access: { ...limits.access, permission: "admin.assign" } } as const;

export function createRole(admin: SupabaseClient): ActionConfig<typeof createInput> {
  return {
    ...roleAdmin, action: "create-role", input: createInput,
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "create_role", {
        p_actor: userId, p_name: input.name, p_clone: input.cloneRoleId, p_reason: input.reason, p_ip: ip, p_request_id: requestId,
      }),
  };
}

export function updateRole(admin: SupabaseClient): ActionConfig<typeof updateInput> {
  return {
    ...roleAdmin, action: "update-role", input: updateInput,
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "update_role", {
        p_actor: userId, p_role: input.roleId, p_add: input.add, p_remove: input.remove, p_reason: input.reason, p_ip: ip, p_request_id: requestId,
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
