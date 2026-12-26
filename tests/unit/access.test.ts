import { describe, expect, it } from "vitest";
import { z } from "zod";
import { assignSchema, endOfDayInIndia, todayInIndia } from "@/features/access/schemas/access";
import { callDatabase } from "../../supabase/functions/_shared/database.ts";

describe("role end date", () => {
  it("uses the day in India, not in UTC", () => {
    expect(todayInIndia(new Date("2026-12-26T18:29:00Z"))).toBe("2026-12-26");
    expect(todayInIndia(new Date("2026-12-26T18:31:00Z"))).toBe("2026-12-27");
    expect(endOfDayInIndia("2026-12-26")).toBe("2026-12-26T18:29:59.000Z");
  });

  it.each([["", true], [todayInIndia(), true], ["2020-01-01", false], ["2026-02-30", false], ["soon", false]])("%s", (endDate, valid) => {
    expect(assignSchema.safeParse({ roleId: z.uuid().parse("00000000-0000-4000-8000-000000000001"), endDate, reason: "Joins the team" }).success).toBe(valid);
  });
});

describe("database errors", () => {
  const failing = (code: string, message: string) =>
    callDatabase({ rpc: async () => ({ data: null, error: { code, message } }) } as unknown as Parameters<typeof callDatabase>[0], "f", {});

  it("shows only messages written for the user", async () => {
    await expect(failing("P0001", "FORBIDDEN: Not allowed.")).rejects.toMatchObject({ name: "AppError", code: "FORBIDDEN", message: "Not allowed." });
    for (const [code, message] of [["23505", "FORBIDDEN: secret detail"], ["P0001", "secret detail"], ["P0001", "TOSTRING: secret detail"]] as const) {
      await expect(failing(code, message)).rejects.toMatchObject({ name: "Error", message: `Database function f failed (${code})` });
    }
  });
});
