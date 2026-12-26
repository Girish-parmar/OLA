"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useRights, useRoles } from "../hooks/use-roles";

export function RightsGrid() {
  const [query, setQuery] = useState("");
  const roles = useRoles();
  const rights = useRights();
  if (roles.isError || rights.isError) {
    return <StateMessage title={t("access.loadFailed")} body={t("error.server.body")} action={<Button onClick={() => { void roles.refetch(); void rights.refetch(); }}>{t("error.server.action")}</Button>} />;
  }
  if (!roles.data || !rights.data) return <p role="status">{t("ui.loading")}</p>;

  const columns: Column<string>[] = [
    { id: "right", title: t("access.right"), cell: (right) => right },
    ...roles.data.map((role): Column<string> => ({
      id: role.id, title: role.name,
      cell: (right) => role.rights.includes(right)
        ? <><Check aria-hidden className="size-5 text-success" /><span className="sr-only">{t("access.has")}</span></>
        : <><span aria-hidden className="text-muted">–</span><span className="sr-only">{t("access.hasNot")}</span></>,
    })),
  ];
  return (
    <DataTable
      caption={t("access.rights")} columns={columns} rowKey={(right) => right}
      rows={rights.data.filter((right) => right.includes(query.trim().toLowerCase()))}
      filters={<div className="max-w-md"><Input type="search" label={t("access.searchRights")} autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} /></div>}
    />
  );
}
