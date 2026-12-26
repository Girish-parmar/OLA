import { type ReactNode, useId } from "react";
import { t } from "@/lib/i18n";

/** A frame for one chart. `summary` says in words what the chart shows, for everyone. */
export function ChartCard({ title, summary, loading, children }: { title: string; summary: string; loading?: boolean; children?: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} aria-busy={loading} className="grid min-w-0 gap-2 rounded-card border border-line bg-surface p-4">
      <h3 id={id} className="text-lg font-semibold">{title}</h3>
      <p className="text-muted">{loading ? t("ui.loading") : summary}</p>
      {!loading && children}
    </section>
  );
}
