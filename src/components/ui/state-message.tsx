import type { ReactNode } from "react";

/** One look for empty, error, permission-denied and success messages. */
export function StateMessage({ title, body, action, level: Heading = "h2" }: { title: string; body: string; action?: ReactNode; level?: "h1" | "h2" }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface">
      <div className="margin-rule grid justify-items-start gap-4 py-8 pr-6 pl-12">
        <Heading className="text-2xl font-semibold">{title}</Heading>
        <p className="max-w-prose text-muted">{body}</p>
        {action}
      </div>
    </div>
  );
}
