import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { assignRole, createRole, revokeRole, updateRole } from "../../supabase/functions/_shared/role-actions.ts";
import { admin, person, type RoleKey, roleId, testPorts, visitor } from "./local";

const KEYS = ["super_admin", "admin", "creator", "user"] as const;
type Person = Awaited<ReturnType<typeof person>>;
let people: Record<RoleKey, Person>;
let roles: Record<RoleKey, string>;
beforeAll(async () => {
  const [made, ids] = await Promise.all([Promise.all(KEYS.map((key) => person(key))), Promise.all(KEYS.map(roleId))]);
  people = Object.fromEntries(KEYS.map((key, index) => [key, made[index]])) as typeof people;
  roles = Object.fromEntries(KEYS.map((key, index) => [key, ids[index]])) as typeof roles;
});
afterAll(() => Promise.all(Object.values(people).map((one) => one.removeRole())));

const ports = testPorts();
const handlers = {
  assign: createHandler(assignRole(admin), ports), revoke: createHandler(revokeRole(admin), ports),
  create: createHandler(createRole(admin), ports), update: createHandler(updateRole(admin), ports),
};

async function call(action: keyof typeof handlers, actor: Person | null, body: object) {
  const response = await handlers[action](new Request("http://local.test", {
    method: "POST", body: JSON.stringify({ v: 1, reason: "A reason for this test", ...body }),
    headers: actor ? { authorization: `Bearer ${actor.token}` } : {},
  }));
  const { data, error } = await response.json() as { data: Record<string, unknown> | null; error: { code: string; message: string } | null };
  return { status: response.status, data, code: error?.code ?? null, message: error?.message };
}

describe("each role against each role action, by direct API call", () => {
  // Who may give or remove which role, on an ordinary person
  const allowed: Record<RoleKey, readonly RoleKey[]> = { super_admin: KEYS, admin: ["user"], creator: [], user: [] };

  it.each(KEYS)("%s", async (actor) => {
    const target = await person("user");
    for (const role of KEYS) {
      const may = allowed[actor].includes(role);
      const change = { userId: target.id, roleId: roles[role] };
      expect((await call("assign", people[actor], change)).code, `assign ${role}`).toBe(may ? null : "FORBIDDEN");
      const held = (await admin.from("user_roles").select("id").match({ user_id: target.id, role_id: roles[role] })).data!.length === 1;
      expect(held, `${role} held`).toBe(may || role === "user");
      expect((await call("revoke", people[actor], change)).code, `revoke ${role}`).toBe(may ? null : "FORBIDDEN");
    }
  });

  it.each(KEYS.filter((key) => key !== "super_admin"))("%s cannot touch an admin or super_admin", async (actor) => {
    for (const target of ["super_admin", "admin"] as const) {
      if (target === actor) continue;
      for (const role of KEYS) {
        const change = { userId: people[target].id, roleId: roles[role] };
        expect((await call("assign", people[actor], change)).code).toBe("FORBIDDEN");
        expect((await call("revoke", people[actor], change)).code).toBe("FORBIDDEN");
      }
    }
  });

  it.each(KEYS)("%s cannot change their own role", async (actor) => {
    for (const role of KEYS) {
      expect((await call("assign", people[actor], { userId: people[actor].id, roleId: roles[role] })).code).toBe("FORBIDDEN");
      expect((await call("revoke", people[actor], { userId: people[actor].id, roleId: roles[role] })).code).toBe("FORBIDDEN");
    }
  });

  it.each(KEYS)("%s cannot write roles or rights past the actions", async (actor) => {
    const { client, id } = people[actor];
    const results = await Promise.all([
      client.from("user_roles").insert({ user_id: id, role_id: roles.super_admin, reason: "Going around the action" }),
      client.from("user_roles").delete().eq("user_id", people.admin.id),
      client.from("user_roles").update({ expires_at: null }).eq("user_id", id),
      client.from("role_permissions").insert({ role_id: roles.user, permission_id: randomUUID() }),
      client.from("roles").insert({ key: "sneaky", name: "Sneaky" }),
      client.from("permissions").insert({ key: "sneaky.view" }),
      client.rpc("assign_role", { p_actor: people.super_admin.id, p_user: id, p_role: roles.super_admin, p_expires_at: null, p_reason: "Going around the action", p_ip: null, p_request_id: null }),
      client.rpc("revoke_role", { p_actor: people.super_admin.id, p_user: people.admin.id, p_role: roles.admin, p_reason: "Going around the action", p_ip: null, p_request_id: null }),
    ]);
    expect(results.map((result) => result.error?.code)).toEqual(results.map(() => "42501"));
  });

  it("shows the people list only to those with the rights", async () => {
    const count = async (key: RoleKey) => (await people[key].client.rpc("people_with_roles", { p_query: people.admin.email })).data;
    expect(await count("super_admin")).toHaveLength(1);
    expect(await count("admin")).toHaveLength(1);
    expect(await count("creator")).toEqual([]);
    expect(await count("user")).toEqual([]);
  });
});

