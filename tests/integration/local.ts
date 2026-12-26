import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// Keys come from the running local stack, so none are stored here.
const status = JSON.parse(
  execFileSync("pnpm", ["-s", "supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
) as { API_URL: string; PUBLISHABLE_KEY: string; SECRET_KEY: string };

if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(status.API_URL)) throw new Error("These tests only run against a local database");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(status.API_URL, status.SECRET_KEY, options);
export const visitor = () => createClient(status.API_URL, status.PUBLISHABLE_KEY, options);

export async function signedInUser() {
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = visitor();
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  return { id: created.data.user.id, client, token: session.data.session.access_token };
}
