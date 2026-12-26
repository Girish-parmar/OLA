import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { revokeSession, signIn } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, signedInUser, testPorts, visitor, visitorWith } from "./local";

const PHONE = "Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537.36";
const revoke = createHandler(revokeSession(admin), testPorts());

async function call(token: string, body: object) {
  const response = await revoke(new Request("http://local.test", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ v: 1, ...body }) }));
  const result = await response.json() as { data: { count: number } | null; error: { code: string } | null };
  return { status: response.status, code: result.error?.code ?? null, count: result.data?.count };
}
async function again(email: string, password: string) {
  const client = visitor();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { client, token: data.session.access_token };
}
const devices = async (client: ReturnType<typeof visitor>) => client.rpc("my_devices");

describe("sessions", () => {
  it("a third sign-in ends the oldest one at once, for data and for actions", async () => {
    const first = await signedInUser();
    const second = await again(first.email, first.password);
    expect((await devices(first.client)).data).toHaveLength(2);
    await again(first.email, first.password);

    expect((await devices(first.client)).status).toBe(401);
    expect((await first.client.from("profiles").select("user_id")).status).toBe(401);
    expect(await call(first.token, { all: true })).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect((await devices(second.client)).data).toHaveLength(2);
  });

  it("signs out one device, then all of them, and only your own", async () => {
    const me = await signedInUser();
    const other = await signedInUser();
    const tablet = await again(me.email, me.password);
    const list = (await devices(me.client)).data as { id: string; current: boolean }[];
    const theirs = list.find((device) => !device.current)!;

    expect(await call(other.token, { deviceId: theirs.id })).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(await call(me.token, { deviceId: theirs.id })).toMatchObject({ status: 200, count: 1 });
    expect((await devices(tablet.client)).status).toBe(401);
    expect((await devices(me.client)).data).toHaveLength(1);
    expect(await call(me.token, { all: true })).toMatchObject({ status: 200, count: 1 });
    expect((await devices(me.client)).status).toBe(401);
    expect((await devices(other.client)).data).toHaveLength(1);
  });

  it("an ordinary sign-out ends the data access too", async () => {
    const me = await signedInUser();
    const stale = visitorWith(me.token); // keeps using a copied token
    await me.client.auth.signOut({ scope: "local" });
    expect((await stale.rpc("my_devices")).status).toBe(401);
  });

  it("names the device from the browser that signed in, not from our server", async () => {
    const me = await signedInUser();
    const handle = createHandler(signIn(admin, visitor), testPorts());
    const response = await handle(new Request("http://local.test", { method: "POST", headers: { "user-agent": PHONE }, body: JSON.stringify({ v: 1, email: me.email, password: me.password }) }));
    expect(response.status).toBe(200);
    expect(((await devices(me.client)).data as { label: string }[]).map((device) => device.label)).toContain("Chrome on Android");
  });

  it("refuses input that names nothing", async () => {
    const me = await signedInUser();
    for (const body of [{}, { all: false }, { deviceId: "x" }, { deviceId: randomUUID(), all: true }]) {
      expect((await call(me.token, body)).code).toBe("VALIDATION_FAILED");
    }
  });
});
