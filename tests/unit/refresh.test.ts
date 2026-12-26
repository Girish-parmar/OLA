import { describe, expect, it } from "vitest";
import { isValidRefresh } from "@/lib/refresh-signature";
import { signRefresh } from "../../supabase/functions/_shared/refresh.ts";

const secret = "s".repeat(32);
const now = 1_800_000_000;

describe("refresh signature", () => {
  it.each([["now", 0, true], ["5 minutes old", 300, true], ["older", 301, false], ["1 minute ahead", -60, true], ["further ahead", -61, false]])("%s", async (_name, age, valid) => {
    const timestamp = now - age;
    expect(isValidRefresh(secret, String(timestamp), await signRefresh(secret, timestamp), now)).toBe(valid);
  });

  it("refuses a wrong secret, a moved timestamp and broken values", async () => {
    const good = await signRefresh(secret, now);
    expect(isValidRefresh("t".repeat(32), String(now), good, now)).toBe(false);
    expect(isValidRefresh(secret, String(now - 1), good, now)).toBe(false);
    for (const signature of [null, "", "zz", good.slice(1), `${good}00`]) expect(isValidRefresh(secret, String(now), signature, now)).toBe(false);
    for (const timestamp of [null, "", "abc", "-1", "1e9"]) expect(isValidRefresh(secret, timestamp, good, now)).toBe(false);
  });
});
