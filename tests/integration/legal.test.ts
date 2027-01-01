import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { acceptPolicy, createDataRequest, exportConsents, reportContent, setConsent } from "../../supabase/functions/_shared/legal-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, signedInUser, testPorts, visitor } from "./local";

const handlers = {
  accept: createHandler(acceptPolicy(admin), testPorts()), consent: createHandler(setConsent(admin), testPorts()),
  request: createHandler(createDataRequest(admin), testPorts()), export: createHandler(exportConsents(admin), testPorts()),
  report: createHandler(reportContent(admin), testPorts()),
};
async function call(action: keyof typeof handlers, token: string | null, input: object, handle = handlers[action]) {
  const response = await handle(new Request("http://local.test", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ v: 1, ...input }) }));
  const body = await response.json() as { data: Record<string, unknown>; error: { code: string } | null };
  return { code: body.error?.code ?? null, data: body.data };
}
const clean: (() => Promise<void>)[] = [];
afterAll(async () => { for (const step of clean) await step(); });

const report = { category: "intimate_imagery", url: "https://example.test/page", details: "An image of me is shown without consent.", name: "Made Up", email: "Made.Up@Example.test" };

describe("legal actions", () => {
  it("a person accepts, consents, withdraws and exports the whole history", async () => {
    const user = await signedInUser();
    const policies = await user.client.rpc("current_policies");
    const terms = (policies.data as { id: string; kind: string; must_accept: boolean }[]).find((policy) => policy.kind === "terms")!;
    expect(terms.must_accept).toBe(true);
    expect((await call("accept", null, { policyId: terms.id })).code).toBe("UNAUTHENTICATED");
    expect((await call("accept", user.token, { policyId: randomUUID() })).code).toBe("NOT_FOUND");
    const first = await call("accept", user.token, { policyId: terms.id });
    expect(first.code).toBeNull();
    expect((await call("accept", user.token, { policyId: terms.id })).data).toEqual(first.data); // the first record stays

    expect((await call("consent", user.token, { purpose: "everything", granted: true })).code).toBe("VALIDATION_FAILED");
    expect((await user.client.from("consents").select("id")).data).toEqual([]); // nothing is given by default
    for (const granted of [true, false, true]) expect((await call("consent", user.token, { purpose: "marketing_email", granted })).code).toBeNull();

    const { data } = await call("export", user.token, {});
    expect(data).toMatchObject({ userId: user.id, policies: [{ kind: "terms", version: 1 }] });
    const consents = data.consents as { withdrawnAt: string | null }[];
    expect(consents.map((row) => row.withdrawnAt !== null)).toEqual([true, false]);
    const direct = await user.client.from("consents").update({ withdrawn_at: null }).eq("user_id", user.id);
    expect(direct.error?.code).toBe("42501");
  });

  it("only consent.export opens someone else's history, and that is logged", async () => {
    const [user, staff, owner] = await Promise.all([signedInUser(), person("admin"), person("super_admin")]);
    clean.push(staff.removeRole, owner.removeRole);
    expect((await call("export", user.token, { userId: staff.id })).code).toBe("FORBIDDEN");
    expect((await call("export", staff.token, { userId: user.id })).code).toBe("FORBIDDEN");
    expect((await call("export", owner.token, { userId: user.id })).data).toMatchObject({ userId: user.id });
    expect((await call("export", owner.token, { userId: randomUUID() })).code).toBe("NOT_FOUND");
    const log = await admin.from("audit_logs").select("actor_id").eq("entity_id", user.id).eq("action", "export-consents");
    expect(log.data).toEqual([{ actor_id: owner.id }]);
  });

  it("one open data request of each kind, seen by its owner only", async () => {
    const [user, other] = await Promise.all([signedInUser(), signedInUser()]);
    expect((await call("request", user.token, { kind: "correct" })).code).toBe("VALIDATION_FAILED");
    const made = await Promise.all([call("request", user.token, { kind: "access" }), call("request", user.token, { kind: "access" })]);
    expect(made.map(({ code }) => code).sort()).toEqual(["INVALID_STATE", null].sort());
    expect((await call("request", user.token, { kind: "correct", details: "My name is misspelt." })).code).toBeNull();
    expect((await user.client.from("data_requests").select("id")).data).toHaveLength(2);
    expect((await other.client.from("data_requests").select("id").eq("user_id", user.id)).data).toEqual([]);
  });

  it("anyone can report content; the clock starts, staff are told and no one else can read it", async () => {
    const before = Date.now();
    for (const wrong of [{ url: "javascript:alert(1)" }, { details: "Short" }, { email: "nobody" }, { category: "other" }, { status: "removed" }]) {
      expect((await call("report", null, { ...report, ...wrong })).code).toBe("VALIDATION_FAILED");
    }
    const sent = await call("report", null, report);
    expect(sent.data.reference).toMatch(/^OLA-R-\d{6}$/);
    expect(Math.abs(new Date(sent.data.dueAt as string).getTime() - before - 2 * 3_600_000)).toBeLessThan(30_000);
    const staff = await person("admin");
    clean.push(staff.removeRole);
    const seen = await staff.client.from("takedown_reports").select("id, contact_email").eq("reference", sent.data.reference as string).single();
    expect(seen.data?.contact_email).toBe("made.up@example.test");
    const job = await admin.from("jobs").select("kind").eq("payload->>reportId", seen.data!.id);
    expect(job.data).toEqual([{ kind: "notify_content_report" }]);
    expect((await visitor().from("takedown_reports").select("id")).error?.code).toBe("42501");
    const learner = await signedInUser();
    expect((await learner.client.from("takedown_reports").select("id")).data).toEqual([]);
  });

  it("stops the sixth report in an hour from one address", async () => {
    const real = testPorts();
    const address = randomUUID();
    const handle = createHandler(reportContent(admin), { ...real, hitRateLimit: (_bucket, max, seconds) => real.hitRateLimit(`test:${address}`, max, seconds) });
    const codes: (string | null)[] = [];
    for (let i = 0; i < 6; i += 1) codes.push((await call("report", null, report, handle)).code);
    expect(codes).toEqual([null, null, null, null, null, "RATE_LIMITED"]);
  });
});
