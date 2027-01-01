import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { setFlag } from "../../supabase/functions/_shared/flag-actions.ts";
import { signIn } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { supabasePorts } from "../../supabase/functions/_shared/supabase-ports.ts";
import { admin, person, type RoleKey, testPorts, visitor } from "./local";

// Switches are never really changed here, because the other test files run at the same time.
// tests/db/traffic.test.sql and tests/e2e/switches.spec.ts change them.
const people: Awaited<ReturnType<typeof person>>[] = [];
afterAll(() => Promise.all(people.splice(0).map((one) => one.removeRole())));
const make = async (role: RoleKey) => { const one = await person(role); people.push(one); return one; };

const flip = createHandler(setFlag(admin), testPorts());
async function call(token: string | null, body: object) {
  const response = await flip(new Request("http://local.test", { method: "POST", body: JSON.stringify({ v: 1, ...body }), headers: token ? { authorization: `Bearer ${token}` } : {} }));
  return { status: response.status, ...(await response.json() as { error: { code: string; message: string } }).error };
}
const change = { key: "maintenance", value: false, reason: "A reason for this test" };

describe("set-flag by direct call", () => {
  it.each(["admin", "creator", "user"] as const)("is refused for a %s", async (role) => {
    expect((await call((await make(role)).token, change)).code).toBe("FORBIDDEN");
  });

  it("needs a session, a known switch, a reason and nothing extra", async () => {
    expect((await call(null, change)).code).toBe("UNAUTHENTICATED");
    const boss = await make("super_admin");
    for (const wrong of [{ reason: "short" }, { value: "false" }, { key: "No Such" }, { extra: 1 }]) {
      expect((await call(boss.token, { ...change, ...wrong })).code, JSON.stringify(wrong)).toBe("VALIDATION_FAILED");
    }
    expect((await call(boss.token, { ...change, key: "no_such_switch" })).code).toBe("NOT_FOUND");
    // The code was entered just now, so the change itself is what is refused.
    expect((await call(boss.token, change)).code).toBe("INVALID_STATE");
  });

  it("cannot be walked around, not even with the server key", async () => {
    const boss = await make("super_admin");
    expect((await boss.client.from("feature_flags").update({ enabled: true }).eq("key", "maintenance")).error).not.toBeNull();
    expect((await boss.client.rpc("set_flag", { p_user: boss.id, p_session: randomUUID(), p_key: "maintenance", p_enabled: true, p_reason: "Going around it", p_ip: null, p_request_id: null })).error).not.toBeNull();
    expect((await admin.from("feature_flags").update({ enabled: true }).eq("key", "maintenance")).error?.code).toBe("42501");
  });
});

describe("limits", () => {
  it("answers 429 to sign-in number 31 from one address, with a time to wait", async () => {
    const address = `test-${randomUUID()}`;
    const handle = createHandler(signIn(admin, visitor), { ...supabasePorts(admin, []), clientIp: () => address, log: () => {} });
    const statuses: number[] = [];
    let limited: Response | undefined;
    // 31 are enough, unless a new 5-minute window begins on the way. 72 are always enough.
    for (let batch = 0; batch < 9 && !limited; batch++) {
      const answers = await Promise.all(Array.from({ length: 8 }, () => handle(new Request("http://local.test", {
        method: "POST", body: JSON.stringify({ v: 1, email: `${randomUUID()}@example.test`, password: "not-the-password" }),
      }))));
      statuses.push(...answers.map(({ status }) => status));
      limited = answers.find(({ status }) => status === 429);
    }
    expect(limited, "was limited").toBeDefined();
    expect(statuses.filter((status) => status === 401).length).toBeGreaterThanOrEqual(30);
    expect(Number(limited!.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});
