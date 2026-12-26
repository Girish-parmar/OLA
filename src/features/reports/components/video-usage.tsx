"use client";

import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useVideoUsage } from "../hooks/use-usage";

const dollars = new Intl.NumberFormat("en-IN", { style: "currency", currency: "USD" });
const amount = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
const gigabytes = (bytes: number) => `${amount.format(bytes / 1_000_000_000)} GB`;

export function VideoUsageFigures() {
  const usage = useVideoUsage();
  if (usage.isError) return <StateMessage title={t("usage.failed")} body={usage.error.message} action={<Button onClick={() => void usage.refetch()}>{t("error.server.action")}</Button>} />;
  if (!usage.data) return <p role="status">{t("ui.loading")}</p>;
  const data = usage.data;
  const rows: [string, string, string?][] = [
    [t("usage.estimate"), dollars.format(data.estimateCents / 100), data.delivery === "ok" ? undefined : t("usage.partial")],
    [t("usage.limit"), dollars.format(data.warningCents / 100)],
    [t("usage.delivered"), data.deliveredBytes === null ? t(data.delivery === "failed" ? "usage.unreadable" : "usage.notSetUp") : gigabytes(data.deliveredBytes)],
    [t("usage.stored"), gigabytes(data.storedBytes), t("usage.storedHint")],
    [t("usage.videos"), amount.format(data.videos)],
    [t("usage.hours"), amount.format(data.seconds / 3600)],
  ];
  return (
    <div className="grid gap-4">
      {data.over && <p role="alert" className="rounded-card border border-warning bg-surface p-4 font-semibold">{t("usage.over", { limit: dollars.format(data.warningCents / 100) })}</p>}
      <dl className="rounded-card border border-line bg-surface">
        {rows.map(([label, value, hint]) => (
          <div key={label} className="flex flex-wrap justify-between gap-2 border-b border-line px-4 py-3 last:border-0">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
            {hint && <dd className="w-full text-sm text-muted">{hint}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