describe("assign-role and revoke-role", () => {
  it("needs a session", async () => {
    expect((await call("assign", null, {})).code).toBe("UNAUTHENTICATED");
  });

  it("rejects bad input", async () => {
    const good = { userId: people.user.id, roleId: roles.creator };
    for (const bad of [{ reason: "  short  " }, { reason: "x".repeat(501) }, { userId: "me" }, { expiresAt: "tomorrow" }, { expiresAt: "2020-01-01T00:00:00Z" }, { extra: 1 }]) {
      expect((await call("assign", people.super_admin, { ...good, ...bad })).code, JSON.stringify(bad).slice(0, 60)).toBe("VALIDATION_FAILED");
    }
    expect((await call("assign", people.super_admin, { ...good, roleId: randomUUID() })).code).toBe("NOT_FOUND");
  });

  it("ends the rights by itself, and audits success and refusal", async () => {
    const target = await person("user");
    const change = { userId: target.id, roleId: roles.creator };
    const can = async () => (await target.client.rpc("my_permissions")).data;
    const given = await call("assign", people.super_admin, { ...change, expiresAt: new Date(Date.now() + 2_000).toISOString() });
    expect(given).toMatchObject({ status: 200, data: { userId: target.id, roleId: roles.creator } });
    expect(await can()).toEqual(["course.create"]);
    await expect.poll(can, { timeout: 5_000 }).toEqual([]);

    await call("revoke", people.super_admin, change);
    await call("revoke", people.creator, change);
    const log = await admin.from("audit_logs").select("action, actor_id").in("actor_id", [people.super_admin.id, people.creator.id]).order("created_at", { ascending: false }).limit(3);
    expect(log.data).toEqual([
      { action: "revoke-role.failed", actor_id: people.creator.id },
      { action: "revoke-role", actor_id: people.super_admin.id },
      { action: "assign-role", actor_id: people.super_admin.id },
    ]);
  });
});

describe("create-role and update-role, by direct API call", () => {
  it.each(KEYS)("%s", async (actor) => {
    const may = actor === "super_admin";
    const name = `Test role ${randomUUID().slice(0, 8)}`;
    const made = await call("create", people[actor], { name, cloneRoleId: roles.user });
    expect(made.code).toBe(may ? null : "FORBIDDEN");
    const own = await call("create", people.super_admin, { name: `${name} b`, cloneRoleId: roles.user });
    const changed = await call("update", people[actor], { roleId: own.data!.roleId, add: ["ticket.view"] });
    expect(changed.code).toBe(may ? null : "FORBIDDEN");
    const rights = await admin.from("role_permissions").select("permissions(key)").eq("role_id", own.data!.roleId as string);
    expect(rights.data).toHaveLength(may ? 1 : 0);
  });

  it("refuses bad input", async () => {
    for (const bad of [{ name: "x" }, { cloneRoleId: "user" }, { reason: "short" }, { extra: 1 }]) {
      expect((await call("create", people.super_admin, { name: "A fine name", cloneRoleId: roles.user, ...bad })).code).toBe("VALIDATION_FAILED");
    }
    expect((await call("update", people.super_admin, { roleId: roles.super_admin, add: ["course.edit"] })).code).toBe("FORBIDDEN");
  });

  it.each(KEYS)("%s cannot call the database functions from the browser", async (actor) => {
    const { client, id } = people[actor];
    const results = await Promise.all([
      client.rpc("create_role", { p_actor: people.super_admin.id, p_name: "Sneaky", p_clone: roles.user, p_reason: "Going around the action", p_ip: null, p_request_id: null }),
      client.rpc("update_role", { p_actor: people.super_admin.id, p_role: roles.user, p_add: ["ticket.view"], p_remove: [], p_reason: `Going around ${id}`, p_ip: null, p_request_id: null }),
    ]);
    expect(results.map((result) => result.error?.code)).toEqual(["42501", "42501"]);
  });
});

describe("without the second step", () => {
  it("an admin's password alone gives no rights and changes nothing", async () => {
    const boss = await person("super_admin");
    const thief = visitor();
    const login = await thief.auth.signInWithPassword({ email: boss.email, password: boss.password });
    const stolen = { ...boss, token: login.data.session!.access_token };
    const target = await person("user");

    expect(await call("assign", stolen, { userId: target.id, roleId: roles.admin })).toMatchObject({ status: 403, code: "MFA_REQUIRED" });
    expect((await thief.rpc("my_permissions")).data).toEqual([]);
    expect((await thief.from("audit_logs").select("id").limit(1)).data).toEqual([]);
    expect((await thief.auth.mfa.enroll({ factorType: "totp", friendlyName: "thief" })).error?.code).toBe("insufficient_aal");
    expect((await thief.auth.mfa.unenroll({ factorId: boss.factorId! })).error?.code).toBe("insufficient_aal");
    expect((await thief.auth.updateUser({ password: randomUUID() })).error?.code).toBe("insufficient_aal");
    await boss.removeRole();
  });
});
