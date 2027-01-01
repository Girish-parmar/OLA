import type { SupabaseClient } from "@supabase/supabase-js";
import type { IdempotencyStart, Ports } from "./ports.ts";

function claim(token: string, name: string): string {
  const payload = token.split(".")[1]?.replaceAll("-", "+").replaceAll("_", "/") ?? "";
  return String((JSON.parse(atob(payload)) as Record<string, unknown>)[name] ?? "");
}

/** The real ports. `admin` must be a client made with the service key. */
export function supabasePorts(admin: SupabaseClient, allowedOrigins: readonly string[]): Ports {
  async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await admin.rpc(name, args);
    if (error) throw new Error(`Database function ${name} failed (${error.code})`);
    return data as T;
  }

  return {
    allowedOrigins,
    clientIp: (request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    async authenticate(token) {
      const { data, error } = await admin.auth.getUser(token);
      // getUser has checked the signature, so the claims can be trusted.
      return error ? null : { userId: data.user.id, level: claim(token, "aal"), sessionId: claim(token, "session_id") };
    },
    useSession: (userId, sessionId) => rpc<boolean>("use_session", { p_user: userId, p_session: sessionId }),
    isPaused: (userId) => rpc<boolean>("site_paused", { p_user: userId }),
    needsTwoStep: (userId) => rpc<boolean>("check_two_step", { p_user: userId }),
    hasPermission: (userId, permission) =>
      rpc<boolean>("check_permission", { p_user: userId, p_permission: permission }),
    async hitRateLimit(bucket, limit, windowSeconds) {
      const [row] = await rpc<{ allowed: boolean; retry_after_seconds: number }[]>("hit_rate_limit", {
        p_bucket: bucket, p_limit: limit, p_window_seconds: windowSeconds,
      });
      if (!row) throw new Error("hit_rate_limit returned nothing");
      return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
    },
    async beginIdempotent(userId, action, key, hash) {
      const [row] = await rpc<IdempotencyStart[]>("idempotency_begin", {
        p_user: userId, p_action: action, p_key: key, p_hash: hash,
      });
      if (!row) throw new Error("idempotency_begin returned nothing");
      return row;
    },
    async finishIdempotent(userId, action, key, response) {
      await rpc("idempotency_finish", { p_user: userId, p_action: action, p_key: key, p_response: response });
    },
    async recordAudit(event) {
      await rpc("record_audit", {
        p_actor: event.actorId, p_action: event.action, p_entity: event.entity, p_entity_id: null,
        p_before: null, p_after: event.after, p_ip: event.ip, p_request_id: event.requestId,
      });
    },
    log: (entry) => console.error(JSON.stringify(entry)),
  };
}
