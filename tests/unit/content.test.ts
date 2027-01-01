import { describe, expect, it } from "vitest";
import { type Answers, NO_ANSWERS, toDeclarations, wordsToCheck } from "../../src/features/authoring/schemas/content";

const full: Answers = { topic: "none", usesAi: "no", prices: "", priceDataUntil: "", rights: true, claims: true };

describe("the creator's answers", () => {
  it("nothing is answered in advance, and every question is required", () => {
    expect(toDeclarations(NO_ANSWERS)).toBeNull();
    for (const empty of [{ topic: "" }, { usesAi: "" }, { rights: false }, { claims: false }, { topic: "finance" }, { topic: "finance", prices: "yes" }] as Partial<Answers>[]) {
      expect(toDeclarations({ ...full, ...empty })).toBeNull();
    }
  });
  it("sends a price date only for finance with prices", () => {
    expect(toDeclarations(full)).toEqual({ topic: "none", usesAi: false, priceDataUntil: null, copyrightDeclared: true, claimsDeclared: true });
    const dated: Answers = { ...full, topic: "finance", prices: "yes", priceDataUntil: "2026-06-30" };
    expect(toDeclarations(dated)?.priceDataUntil).toBe("2026-06-30");
    expect(toDeclarations({ ...dated, prices: "no" })?.priceDataUntil).toBeNull();
    expect(toDeclarations({ ...dated, topic: "law" })?.priceDataUntil).toBeNull();
  });
});

describe("words to look at twice", () => {
  const words = (text: string, topic: "none" | "finance" = "finance") => wordsToCheck([{ place: "Title", text }], topic).map(({ word }) => word);
  it.each([["Guaranteed job, 100% success", ["guaranteed", "100%"]], ["A risk-free sure shot", ["risk-free", "sure shot"]], ["Last chance: limited seats", ["last chance", "limited seats"]],
    ["UGC approved certificate", ["ugc approved"]], ["Buy now! Target price inside", ["buy now", "target price"]], ["Learn to draw a guard tower", []]])("%s", (text, expected) => {
    expect(words(text)).toEqual(expected);
  });
  it("names a likely topic only when none was tagged, and each word once", () => {
    expect(words("Trading stocks and trading again", "none")).toEqual(["trading", "stocks"]);
    expect(words("Trading stocks")).toEqual([]);
    expect(wordsToCheck([{ place: "Title", text: null }], "none")).toEqual([]);
  });
});
