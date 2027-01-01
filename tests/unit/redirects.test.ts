import { describe, expect, it } from "vitest";
import { newRedirectSchema } from "@/features/traffic/schemas/redirects";

const good = { from: "/courses/old-name", to: "/courses/new-name", code: "302", reason: "The course was renamed" };
const problem = (change: object) => newRedirectSchema.safeParse({ ...good, ...change }).error?.issues[0]?.message ?? null;

describe("the moved page form", () => {
  it("accepts addresses on this site", () => {
    expect(problem({})).toBeNull();
    expect(problem({ to: "/" })).toBeNull();
  });
  it.each([
    [{ from: "/about" }, "redirects.error.inUse"], [{ from: "/" }, "redirects.error.inUse"],
    [{ to: "https://evil.example" }, "redirects.error.address"], [{ to: "//evil.example" }, "redirects.error.address"], [{ to: "/a?b=c" }, "redirects.error.address"],
    [{ from: "courses/x" }, "redirects.error.address"], [{ to: "/courses/old-name" }, "redirects.error.same"], [{ reason: "short" }, "access.error.reasonShort"],
  ])("explains %j", (change, message) => { expect(problem(change)).toBe(message); });
});
