import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "../../supabase/functions/_shared/errors.ts";
import { type ActionConfig, createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import type { Ports } from "../../supabase/functions/_shared/ports.ts";

const ORIGIN = "https://academy.example.test";
const schema = z.strictObject({ name: z.string().min(2) });
let calls: string[];
let ports: Ports;

beforeEach(() => {
  calls = [];
  ports = {
    allowedOrigins: [ORIGIN],
    clientIp: () => "203.0.113.7",
    authenticate: vi.fn(async (token) => { calls.push("authenticate"); return token === "good" ? { userId: "user-1", level: "aal1", sessionId: "session-1" } : null; }),
    useSession: vi.fn(async () => true),
    needsTwoStep: vi.fn(async () => false),
    isPaused: vi.fn(async () => false),
    hasPermission: vi.fn(async () => { calls.push("permission"); return true; }),
    hitRateLimit: vi.fn(async (bucket) => { calls.push(bucket.startsWith("ip:") ? "ip-limit" : "user-limit"); return { allowed: true, retryAfterSeconds: 9 }; }),
    beginIdempotent: vi.fn(async () => { calls.push("begin"); return { outcome: "new" as const, response: null }; }),
    finishIdempotent: vi.fn(async () => { calls.push("finish"); }),
    recordAudit: vi.fn(async () => { calls.push("audit"); }),
    log: vi.fn(),
  };
});

type Config = ActionConfig<typeof schema>;
const service = vi.fn(async ({ input }: { input: { name: string } }): Promise<unknown> => { calls.push("service"); return { hello: input.name }; });
beforeEach(() => { service.mockClear(); });

function handler(overrides: Partial<Config> = {}) {
  return createHandler<typeof schema>({
    action: "test-action",
    access: { kind: "user", permission: "course.view", userLimit: { max: 5, windowSeconds: 60 } },
    ipLimit: { max: 10, windowSeconds: 60 },
    input: schema,
    service,
    ...overrides,
  }, ports);
}
function post(body: unknown = { v: 1, name: "Asha" }, headers: Record<string, string> = {}) {
  return new Request("https://api.example.test/test-action", {
    method: "POST",
    headers: { authorization: "Bearer good", origin: ORIGIN, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
async function errorOf(response: Response) {
  const body = await response.json();
  expect(body).toMatchObject({ ok: false, data: null });
  expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  return { status: response.status, ...body.error };
}

describe("maintenance", () => {
  beforeEach(() => { ports.isPaused = vi.fn(async (userId) => userId !== "user-1"); });
  const shut = { status: 503, code: "FEATURE_DISABLED" };

  it("stops visitors and people who do not work on the site, before anything runs", async () => {
    expect(await errorOf(await handler({ access: { kind: "public" } })(post()))).toMatchObject(shut);
    expect(await errorOf(await handler({ access: { kind: "optional" } })(post(undefined, { authorization: "Bearer bad" })))).toMatchObject(shut);
    ports.isPaused = async () => true;
    expect(await errorOf(await handler()(post()))).toMatchObject(shut);
    expect(service).not.toHaveBeenCalled();
  });

  it("lets staff, other services and the few open actions through", async () => {
    expect((await handler()(post())).status).toBe(200);
    expect((await handler({ access: { kind: "public" }, duringMaintenance: true })(post())).status).toBe(200);
    expect((await handler({ access: { kind: "webhook", verify: async () => true } })(post({ name: "Asha" }))).status).toBe(200);
  });
});

describe("order and responses", () => {
  it("runs the steps in the contract's order", async () => {
    const response = await handler({ idempotent: true })(post(undefined, { "idempotency-key": "key-00001" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, data: { hello: "Asha" }, error: null });
    expect(calls).toEqual(["ip-limit", "authenticate", "user-limit", "permission", "begin", "service", "finish"]);
  });

  it("answers a preflight without touching anything", async () => {
    const response = await handler()(new Request("https://api.example.test", { method: "OPTIONS", headers: { origin: ORIGIN } }));
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(calls).toEqual([]);
  });

  it("rejects an unknown website and gives it no CORS header", async () => {
    const response = await handler()(post(undefined, { origin: "https://evil.example.test" }));
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(await errorOf(response)).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(calls).toEqual([]);
  });

  it("returns 429 with Retry-After", async () => {
    ports.hitRateLimit = async () => ({ allowed: false, retryAfterSeconds: 9 });
    const response = await handler()(post());
    expect(response.headers.get("retry-after")).toBe("9");
    expect(await errorOf(response)).toMatchObject({ status: 429, code: "RATE_LIMITED" });
  });

  it("does not put the raw IP address in the rate-limit key", async () => {
    await handler()(post());
    expect(JSON.stringify(vi.mocked(ports.hitRateLimit).mock.calls)).not.toContain("203.0.113.7");
  });
});

describe("access", () => {
  it.each([["no token", ""], ["bad token", "Bearer bad"], ["wrong scheme", "Basic good"]])("rejects %s", async (_name, authorization) => {
    expect(await errorOf(await handler()(post(undefined, { authorization })))).toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    expect(service).not.toHaveBeenCalled();
  });

  it("refuses a session that was ended or timed out", async () => {
    ports.useSession = async () => false;
    const response = await handler()(post());
    expect(response.status).toBe(401);
    expect(service).not.toHaveBeenCalled();
  });

  it("asks for the second step before looking at rights", async () => {
    ports.needsTwoStep = async () => true;
    const response = await handler()(post());
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "MFA_REQUIRED" } });
    expect(service).not.toHaveBeenCalled();
    expect(calls).not.toContain("permission");
  });

  it("lets a two-step session through", async () => {
    ports.needsTwoStep = async () => true;
    ports.authenticate = async () => ({ userId: "user-1", level: "aal2", sessionId: "session-1" });
    expect((await handler()(post())).status).toBe(200);
  });

  it("rejects and audits a missing permission", async () => {
    ports.hasPermission = async () => false;
    expect(await errorOf(await handler()(post()))).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(service).not.toHaveBeenCalled();
    expect(ports.recordAudit).toHaveBeenCalledWith(expect.objectContaining({ actorId: "user-1", action: "test-action.failed", after: { code: "FORBIDDEN" } }));
  });

  it("checks a webhook signature against the exact body", async () => {
    const verify = vi.fn(async (_request: Request, raw: string) => raw === '{"name":"Asha"}');
    const run = handler({ access: { kind: "webhook", verify } });
    expect((await run(post('{"name":"Asha"}'))).status).toBe(200);
    expect(await errorOf(await run(post('{"name":"Asha" }')))).toMatchObject({ status: 401 });
    expect(service).toHaveBeenCalledTimes(1);
    expect(ports.authenticate).not.toHaveBeenCalled();
  });

  it("lets a public action skip sign-in", async () => {
    expect((await handler({ access: { kind: "public" } })(post(undefined, { authorization: "" }))).status).toBe(200);
  });

  it("refuses to build an idempotent action without a user", () => {
    expect(() => handler({ idempotent: true, access: { kind: "public" } })).toThrow();
  });
});

describe("input", () => {
  it.each([
    ["not JSON", "{", 400, "BAD_REQUEST"],
    ["missing version", { name: "Asha" }, 400, "BAD_REQUEST"],
    ["an array", [], 400, "BAD_REQUEST"],
    ["a short name", { v: 1, name: "A" }, 422, "VALIDATION_FAILED"],
    ["an unknown field", { v: 1, name: "Asha", role: "admin" }, 422, "VALIDATION_FAILED"],
    ["a huge body", { v: 1, name: "x".repeat(70_000) }, 400, "BAD_REQUEST"],
  ])("rejects %s", async (_name, body, status, code) => {
    expect(await errorOf(await handler()(post(body)))).toMatchObject({ status, code });
    expect(service).not.toHaveBeenCalled();
  });
});

describe("failures", () => {
  it("hides unexpected errors and logs no details", async () => {
    service.mockRejectedValueOnce(new Error("password=hunter2 at line 7"));
    const response = await handler()(post());
    const text = await response.clone().text();
    expect(text).not.toContain("hunter2");
    expect(await errorOf(response)).toMatchObject({ status: 500, code: "INTERNAL" });
    expect(JSON.stringify(vi.mocked(ports.log).mock.calls)).not.toContain("hunter2");
  });

  it("still answers when the audit write fails", async () => {
    ports.recordAudit = async () => { throw new Error("down"); };
    service.mockRejectedValueOnce(new AppError("INVALID_STATE", "Already done."));
    expect(await errorOf(await handler()(post()))).toMatchObject({ status: 409, code: "INVALID_STATE" });
  });
});

describe("idempotency", () => {
  const key = { "idempotency-key": "key-00001" };
  it("needs a valid key", async () => {
    expect(await errorOf(await handler({ idempotent: true })(post()))).toMatchObject({ status: 400 });
  });
  it("replays the saved answer without running again", async () => {
    ports.beginIdempotent = async () => ({ outcome: "replay", response: { data: { hello: "saved" } } });
    expect(await (await handler({ idempotent: true })(post(undefined, key))).json()).toMatchObject({ ok: true, data: { hello: "saved" } });
    expect(service).not.toHaveBeenCalled();
  });
  it("reports a conflict", async () => {
    ports.beginIdempotent = async () => ({ outcome: "conflict", response: null });
    expect(await errorOf(await handler({ idempotent: true })(post(undefined, key)))).toMatchObject({ status: 409, code: "IDEMPOTENCY_CONFLICT" });
  });
  it("frees the key after a failure", async () => {
    service.mockRejectedValueOnce(new AppError("PROVIDER_ERROR", "Try later."));
    await handler({ idempotent: true })(post(undefined, key));
    expect(ports.finishIdempotent).toHaveBeenCalledWith("user-1", "test-action", "key-00001", null);
  });
  it.each([
    ["success", async () => ({ hello: "Asha" }), 200],
    ["the original error", async () => { throw new AppError("PROVIDER_ERROR", "Try later."); }, 502],
  ])("still reports %s when the key cannot be saved", async (_name, result, status) => {
    ports.finishIdempotent = async () => { throw new Error("down"); };
    service.mockImplementationOnce(result);
    expect((await handler({ idempotent: true })(post(undefined, key))).status).toBe(status);
    expect(ports.log).toHaveBeenCalled();
  });
});

it("an open action can limit visitors by address and named people by person", async () => {
  const limits = { visitor: { max: 5, windowSeconds: 60 }, user: { max: 9, windowSeconds: 60 } };
  const open = handler({ access: { kind: "optional", limits } });
  await open(post());
  await open(post(undefined, { authorization: "Bearer other" }));
  const calls = vi.mocked(ports.hitRateLimit).mock.calls;
  expect(calls[1]).toEqual(["user:test-action:user-1", 9, 60]);
  expect(calls[3]).toEqual([expect.stringMatching(/^ip:test-action:visitor:/), 5, 60]);
});
