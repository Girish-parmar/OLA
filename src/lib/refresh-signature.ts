import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SECONDS = 5 * 60;
const MAX_AHEAD_SECONDS = 60;

/** Checks a request signed by supabase/functions/_shared/refresh.ts. */
export function isValidRefresh(secret: string, timestamp: string | null, signature: string | null, nowSeconds: number): boolean {
  if (!timestamp || !/^\d{1,12}$/.test(timestamp) || !signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const age = nowSeconds - Number(timestamp);
  if (age > MAX_AGE_SECONDS || age < -MAX_AHEAD_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`refresh:${timestamp}`).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}
