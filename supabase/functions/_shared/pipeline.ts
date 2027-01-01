import type { z } from "zod";
import { AppError } from "./errors.ts";
import { corsHeaders, failure, readBody, sha256, success } from "./http.ts";
import type { Ports } from "./ports.ts";

type Limit = { max: number; windowSeconds: number };

/**
 * public:  steps 4 and 5 are skipped.
 * webhook: the signature check replaces steps 4 and 5.
 * user:    signed in, and `permission` is required unless it is null.
 * optional: visitors are welcome. A signed-in person is named only with a live session and,
 *          if they need it, the second step; otherwise they are treated as a visitor.
 *          Visitors can have a tighter limit by address, and named people their own.
 */
type Access =
  | { kind: "public" }
  | { kind: "optional"; limits?: { visitor: Limit; user: Limit } }
  | { kind: "webhook"; verify(request: Request, rawBody: string): Promise<boolean> }
  | { kind: "user"; permission: string | null; userLimit: Limit };

export type Context<Input> = { input: Input; userId: string | null; sessionId: string | null; ip: string | null; userAgent: string | null; requestId: string; header(name: string): string | null };

export type ActionConfig<Schema extends z.ZodType> = {
  action: string;
  access: Access;
  ipLimit: Limit;
  input: Schema;
  idempotent?: boolean;
  maxBodyBytes?: number;
  /** Works for everyone while the site is closed for maintenance. Calls from other services always do. */
  duringMaintenance?: boolean;
  /** Writes its own success audit row inside its transaction. */
  service(context: Context<z.output<Schema>>): Promise<unknown>;
};

const KEY_FORMAT = /^[A-Za-z0-9_-]{8,100}$/;

export function createHandler<Schema extends z.ZodType>(config: ActionConfig<Schema>, ports: Ports) {
  const { access, action } = config;
  if (config.idempotent && access.kind !== "user") {
    throw new Error(`${action}: idempotency keys need a signed-in user`);
  }

  return async function handle(request: Request): Promise<Response> {
    // 1. Request ID
    const requestId = crypto.randomUUID();
    let headers = corsHeaders(null);
    let userId: string | null = null;
    let sessionId: string | null = null;
    let ip: string | null = null;

    try {
      // 2. CORS
      const origin = request.headers.get("origin");
      if (origin && !ports.allowedOrigins.includes(origin)) {
        throw new AppError("FORBIDDEN", "This website is not allowed to make this request.");
      }
      headers = corsHeaders(origin);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
      if (request.method !== "POST") throw new AppError("BAD_REQUEST", "Use POST.");

      // 3. Rate limit by IP
      ip = ports.clientIp(request);
      await limit(ports, `ip:${action}:${await sha256(ip ?? "unknown")}`, config.ipLimit);

      // 4. Authentication, or the webhook signature
      const maxBytes = config.maxBodyBytes ?? 64 * 1024;
      let rawBody: string | null = null;
      if (access.kind === "webhook") {
        rawBody = await readBody(request, maxBytes);
        if (!(await access.verify(request, rawBody))) throw new AppError("UNAUTHENTICATED", "Invalid signature.");
      } else if (access.kind === "optional") {
        const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
        const session = token ? await ports.authenticate(token) : null;
        if (session && (await ports.useSession(session.userId, session.sessionId))
          && (session.level === "aal2" || !(await ports.needsTwoStep(session.userId)))) {
          userId = session.userId;
        }
        if (access.limits) {
          await (userId
            ? limit(ports, `user:${action}:${userId}`, access.limits.user)
            : limit(ports, `ip:${action}:visitor:${await sha256(ip ?? "unknown")}`, access.limits.visitor));
        }
      } else if (access.kind === "user") {
        const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
        const session = token ? await ports.authenticate(token) : null;
        if (!session || !(await ports.useSession(session.userId, session.sessionId))) {
          throw new AppError("UNAUTHENTICATED", "Please sign in.");
        }
        userId = session.userId;
        sessionId = session.sessionId;

        // 5. Limit by user, then permission
        await limit(ports, `user:${action}:${userId}`, access.userLimit);
        if (session.level !== "aal2" && (await ports.needsTwoStep(userId))) {
          throw new AppError("MFA_REQUIRED", "Finish two-step sign-in first.");
        }
        if (access.permission !== null && !(await ports.hasPermission(userId, access.permission))) {
          throw new AppError("FORBIDDEN", "You do not have permission to do this.");
        }
      }

      if (access.kind !== "webhook" && !config.duringMaintenance && (await ports.isPaused(userId))) {
        throw new AppError("FEATURE_DISABLED", "The site is closed for a short while. Please try again soon.");
      }

      // 6. Validation
      const body = parseJson(rawBody ?? (await readBody(request, maxBytes)));
      const input = validate(config.input, access.kind === "webhook" ? body : withoutVersion(body));
      const run = () => config.service({ input, userId, sessionId, ip, userAgent: request.headers.get("user-agent"), requestId, header: (name) => request.headers.get(name) });

      // 7 and 8. Idempotency, then the service
      const data = config.idempotent && userId
        ? await runOnce(ports, action, userId, request, body, run)
        : ((await run()) ?? null);

      // 10. Response
      return success(data, requestId, headers);
    } catch (caught) {
      const error = caught instanceof AppError
        ? caught
        : new AppError("INTERNAL", "Something went wrong. Please try again, or contact support with the request ID.");
      if (error.code === "INTERNAL") {
        ports.log({ level: "error", requestId, action, error: caught instanceof Error ? caught.name : "unknown" });
      }
      // 9. Audit denied and failed attempts on actions that matter
      if (userId && access.kind === "user" && (access.permission !== null || config.idempotent)) {
        try {
          await ports.recordAudit({
            actorId: userId, action: `${action}.failed`, entity: "action", after: { code: error.code }, ip, requestId,
          });
        } catch {
          ports.log({ level: "error", requestId, action, error: "audit write failed" });
        }
      }
      return failure(error, requestId, headers);
    }
  };
}

