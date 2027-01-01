"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import { Badge } from "./badge";
import { Button } from "./button";
import { Select } from "./field";
import { StateMessage } from "./state-message";

export type Page<Row> = { rows: Row[]; total: number };

const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
export const when = (value: string) => time.format(new Date(value));
export const card = "grid grid-cols-1 gap-3 rounded-card border border-line bg-surface p-4";

export function OpenOrClosed({ open, onChange }: { open: boolean; onChange: (open: boolean) => void }) {
  return (
    <div className="max-w-56">
      <Select label={t("staff.show")} value={open ? "open" : "closed"} onChange={(event) => onChange(event.target.value === "open")}>
        <option value="open">{t("staff.show.open")}</option>
        <option value="closed">{t("staff.show.closed")}</option>
      </Select>
    </div>
  );
}

/** Loading, error, empty and "there are more" for a list of cards. */
export function StaffList<Row extends { id: string }>({ query, empty = t("staff.empty"), children }: { query: UseQueryResult<Page<Row>>; empty?: string; children: (row: Row) => ReactNode }) {
  if (query.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (!query.data) return <p role="status">{t("ui.loading")}</p>;
  const { rows, total } = query.data;
  if (!rows.length) return <p className="text-muted">{empty}</p>;
  return (
    <>
      <ul className="grid grid-cols-1 gap-3">{rows.map((row) => <li key={row.id} className={card}>{children(row)}</li>)}</ul>
      {total > rows.length && <p className="text-muted">{t("staff.more", { shown: rows.length, total })}</p>}
    </>
  );
}

export const Due = ({ at, late }: { at: string; late: boolean }) => (
  <p className="flex flex-wrap items-center gap-2 text-sm">{late && <Badge tone="danger">{t("staff.late")}</Badge>}{t("staff.due", { when: when(at) })}</p>
);
