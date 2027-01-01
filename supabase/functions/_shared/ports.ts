export type AuditEvent = {
  actorId: string | null;
  action: string;
  entity: string;
  after: Record<string, unknown>;
  ip: string | null;
  requestId: string;
};

export type IdempotencyStart = { outcome: "new" | "replay" | "conflict"; response: unknown };

/** Everything the pipeline needs from outside. Tests pass fakes. */
export type Ports = {
  allowedOrigins: readonly string[];
  clientIp(request: Request): string | null;
  /** Returns null when the token is not valid. `level` is aal2 after the second sign-in step. */
  authenticate(token: string): Promise<{ userId: string; level: string; sessionId: string } | null>;
  /** False when the session was ended or timed out. Also records that it was used. */
  useSession(userId: string, sessionId: string): Promise<boolean>;
  /** True when the site is closed for maintenance and this person is not staff who work on it. */
  isPaused(userId: string | null): Promise<boolean>;
  needsTwoStep(userId: string): Promise<boolean>;
  hasPermission(userId: string, permission: string): Promise<boolean>;
  hitRateLimit(bucket: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; retryAfterSeconds: number }>;
  beginIdempotent(userId: string, action: string, key: string, hash: string): Promise<IdempotencyStart>;
  /** A null response frees the key after a failure. */
  finishIdempotent(userId: string, action: string, key: string, response: unknown): Promise<void>;
  recordAudit(event: AuditEvent): Promise<void>;
  log(entry: Record<string, unknown>): void;
};
