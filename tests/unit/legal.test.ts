import { describe, expect, it } from "vitest";
import { reportSchema, requestSchema, textBlocks } from "../../src/features/legal/schemas/legal";

const report = { category: "copyright", url: "https://example.test/a", details: "My picture is used here without asking.", name: "Made Up", email: "a@example.test" };

describe("a content report", () => {
  it("takes a complete form", () => expect(reportSchema.safeParse(report).success).toBe(true));
  it.each([
    ["category", ""], ["url", "javascript:alert(1)"], ["url", "example.test"], ["details", "Too short"], ["details", "x".repeat(5001)],
    ["name", "A"], ["email", "nobody"],
  ])("refuses %s: %s", (field, value) => {
    const result = reportSchema.safeParse({ ...report, [field]: value.slice(0, 5001) });
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });
});

describe("a data request", () => {
  it.each([["access", "", true], ["erase", "", true], ["erase", "short", false], ["correct", "", false], ["nominate", "", false], ["correct", "My name is misspelt", true]])("%s with details '%s': %s", (kind, details, valid) => {
    expect(requestSchema.safeParse({ kind, details }).success).toBe(valid);
  });
});

it("policy text becomes headings and paragraphs, never HTML", () => {
  expect(textBlocks("Hello\nthere\n\n## Title\n\n<b>x</b>\n\n\n")).toEqual([{ heading: false, text: "Hello\nthere" }, { heading: true, text: "Title" }, { heading: false, text: "<b>x</b>" }]);
});
