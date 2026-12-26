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
  /** Returns the user ID, or null when the token is not valid. */
  authenticate(token: string): Promise<string | null>;
  hasPermission(userId: string, permission: string): Promise<boolean>;
  hitRateLimit(bucket: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; retryAfterSeconds: number }>;
  beginIdempotent(userId: string, action: string, key: string, hash: string): Promise<IdempotencyStart>;
  /** A null response frees the key after a failure. */
  finishIdempotent(userId: string, action: string, key: string, response: unknown): Promise<void>;
  recordAudit(event: AuditEvent): Promise<void>;
  log(entry: Record<string, unknown>): void;
};
