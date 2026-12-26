import { z } from "zod";
import { callAction } from "@/lib/call-action";
import { browserDatabase } from "@/lib/supabase-browser";
import { type AssignForm, endOfDayInIndia, type NewRoleForm, type Person, personSchema, type RevokeForm, type Role } from "../schemas/access";

export async function listRoles(): Promise<Role[]> {
  const database = browserDatabase();
  const { data: session } = await database.auth.getSession();
  const { data, error } = await database.from("roles").select("id, key, name, role_permissions(permissions(key)), user_roles(user_id)").order("name").limit(200);
  if (error) throw new Error(`Role read failed (${error.code})`);
  return data.map((role) => ({
    id: role.id, key: role.key, name: role.name,
    rights: role.role_permissions.map((row) => row.permissions.key).sort(),
    held: role.user_roles.some((row) => row.user_id === session.session?.user.id),
    people: role.user_roles.length,
  }));
}

export async function listRights(): Promise<string[]> {
  const { data, error } = await browserDatabase().from("permissions").select("key").order("key").limit(500);
  if (error) throw new Error(`Rights read failed (${error.code})`);
  return data.map((row) => row.key);
}

export async function listPeople(query: string): Promise<{ people: Person[]; total: number }> {
  const { data, error } = await browserDatabase().rpc("people_with_roles", { p_query: query || undefined });
  if (error) throw new Error(`People read failed (${error.code})`);
  const people = z.array(personSchema).parse(data);
  return { people, total: people[0]?.total ?? 0 };
}

export const assignRole = (userId: string, form: AssignForm) =>
  callAction("assign-role", { userId, roleId: form.roleId, reason: form.reason, expiresAt: form.endDate ? endOfDayInIndia(form.endDate) : null });

export const createRole = (form: NewRoleForm) => callAction("create-role", form);
export const updateRole = (roleId: string, add: string[], remove: string[], reason: string) => callAction("update-role", { roleId, add, remove, reason });

export const revokeRole = (userId: string, roleId: string, form: RevokeForm) =>
  callAction("revoke-role", { userId, roleId, reason: form.reason });
