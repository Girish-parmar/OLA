import { randomUUID } from "node:crypto";
import { revalidateTag } from "next/cache";
import { CATALOGUE_TAG } from "@/features/catalogue/services/catalogue";
import { isValidRefresh } from "@/lib/refresh-signature";

/** Clears cached course data at once. Called by our own Edge Functions after a course changes. */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET ?? "";
  if (secret.length < 32) return answer(503, { code: "FEATURE_DISABLED", message: "Refresh is not set up." });

  const { headers } = request;
  if (!isValidRefresh(secret, headers.get("x-refresh-timestamp"), headers.get("x-refresh-signature"), Date.now() / 1000)) {
    return answer(401, { code: "UNAUTHENTICATED", message: "Invalid signature." });
  }
  // Expire now rather than serve old data once more: an unpublished course must disappear.
  revalidateTag(CATALOGUE_TAG, { expire: 0 });
  return answer(200, null);
}

function answer(status: number, error: { code: string; message: string } | null) {
  return Response.json(
    { ok: error === null, data: null, error, requestId: randomUUID() },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
