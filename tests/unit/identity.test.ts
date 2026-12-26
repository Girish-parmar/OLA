import { describe, expect, it } from "vitest";
import { latestAdultBirthDate, signUpSchema } from "@/features/identity/schemas/identity";

describe("18th birthday", () => {
  it.each([
    ["2026-12-26T10:00:00Z", "2008-12-26"],
    ["2026-12-26T19:00:00Z", "2008-12-27"],
    ["2028-02-29T10:00:00Z", "2010-02-28"],
  ])("at %s the latest adult date is %s", (now, date) => {
    expect(latestAdultBirthDate(new Date(now))).toBe(date);
  });

  it.each([["1990-01-01", true], [latestAdultBirthDate(), true], ["2020-01-01", false], ["1899-12-31", false], ["2000-02-30", false], ["", false]])("%s", (dob, valid) => {
    expect(signUpSchema.safeParse({ email: "a@example.test", password: "long-enough-pw", dob }).success).toBe(valid);
  });

  it("limits the password", () => {
    for (const [password, valid] of [["x".repeat(9), false], ["x".repeat(10), true], ["x".repeat(73), false]] as const) {
      expect(signUpSchema.safeParse({ email: "a@example.test", password, dob: "1990-01-01" }).success).toBe(valid);
    }
  });
});
