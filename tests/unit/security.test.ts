import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import type { Ports } from "../../supabase/functions/_shared/ports.ts";
import { findSecrets } from "../secrets.ts";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);

describe("secrets in the repository", () => {
  it("finds the shapes it is meant to find", () => {
    // Built from pieces, so this file does not trip its own check.
    expect(findSecrets(`sb_${"secret"}_${"a".repeat(30)}`)).toEqual(["Supabase secret key"]);
    expect(findSecrets(`-----BEGIN ${"PRIVATE"} KEY-----`)).toEqual(["private key"]);
    expect(findSecrets("an ordinary sentence")).toEqual([]);
  });

  it("finds none in any tracked file", () => {
    const found = tracked
      .filter((file) => statSync(file, { throwIfNoEntry: false })?.isFile())
      .flatMap((file) => findSecrets(readFileSync(file, "utf8")).map((name) => `${file}: ${name}`));
    expect(found).toEqual([]);
  });

  it("tracks no environment file except the empty example", () => {
    expect(tracked.filter((file) => /(^|\/)\.env/.test(file))).toEqual([".env.example"]);
    const filled = readFileSync(".env.example", "utf8").split("\n").filter((line) => /(SECRET|SERVICE_ROLE)\w*=\S/.test(line));
    expect(filled).toEqual([]);
  });
});

describe("logs", () => {
  it("hold no password or token, even when the failure message does", async () => {
    const logged: unknown[] = [];
    const ports = {
      allowedOrigins: [], clientIp: () => "203.0.113.7", log: (entry: unknown) => logged.push(entry),
      authenticate: async () => ({ userId: "user-1", level: "aal1", sessionId: "s" }),
      useSession: async () => true, needsTwoStep: async () => false, isPaused: async () => false,
      hitRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0 }), recordAudit: vi.fn(),
    } as unknown as Ports;
    const handle = createHandler({
      action: "test-action", access: { kind: "user", permission: null, userLimit: { max: 5, windowSeconds: 60 } },
      ipLimit: { max: 5, windowSeconds: 60 }, input: z.strictObject({ password: z.string() }),
      service: async ({ input }) => { throw new Error(`database said ${input.password} is bad`); },
    }, ports);
    const response = await handle(new Request("https://api.example.test/x", {
      method: "POST", headers: { authorization: "Bearer the-token-value" }, body: JSON.stringify({ v: 1, password: "the-password-value" }),
    }));
    expect(response.status).toBe(500);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    const everything = JSON.stringify(logged) + await response.text() + JSON.stringify(vi.mocked(ports.recordAudit).mock.calls);
    expect(logged).toHaveLength(1);
    expect(everything).not.toMatch(/the-token-value|the-password-value/);
  });
});
