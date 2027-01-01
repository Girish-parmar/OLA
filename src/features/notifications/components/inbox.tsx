"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useMarkRead, useMessages } from "../hooks/use-messages";

const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const PAGE = 20;
const link = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";

export function Inbox() {
  const [limit, setLimit] = useState(PAGE);
  const messages = useMessages(limit);
  const mark = useMarkRead();
  if (messages.isError) return <StateMessage title={t("messages.listFailed")} body={t("error.server.body")} action={<Button onClick={() => void messages.refetch()}>{t("error.server.action")}</Button>} />;
  if (!messages.data) return <p role="status">{t("ui.loading")}</p>;
  const { rows, total } = messages.data;
  return (
    <>
      <p className="flex flex-wrap items-center justify-between gap-x-6">
        <Link href="/learn/settings" className={link}>{t("messages.choose")}</Link>
        {rows.some((row) => !row.read_at) && <Button variant="secondary" disabled={mark.isPending} onClick={() => mark.mutate(null)}>{t("messages.markAll")}</Button>}
      </p>
      <div role="alert" className="text-danger empty:hidden">{mark.error?.message}</div>
      {rows.length === 0 && <p className="text-muted">{t("messages.empty")}</p>}
      <ul className="grid grid-cols-1 gap-3">
        {rows.map((row) => (
          <li key={row.id} className="grid grid-cols-1 gap-2 rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="min-w-0 font-bold wrap-anywhere">{row.title}</h2>{!row.read_at && <Badge tone="primary">{t("messages.new")}</Badge>}</div>
            <p className="whitespace-pre-line wrap-anywhere">{row.body}</p>
            <p className="text-sm text-muted">{time.format(new Date(row.created_at))}</p>
            <div className="flex flex-wrap items-center gap-x-6">
              {row.path && <Link href={row.path} aria-label={`${t("messages.open")}: ${row.title}`} className={link} onClick={() => { if (!row.read_at) mark.mutate(row.id); }}>{t("messages.open")}</Link>}
              {!row.read_at && <Button variant="quiet" className="px-2" disabled={mark.isPending} aria-label={`${t("messages.markRead")}: ${row.title}`} onClick={() => mark.mutate(row.id)}>{t("messages.markRead")}</Button>}
            </div>
          </li>
        ))}
      </ul>
      {total > rows.length && <Button variant="secondary" className="justify-self-start" disabled={messages.isFetching} onClick={() => setLimit(limit + PAGE)}>{t("messages.more")}</Button>}
    </>
  );
}
