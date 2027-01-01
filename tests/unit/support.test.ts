import { describe, expect, it } from "vitest";
import { canReply, detailsSchema, NEXT, ticketSchema, validReply } from "../../src/features/support/schemas/ticket";

const ticket = { category: "payment", body: "I paid but the course is closed.", name: "Made Up", email: "made@example.test" };

describe("a message to support", () => {
  it("takes a complete form, with a name and email only for visitors", () => {
    expect(ticketSchema(true).safeParse(ticket).success).toBe(true);
    expect(ticketSchema(false).parse(ticket)).toEqual({ category: ticket.category, body: ticket.body });
  });
  it.each([["category", ""], ["body", "x".repeat(19)], ["body", ` ${"x".repeat(19)} `], ["body", "x".repeat(5001)], ["name", "A"], ["email", "nobody"]])("refuses %s: %s", (field, value) => {
    expect(ticketSchema(true).safeParse({ ...ticket, [field]: value }).error?.issues[0]?.path).toEqual([field]);
  });
  it.each([["x", false], ["ok", true], ["  x  ", false], ["x".repeat(5001), false]])("a reply of '%s' is allowed: %s", (text, valid) => expect(validReply(text)).toBe(valid));
});

describe("replying and opening again", () => {
  const now = Date.parse("2027-01-10T00:00:00Z");
  it.each([
    ["in_progress", null, true], ["waiting_user", null, true],
    ["resolved", "2027-01-03T00:00:01Z", true], ["closed", "2027-01-03T00:00:01Z", true], ["resolved", "2027-01-03T00:00:00Z", false], ["closed", null, false],
  ] as const)("%s, resolved at %s: %s", (status, resolvedAt, allowed) => expect(canReply(status, resolvedAt, 7, now)).toBe(allowed));
  it("staff are never offered to open a resolved ticket again", () => expect([...NEXT.resolved, ...NEXT.closed]).not.toContain("in_progress"));
});

it("a grievance officer may leave contact fields empty, and may be missing", () => {
  const details = { acknowledgeHours: 24, resolveDays: 7, reopenDays: 7 };
  expect(detailsSchema.parse({ ...details, officer: null }).officer).toBeNull();
  expect(detailsSchema.parse({ ...details, officer: { name: "Made Up" } }).officer).toEqual({ name: "Made Up", email: "", phone: "", address: "" });
});
