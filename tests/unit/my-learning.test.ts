import { describe, expect, it } from "vitest";
import { addressSchema, nameSchema } from "@/features/identity/schemas/identity";
import { type MyCourse, splitCourses } from "@/features/learning/schemas/my-learning";
import { LEARNER_MENU, ROUTES } from "@/lib/routes";

const course = (id: string, more: Partial<MyCourse> = {}): MyCourse => ({ id, slug: id, title: id, access: "open", endsAt: null, started: true, percent: 10, lesson: { id: "l", title: "L" }, certificate: null, ...more });

describe("the course to go on with", () => {
  it("is the last used one that is not finished", () => {
    const { first, others } = splitCourses([course("done", { percent: 100 }), course("b"), course("c")]);
    expect(first?.id).toBe("b");
    expect(others.map(({ id }) => id)).toEqual(["done", "c"]);
  });
  it("is a finished one when nothing else is left", () => { expect(splitCourses([course("done", { percent: 100 })]).first?.id).toBe("done"); });
  it("is never one that cannot be opened", () => {
    expect(splitCourses([course("a", { access: "ended", lesson: null }), course("b", { access: "closed", lesson: null }), course("c", { lesson: null })])).toEqual({ first: undefined, others: [] });
  });
  it("leaves at most 3 others", () => { expect(splitCourses(["a", "b", "c", "d", "e"].map((id) => course(id))).others).toHaveLength(3); });
});
it.each([["Asha Rao", true], ["  Asha  ", true], ["A", false], ["   ", false], ["A\nB", false], ["x".repeat(121), false], ["आशा राव", true]])("the name %j: %s", (name, ok) => {
  expect(nameSchema.safeParse({ name }).success).toBe(ok);
});
it("every page of the learner's menu needs a sign-in", () => { for (const path of LEARNER_MENU) expect(ROUTES[path]).toMatchObject({ signedIn: true }); });
it.each([["ravi-kumar", true], ["r2", true], ["r", false], ["Ravi", false], ["ravi--kumar", false], ["-ravi", false], ["ravi kumar", false], ["a/b", false]])("the page address %j: %s", (address, ok) => {
  expect(addressSchema.safeParse({ address }).success).toBe(ok);
});
