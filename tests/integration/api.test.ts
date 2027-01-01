import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { supabasePorts } from "../../supabase/functions/_shared/supabase-ports.ts";
import { admin, signedInUser, visitor } from "./local";

let first: Awaited<ReturnType<typeof signedInUser>>;
let second: Awaited<ReturnType<typeof signedInUser>>;
beforeAll(async () => {
  [first, second] = await Promise.all([signedInUser(), signedInUser()]);
});

describe("records are private through the real API", () => {
  it("creates a pending profile with only the user role", async () => {
    const profile = await first.client.from("profiles").select("state").single();
    expect(profile.data).toEqual({ state: "pending" });
    const roles = await admin.from("user_roles").select("roles(key)").eq("user_id", first.id);
    expect(roles.data).toEqual([{ roles: { key: "user" } }]);
  });

  it("hides one user's records from another, even by ID", async () => {
    expect((await first.client.from("profiles").select("*").eq("user_id", second.id)).data).toEqual([]);
    expect((await first.client.from("user_roles").select("*").eq("user_id", second.id)).data).toEqual([]);
    const changed = await first.client.from("profiles").update({ full_name: "Not Yours" }).eq("user_id", second.id).select();
    expect(changed.data).toEqual([]);
    expect((await admin.from("profiles").select("full_name").eq("user_id", second.id).single()).data).toEqual({ full_name: null });
  });

  it("stops a user giving themselves rights", async () => {
    const role = await admin.from("roles").select("id").eq("key", "super_admin").single();
    const grant = await first.client.from("user_roles").insert({ user_id: first.id, role_id: role.data!.id, reason: "I would like to be admin" });
    expect(grant.error?.code).toBe("42501");
    expect((await first.client.from("profiles").update({ state: "active" }).eq("user_id", first.id)).error?.code).toBe("42501");
    expect((await first.client.rpc("record_audit", {})).error).not.toBeNull();
    expect((await first.client.rpc("check_permission", { p_user: second.id, p_permission: "user.view" })).error).not.toBeNull();
  });

  it("shows visitors published courses only", async () => {
    // Other test files publish courses of their own at the same time, so the rule is checked and not the number.
    const seen = (await visitor().from("courses").select("slug, status")).data!;
    expect(seen.filter(({ status }) => status !== "published")).toEqual([]);
    const slugs = seen.map(({ slug }) => slug);
    expect(slugs).toContain("sample-poster-design");
    for (const hidden of ["sample-colour-basics", "sample-first-program"]) expect(slugs).not.toContain(hidden);
    const draft = await visitor().from("course_versions").select("*").eq("id", "00000000-0000-4000-8000-0000000000e2");
    expect(draft.data).toEqual([]);
    expect((await visitor().from("profiles").select("*")).error?.code).toBe("42501");
  });
});

describe("middleware with the real database", () => {
  const ports = { ...supabasePorts(admin, []), log: () => {} };
  const request = (token: string, body: object, headers: Record<string, string> = {}) =>
    new Request("http://local.test", {
      method: "POST", body: JSON.stringify({ v: 1, ...body }),
      headers: { authorization: `Bearer ${token}`, "x-forwarded-for": "203.0.113.9", ...headers },
    });
  const build = (permission: string | null, action: string, service: () => Promise<unknown>, max = 100, idempotent = false) =>
    createHandler({
      action, idempotent, input: z.strictObject({ n: z.number() }), ipLimit: { max: 1000, windowSeconds: 3600 },
      access: { kind: "user", permission, userLimit: { max, windowSeconds: 3600 } }, service,
    }, ports);

  it("accepts a real session and rejects a changed one", async () => {
    const handle = build(null, `t-${randomUUID()}`, async () => "done");
    expect((await handle(request(first.token, { n: 1 }))).status).toBe(200);
    expect((await handle(request(`${first.token.slice(0, -6)}AAAAAA`, { n: 1 }))).status).toBe(401);
  });

  it("denies a missing permission and saves the attempt", async () => {
    const action = `t-${randomUUID()}`;
    expect((await build("audit.view", action, async () => "secret")(request(first.token, { n: 1 }))).status).toBe(403);
    const rows = await admin.from("audit_logs").select("actor_id, after, ip").eq("action", `${action}.failed`);
    expect(rows.data).toEqual([{ actor_id: first.id, after: { code: "FORBIDDEN" }, ip: "203.0.113.9" }]);
  });

  it("counts parallel requests exactly", async () => {
    const handle = build(null, `t-${randomUUID()}`, async () => "done", 5);
    const statuses = await Promise.all(Array.from({ length: 12 }, async () => (await handle(request(first.token, { n: 1 }))).status));
    expect(statuses.filter((status) => status === 200)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(7);
  });

  it("runs once when the same key arrives in parallel, then replays", async () => {
    let runs = 0;
    const handle = build(null, `t-${randomUUID()}`, async () => { runs += 1; return { runs }; }, 100, true);
    const key = { "idempotency-key": randomUUID() };
    await Promise.all(Array.from({ length: 8 }, () => handle(request(first.token, { n: 1 }, key))));
    expect(runs).toBe(1);
    expect(await (await handle(request(first.token, { n: 1 }, key))).json()).toMatchObject({ ok: true, data: { runs: 1 } });
    expect((await handle(request(first.token, { n: 2 }, key))).status).toBe(409);
    expect((await handle(request(second.token, { n: 1 }, key))).status).toBe(200);
    expect(runs).toBe(2);
  });

  it("lets a failed call be tried again with the same key", async () => {
    let runs = 0;
    const handle = build(null, `t-${randomUUID()}`, async () => { runs += 1; if (runs === 1) throw new Error("first try"); return "ok"; }, 100, true);
    const key = { "idempotency-key": randomUUID() };
    expect((await handle(request(first.token, { n: 1 }, key))).status).toBe(500);
    expect((await handle(request(first.token, { n: 1 }, key))).status).toBe(200);
  });
});
