import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Ports } from "../../supabase/functions/_shared/ports.ts";
import { supabasePorts } from "../../supabase/functions/_shared/supabase-ports.ts";

// Keys come from the running local stack, so none are stored here.
export const status = JSON.parse(
  execFileSync("pnpm", ["-s", "supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
) as { API_URL: string; PUBLISHABLE_KEY: string; SECRET_KEY: string; SERVICE_ROLE_KEY?: string; JWT_SECRET?: string };

if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(status.API_URL)) throw new Error("These tests only run against a local database");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(status.API_URL, status.SECRET_KEY, options);
export const visitorKeys = { url: status.API_URL, key: status.PUBLISHABLE_KEY };
export const visitor = () => createClient(status.API_URL, status.PUBLISHABLE_KEY, options);
/** A browser holding a copied access token. */
export const visitorWith = (token: string) => createClient(status.API_URL, status.PUBLISHABLE_KEY, { ...options, global: { headers: { Authorization: `Bearer ${token}` } } });

export const SEED_SUPER = "00000000-0000-4000-8000-000000000001";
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
  // Admins need the second step, so they set it up as a real person would.
  const twoStep = key === "super_admin" || key === "admin" ? await setUpTwoStep(user.client) : null;
  return { ...user, ...twoStep, name, removeRole: async () => { if (key !== "user") await admin.rpc("revoke_role", change); } };
}

/** The 6 digits an authenticator app would show now. */
export function totpCode(secret: string): string {
  const bits = [...secret.replace(/=/g, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  return String((hash.readUInt32BE(hash[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export async function setUpTwoStep(client: ReturnType<typeof visitor>) {
  const factor = await client.auth.mfa.enroll({ factorType: "totp" });
  if (factor.error) throw factor.error;
  const secret = factor.data.totp.secret;
  const verified = await client.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: totpCode(secret) });
  if (verified.error) throw verified.error;
  const { data } = await client.auth.getSession();
  return { secret, factorId: factor.data.id, session: data.session!, token: data.session!.access_token };
}

export async function signedInUser() {
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = visitor();
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  return { id: created.data.user.id, email, password, client, session: session.data.session, token: session.data.session.access_token };
}

/** The real ports, except that each call counts as a new address. The middleware tests cover the IP limit. */
export function testPorts(origins: readonly string[] = []): Ports {
  const real = supabasePorts(admin, origins);
  return {
    ...real, clientIp: () => null, log: () => {},
    hitRateLimit: (bucket, max, seconds) => real.hitRateLimit(bucket.startsWith("ip:") ? randomUUID() : bucket, max, seconds),
  };
}

/** Makes a record older, which no function allows. Only for the local test database. */
export const ago = (sql: string) => execFileSync("docker", ["exec", "supabase_db_OLA", "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qc", sql], { stdio: ["ignore", "ignore", "inherit"] });
