import { describe, expect, it } from "vitest";
import { type Draft, moveLesson, moveSection, problem, toInput, withIds } from "../../src/features/authoring/schemas/builder";

const lesson = (key: string) => ({ key, title: `Lesson ${key}`, type: "article" as const, isPreview: false, required: true, body: "Text" });
const draft = (): Draft => ({
  title: "A course", subtitle: "", description: "", categoryId: "", level: "all_levels", language: "en", outcomes: " one \n\n two ", prerequisites: "",
  price: "499.50", validity: "", sections: [{ key: "s1", title: "One", lessons: [lesson("a"), lesson("b")] }, { key: "s2", title: "Two", lessons: [] }],
});
const keys = (value: Draft) => value.sections.map((section) => `${section.key}:${section.lessons.map((item) => item.key).join("")}`);

describe("course draft", () => {
  it("is sent with the price in paise and tidy lines", () => {
    expect(toInput(draft(), null)).toMatchObject({ pricePaise: 49950, validityDays: null, categoryId: null, subtitle: null, outcomes: ["one", "two"] });
    expect(toInput({ ...draft(), price: "0.29" }, "c")).toMatchObject({ courseId: "c", pricePaise: 29 });
  });

  it("says what stops a save", () => {
    expect(problem(draft())).toBeNull();
    expect(problem({ ...draft(), title: "x" })).toBe("title");
    expect(problem({ ...draft(), sections: [{ key: "s", title: "", lessons: [] }] })).toBe("names");
    for (const price of ["-1", "0.5", "12.345", "abc"]) expect(problem({ ...draft(), price })).toBe("price");
    for (const validity of ["0", "3651", "1.5"]) expect(problem({ ...draft(), validity })).toBe("validity");
  });

  it("moves lessons and sections, and stays put at the ends", () => {
    expect(keys(moveLesson(draft(), "b", 0, 0))).toEqual(["s1:ba", "s2:"]);
    expect(keys(moveLesson(draft(), "a", 1, 0))).toEqual(["s1:b", "s2:a"]);
    expect(keys(moveSection(draft(), 0, 1))).toEqual(["s2:", "s1:ab"]);
    const start = draft();
    expect(moveSection(start, 0, -1)).toBe(start);
    expect(moveLesson(start, "a", 2, 0)).toBe(start);
    expect(moveLesson(start, "a", 1, 5)).toBe(start);
  });

  it("keeps the server's ids even when things moved while saving", () => {
    const sent = draft();
    const saved = { courseId: "c", versionId: "v", versionNo: 1, status: "draft", sections: [{ id: "S1", lessons: [{ id: "A" }, { id: "B" }] }, { id: "S2", lessons: [] }] };
    const now = withIds(moveLesson(sent, "a", 1, 0), sent, saved);
    expect(now.sections.map((section) => [section.id, section.lessons.map((item) => item.id)])).toEqual([["S1", ["B"]], ["S2", ["A"]]]);
    expect(withIds(now, now, { ...saved, sections: [{ id: "S1", lessons: [{ id: "B" }] }, { id: "S2", lessons: [{ id: "A" }] }] })).toBe(now);
  });
});
