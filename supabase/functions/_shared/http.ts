import { AppError, type ErrorCode, STATUS } from "./errors.ts";

export type Envelope =
  | { ok: true; data: unknown; error: null; requestId: string }
  | { ok: false; data: null; error: { code: ErrorCode; message: string }; requestId: string };

export function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin) return { Vary: "Origin" };
  return {
    Vary: "Origin",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, idempotency-key, x-client-info",
    "Access-Control-Expose-Headers": "retry-after",
    "Access-Control-Max-Age": "600",
  };
}

export function success(data: unknown, requestId: string, headers: Record<string, string>): Response {
  return send(200, { ok: true, data, error: null, requestId }, headers);
}

export function failure(error: AppError, requestId: string, headers: Record<string, string>): Response {
  const extra: Record<string, string> = error.retryAfterSeconds ? { "Retry-After": String(error.retryAfterSeconds) } : {};
  return send(
    STATUS[error.code],
    { ok: false, data: null, error: { code: error.code, message: error.message }, requestId },
    { ...headers, ...extra },
  );
}

function send(status: number, body: Envelope, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

/** Reads the body but stops as soon as it passes the limit, whatever Content-Length claims. */
export async function readBody(request: Request, maxBytes: number): Promise<string> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new AppError("BAD_REQUEST", "The request is too large.");
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
