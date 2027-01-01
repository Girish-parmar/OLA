import { expect, it } from "vitest";
import { readCode } from "@/lib/certificate-code";

it("reads a code however it is typed", () => {
  for (const typed of ["7K2QF-01AB1-XYZ23-45678", "7k2qf 01ab1 xyz23 45678", "7K2QFO1ABLXYZ2345678", " 7k2qf-oiabi-xyz23-45678 "]) expect(readCode(typed), typed).toBe("7K2QF-01AB1-XYZ23-45678");
});
it("refuses anything else", () => {
  for (const typed of ["", "7K2QF", "7K2QF-01AB1-XYZ23-4567U", "7K2QF-01AB1-XYZ23-456789", "../../admin"]) expect(readCode(typed), typed).toBeNull();
});