async function limit(ports: Ports, bucket: string, { max, windowSeconds }: Limit): Promise<void> {
  const result = await ports.hitRateLimit(bucket, max, windowSeconds);
  if (!result.allowed) {
    throw new AppError("RATE_LIMITED", "Too many attempts. Please wait and try again.", result.retryAfterSeconds);
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("BAD_REQUEST", "The request is not valid JSON.");
  }
}

function withoutVersion(body: unknown): unknown {
  if (typeof body !== "object" || body === null || Array.isArray(body) || (body as { v?: unknown }).v !== 1) {
    throw new AppError("BAD_REQUEST", "Unsupported request version.");
  }
  const { v: _version, ...input } = body as Record<string, unknown>;
  return input;
}

function validate<Schema extends z.ZodType>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue?.path.join(".");
  throw new AppError("VALIDATION_FAILED", field ? `${field}: ${issue?.message}` : (issue?.message ?? "Invalid input."));
}

async function runOnce(
  ports: Ports, action: string, userId: string, request: Request, body: unknown, run: () => Promise<unknown>,
): Promise<unknown> {
  const key = request.headers.get("idempotency-key") ?? "";
  if (!KEY_FORMAT.test(key)) throw new AppError("BAD_REQUEST", "A valid Idempotency-Key header is required.");

  const start = await ports.beginIdempotent(userId, action, key, await sha256(JSON.stringify(body)));
  if (start.outcome === "conflict") {
    throw new AppError("IDEMPOTENCY_CONFLICT", "This request is already running or was sent with different details.");
  }
  if (start.outcome === "replay") return (start.response as { data: unknown }).data;

  let data: unknown;
  try {
    data = (await run()) ?? null;
  } catch (error) {
    await finish(null);
    throw error;
  }
  await finish({ data });
  return data;

  // The service has already succeeded or failed. Trouble saving the key must not change that answer.
  async function finish(response: unknown): Promise<void> {
    try {
      await ports.finishIdempotent(userId, action, key, response);
    } catch {
      ports.log({ level: "error", action, error: "idempotency key not saved" });
    }
  }
}
