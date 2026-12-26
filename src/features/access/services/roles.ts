import { z } from "zod";
import { callAction } from "@/lib/call-action";
import { browserDatabase } from "@/lib/supabase-browser";
import { type AssignForm, endOfDayInIndia, type Person, personSchema, type RevokeForm, type Role } from "../schemas/access";

export async function listRoles(): Promise<Role[]> {
  const { data, error } = await browserDatabase().from("roles").select("id, name, role_permissions(permissions(key))").order("name").limit(200);
  if (error) throw new Error(`Role read failed (${error.code})`);
  return data.map((role) => ({ id: role.id, name: role.name, rights: role.role_permissions.map((row) => row.permissions.key).sort() }));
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

export const revokeRole = (userId: string, roleId: string, form: RevokeForm) =>
  callAction("revoke-role", { userId, roleId, reason: form.reason });
