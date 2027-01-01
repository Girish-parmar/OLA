import { describe, expect, it } from "vitest";
import { courseSlug, fromIndia, incidentSchema, localIndia, policySchema, policyStates, type PolicyVersion } from "../../src/features/legal/schemas/staff";

describe("the course named in a report", () => {
  it.each([
    ["https://site.test/courses/blue-paint", "blue-paint"], ["https://site.test/learn/blue-paint/lesson/1?x=1", "blue-paint"],
    ["https://other.test/courses/blue-paint", null], ["https://site.test/courses/", null], ["https://site.test/courses/a%22b", null],
    ["javascript:alert(1)", null], ["nothing", null],
  ])("%s", (url, slug) => expect(courseSlug(url, "https://site.test")).toBe(slug));
});

it("shows which version is in force, waiting or replaced", () => {
  const version = (number: number, published: boolean, from: string | null): PolicyVersion =>
    ({ id: String(number), kind: "terms", version: number, body: "", is_material: true, effective_at: from, published_at: published ? "2027-01-01T00:00:00Z" : null });
  const states = policyStates([version(4, false, null), version(3, true, "2027-02-01T00:00:00Z"), version(2, true, "2027-01-02T00:00:00Z"), version(1, true, "2027-01-01T00:00:00Z")], "2027-01-10T00:00:00Z");
  expect(Object.fromEntries(states)).toEqual({ 4: "draft", 3: "scheduled", 2: "current", 1: "past" });
});

it("a policy cannot start in the past", () => {
  const policy = { body: "Made-up text for a test.", material: true };
  expect(policySchema.safeParse({ ...policy, startDate: "" }).success).toBe(true);
  expect(policySchema.safeParse({ ...policy, startDate: "2020-01-01" }).success).toBe(false);
});

it("incident times are India times, and never in the future", () => {
  expect(new Date(fromIndia("2027-01-01T05:30")).toISOString()).toBe("2027-01-01T00:00:00.000Z");
  expect(localIndia("2027-01-01T00:00:00Z")).toBe("2027-01-01T05:30");
  const incident = { title: "Lost laptop", severity: "high", status: "open", details: "A made-up incident.", checklist: { contained: false, logs_kept: false, cert_in: false, people_told: false }, note: "" };
  expect(incidentSchema.safeParse({ ...incident, detectedAt: localIndia(new Date(Date.now() - 60_000).toISOString()) }).success).toBe(true);
  expect(incidentSchema.safeParse({ ...incident, detectedAt: localIndia(new Date(Date.now() + 600_000).toISOString()) }).success).toBe(false);
});
