import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signIn } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, testPorts, visitor } from "./local";

const handle = createHandler(signIn(admin, visitor), testPorts());
async function call(email: string, password: string) {
  const response = await handle(new Request("http://local.test", { method: "POST", body: JSON.stringify({ v: 1, email, password }) }));
  const body = await response.json() as { data: { accessToken: string } | null; error: { code: string; message: string } | null };
  return { status: response.status, code: body.error?.code ?? null, message: body.error?.message, data: body.data, retry: response.headers.get("retry-after") };
}
async function account(extra: { confirmed?: boolean } = {}) {
  const email = `${randomUUID()}@example.test`;
  const password = randomUUID();
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: extra.confirmed ?? true, user_metadata: { dob: "1990-01-01" } });
  if (error) throw error;
  return { email, password };
}

describe("sign-in", () => {
  it("returns a session for the right password, whatever the letter case of the email", async () => {
    const { email, password } = await account();
    const result = await call(email.toUpperCase(), password);
    expect(result.status).toBe(200);
    expect((await admin.auth.getUser(result.data!.accessToken)).data.user?.email).toBe(email);
  });

  it("locks after 5 wrong tries, even for the right password", async () => {
    const { email, password } = await account();
    for (let i = 0; i < 5; i += 1) expect((await call(email, "wrong-password")).code).toBe("UNAUTHENTICATED");
    const locked = await call(email, password);
    expect(locked).toMatchObject({ status: 429, code: "RATE_LIMITED", data: null });
    expect(Number(locked.retry)).toBeGreaterThan(890);
  });

  it("lets only 5 of 20 parallel guesses reach the password check", async () => {
    const { email } = await account();
    const codes = await Promise.all(Array.from({ length: 20 }, async () => (await call(email, "wrong-password")).code));
    expect(codes.filter((code) => code === "UNAUTHENTICATED")).toHaveLength(5);
    expect(codes.filter((code) => code === "RATE_LIMITED")).toHaveLength(15);
  });

  it("starts counting again after a success", async () => {
    const { email, password } = await account();
    for (let i = 0; i < 4; i += 1) await call(email, "wrong-password");
    expect((await call(email, password)).status).toBe(200);
    for (let i = 0; i < 5; i += 1) expect((await call(email, "wrong-password")).code).toBe("UNAUTHENTICATED");
  });

  it("answers the same for an unknown email", async () => {
    const real = await account();
    const unknown = await call(`${randomUUID()}@example.test`, "wrong-password");
    const wrong = await call(real.email, "wrong-password");
    expect([unknown.status, unknown.message]).toEqual([wrong.status, wrong.message]);
  });

  it("refuses an unconfirmed email and bad input", async () => {
    const { email, password } = await account({ confirmed: false });
    expect((await call(email, password)).code).toBe("FORBIDDEN");
    expect((await call("not-an-email", password)).code).toBe("VALIDATION_FAILED");
    expect((await call(email, "x".repeat(73))).code).toBe("VALIDATION_FAILED");
  });

  it("refuses a child's account straight from the public API", async () => {
    const { data, error } = await visitor().auth.signUp({ email: `${randomUUID()}@example.test`, password: randomUUID(), options: { data: { dob: "2020-01-01" } } });
    expect(error).not.toBeNull();
    expect(data.user).toBeNull();
  });
});
