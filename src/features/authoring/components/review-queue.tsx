"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useReviewQueue } from "../hooks/use-review";
import type { QueueItem, QueueStatus } from "../schemas/review";

const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
export const when = (value: string) => time.format(new Date(value));

/** Who sent it, when, and which version. */
export function Sender({ item }: { item: QueueItem }) {
  const parts = [item.creator && t("review.by", { name: item.creator }), t("review.version", { number: item.versionNo }), item.sentAt && t("review.sent", { when: when(item.sentAt) })];
  return <p className="text-sm text-muted wrap-anywhere">{parts.filter(Boolean).join(" · ")}</p>;
}

const NAMES = { submitted: "review.waiting", approved: "review.approved", unpublished: "review.unpublished" } as const;

function Group({ status }: { status: QueueStatus }) {
  const queue = useReviewQueue(status);
  const name = NAMES[status];
  return (
    <section aria-labelledby={status} className="grid gap-3">
      <h2 id={status} className="text-xl font-bold">{t(name)}</h2>
      {queue.isError && <StateMessage title={t("review.failed")} body={t("error.server.body")} action={<Button onClick={() => void queue.refetch()}>{t("error.server.action")}</Button>} />}
      {!queue.data && !queue.isError && <p role="status">{t("ui.loading")}</p>}
      {queue.data?.items.length === 0 && <p className="text-muted">{t(`${name}.empty`)}</p>}
      {queue.data && queue.data.items.length > 0 && (
        <ul className="grid gap-3">
          {queue.data.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface p-4">
              <div className="min-w-0">
                <Link href={`/admin/courses/${item.id}`} className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4 wrap-anywhere">{item.title}</Link>
                <Sender item={item} />
              </div>
              {item.own && <Badge>{t("review.own")}</Badge>}
            </li>
          ))}
        </ul>
      )}
      {queue.data && queue.data.total > queue.data.items.length && <p className="text-muted">{t("review.more", { shown: queue.data.items.length, total: queue.data.total })}</p>}
    </section>
  );
}

export const ReviewQueue = () => <div className="grid gap-8"><Group status="submitted" /><Group status="approved" /><Group status="unpublished" /></div>;
