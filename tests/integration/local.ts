import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Ports } from "../../supabase/functions/_shared/ports.ts";
import { supabasePorts } from "../../supabase/functions/_shared/supabase-ports.ts";

// Keys come from the running local stack, so none are stored here.
const status = JSON.parse(
  execFileSync("pnpm", ["-s", "supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
) as { API_URL: string; PUBLISHABLE_KEY: string; SECRET_KEY: string };

if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(status.API_URL)) throw new Error("These tests only run against a local database");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(status.API_URL, status.SECRET_KEY, options);
export const visitorKeys = { url: status.API_URL, key: status.PUBLISHABLE_KEY };
export const visitor = () => createClient(status.API_URL, status.PUBLISHABLE_KEY, options);

const SEED_SUPER = "00000000-0000-4000-8000-000000000001";
export type RoleKey = "super_admin" | "admin" | "creator" | "user";

export async function roleId(key: RoleKey): Promise<string> {
  const { data, error } = await admin.from("roles").select("id").eq("key", key).single();
  if (error) throw error;
  return data.id;
}

/** An active, signed-in, made-up person with one role. Call `removeRole` when the test ends. */
export async function person(key: RoleKey, name = `Test ${key} ${randomUUID().slice(0, 8)}`) {
  const [user, role] = await Promise.all([signedInUser(), roleId(key)]);
  const active = await admin.from("profiles").update({ full_name: name, state: "active" }).eq("user_id", user.id);
  if (active.error) throw active.error;
  const change = { p_actor: SEED_SUPER, p_user: user.id, p_role: role, p_reason: "Made for an automatic test", p_ip: null, p_request_id: null };
  if (key !== "user") {
    const given = await admin.rpc("assign_role", { ...change, p_expires_at: null });
    if (given.error) throw given.error;
  }
  return { ...user, name, removeRole: async () => { if (key !== "user") await admin.rpc("revoke_role", change); } };
}

export async function signedInUser() {
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = visitor();
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  return { id: created.data.user.id, email, client, session: session.data.session, token: session.data.session.access_token };
}

/** The real ports, except that each call counts as a new address. The middleware tests cover the IP limit. */
export function testPorts(origins: readonly string[] = []): Ports {
  const real = supabasePorts(admin, origins);
  return {
    ...real, clientIp: () => null, log: () => {},
    hitRateLimit: (bucket, max, seconds) => real.hitRateLimit(bucket.startsWith("ip:") ? randomUUID() : bucket, max, seconds),
  };
}
