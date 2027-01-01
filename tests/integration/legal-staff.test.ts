import { afterAll, describe, expect, it } from "vitest";
import { createDataRequest, reportContent } from "../../supabase/functions/_shared/legal-actions.ts";
import { decideDataRequest, decideReport, publishPolicy, saveIncident, savePolicy } from "../../supabase/functions/_shared/legal-staff-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, signedInUser, testPorts } from "./local";

const handlers = {
  report: createHandler(reportContent(admin), testPorts()), request: createHandler(createDataRequest(admin), testPorts()),
  save: createHandler(savePolicy(admin), testPorts()), publish: createHandler(publishPolicy(admin), testPorts()),
  decideReport: createHandler(decideReport(admin), testPorts()), decideRequest: createHandler(decideDataRequest(admin), testPorts()),
  incident: createHandler(saveIncident(admin), testPorts()),
};
async function call(action: keyof typeof handlers, token: string | null, input: object) {
  const response = await handlers[action](new Request("http://local.test", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ v: 1, ...input }) }));
  const body = await response.json() as { data: Record<string, unknown>; error: { code: string } | null };
  return { code: body.error?.code ?? null, data: body.data };
}
const clean: (() => Promise<void>)[] = [];
afterAll(async () => { for (const step of clean) await step(); });
async function staff() {
  const [boss, learner] = await Promise.all([person("admin"), signedInUser()]);
  clean.push(boss.removeRole);
  return { boss, learner };
}
const log = async (id: unknown, action: string) => (await admin.from("audit_logs").select("actor_id, after").eq("entity_id", id as string).eq("action", action)).data!;
const reason = "Checked with the owner.";

describe("staff legal actions", () => {
  it("a policy is drafted, changed, published for a later day and then fixed", async () => {
    const { boss, learner } = await staff();
    const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now() + 86_400_000);
    const draft = { kind: "cookies", body: "Made-up text about cookies, for a test only.", material: false, startDate: tomorrow };
    expect((await call("save", learner.token, draft)).code).toBe("FORBIDDEN");
    expect((await call("save", boss.token, { ...draft, body: "Short" })).code).toBe("VALIDATION_FAILED");
    expect((await call("save", boss.token, { ...draft, startDate: "2020-01-01" })).code).toBe("VALIDATION_FAILED");
    const made = await call("save", boss.token, draft);
    expect(made.code).toBeNull();
    const { policyId } = made.data;
    expect((await call("save", boss.token, draft)).code).toBe("INVALID_STATE"); // one draft at a time
    expect((await learner.client.from("policies").select("id").eq("id", policyId as string)).data).toEqual([]);
    expect((await call("save", boss.token, { ...draft, policyId, body: "The second attempt at the made-up text." })).code).toBeNull();
    expect((await call("publish", learner.token, { policyId })).code).toBe("FORBIDDEN");
    const published = await call("publish", boss.token, { policyId });
    expect(new Date(published.data.effectiveAt as string).toISOString()).toBe(new Date(`${tomorrow}T00:00:00+05:30`).toISOString());
    expect((await call("save", boss.token, { ...draft, policyId })).code).toBe("INVALID_STATE");
    expect((await call("publish", boss.token, { policyId })).code).toBe("INVALID_STATE");
    expect(await log(policyId, "publish-policy")).toHaveLength(1);
  });

  it("two people deciding one report: the first wins, with the reason logged", async () => {
    const { boss, learner } = await staff();
    const sent = await call("report", null, { category: "copyright", url: "https://example.test/page", details: "My drawing is used without asking.", name: "Made Up", email: "made@example.test" });
    const { data: report } = await boss.client.from("takedown_reports").select("id").eq("reference", sent.data.reference as string).single();
    const decision = { reportId: report!.id, decision: "removed", reason };
    expect((await call("decideReport", learner.token, decision)).code).toBe("FORBIDDEN");
    expect((await call("decideReport", boss.token, { ...decision, reason: "no" })).code).toBe("VALIDATION_FAILED");
    const both = await Promise.all([call("decideReport", boss.token, decision), call("decideReport", boss.token, { ...decision, decision: "rejected" })]);
    expect(both.map(({ code }) => code).sort()).toEqual(["INVALID_STATE", null].sort());
    expect(await log(report!.id, "decide-report")).toEqual([{ actor_id: boss.id, after: expect.objectContaining({ reason }) }]);
    const jobs = await admin.from("jobs").select("kind").eq("payload->>reportId", report!.id).eq("kind", "notify_report_decided");
    expect(jobs.data).toHaveLength(1);
  });

  it("a data request is worked on, finished, and then closed for good", async () => {
    const { boss, learner } = await staff();
    const { data } = await call("request", learner.token, { kind: "access" });
    const { data: row } = await boss.client.from("data_requests").select("id").eq("user_id", learner.id).single();
    expect(data).toBeTruthy();
    const decide = (token: string, decision: string) => call("decideRequest", token, { requestId: row!.id, decision, reason });
    expect((await decide(learner.token, "completed")).code).toBe("FORBIDDEN");
    expect((await decide(boss.token, "in_progress")).code).toBeNull();
    expect((await decide(boss.token, "completed")).code).toBeNull();
    expect((await decide(boss.token, "rejected")).code).toBe("INVALID_STATE");
    expect((await learner.client.from("data_requests").select("status")).data).toEqual([{ status: "completed" }]);
    expect((await learner.client.rpc("legal_history", { p_entity: "data_requests", p_id: row!.id })).data).toEqual([]);
  });

  it("an incident keeps its clock and every note", async () => {
    const { boss, learner } = await staff();
    const found = new Date(Date.now() - 3_600_000).toISOString();
    const incident = { title: "Lost laptop", severity: "high", status: "open", detectedAt: found, details: "A made-up incident for a test.", checklist: { contained: false, logs_kept: true, cert_in: false, people_told: false }, note: "Called the team." };
    expect((await call("incident", learner.token, incident)).code).toBe("FORBIDDEN");
    expect((await call("incident", boss.token, { ...incident, checklist: {} })).code).toBe("VALIDATION_FAILED");
    const { incidentId } = (await call("incident", boss.token, incident)).data;
    expect((await call("incident", boss.token, { ...incident, incidentId, status: "contained", detectedAt: new Date().toISOString(), note: "Wiped it." })).code).toBeNull();
    const { data } = await boss.client.from("incidents").select("status, detected_at, report_due_at, timeline").eq("id", incidentId as string).single();
    expect(data).toMatchObject({ status: "contained", timeline: [{ text: "Called the team.", by: boss.id }, { text: "Wiped it." }] });
    expect(new Date(data!.detected_at).toISOString()).toBe(found);
    expect(Date.parse(data!.report_due_at) - Date.parse(found)).toBe(6 * 3_600_000);
    expect((await learner.client.from("incidents").select("id")).data).toEqual([]);
    expect(await log(incidentId, "save-incident")).toHaveLength(2);
  });
});
