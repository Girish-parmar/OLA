import { describe, expect, it } from "vitest";
import { EMPTY_FORM, reviewProblem, toComments } from "../../src/features/authoring/schemas/review";

const checked = { quality: true, copyright: true, pricing: true };

describe("a review", () => {
  it("needs all three checks to approve", () => {
    expect(reviewProblem("approved", EMPTY_FORM)).toBe("checklist");
    expect(reviewProblem("approved", { ...EMPTY_FORM, checklist: { ...checked, pricing: false } })).toBe("checklist");
    expect(reviewProblem("approved", { ...EMPTY_FORM, checklist: checked })).toBeNull();
  });

  it("needs a comment to ask for changes, on a lesson or on the course", () => {
    expect(reviewProblem("changes_requested", { ...EMPTY_FORM, checklist: checked })).toBe("comments");
    expect(reviewProblem("changes_requested", { ...EMPTY_FORM, general: "   ", lessons: { a: " " } })).toBe("comments");
    expect(reviewProblem("changes_requested", { ...EMPTY_FORM, general: "Add a summary." })).toBeNull();
    expect(reviewProblem("changes_requested", { ...EMPTY_FORM, lessons: { a: "Too short a lesson." } })).toBeNull();
  });

  it("keeps every comment between 5 and 1,000 characters", () => {
    for (const [text, answer] of [["Four", "short"], ["Fives", null], ["x".repeat(1000), null], ["x".repeat(1001), "short"]] as const) {
      expect(reviewProblem("changes_requested", { ...EMPTY_FORM, general: text })).toBe(answer);
    }
  });

  it("sends trimmed comments and leaves out empty ones", () => {
    expect(toComments({ ...EMPTY_FORM, general: " All of it ", lessons: { a: " Say more ", b: "" } })).toEqual([{ lessonId: "a", text: "Say more" }, { text: "All of it" }]);
  });
});
