"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useRights, useRoles } from "../hooks/use-roles";
import type { Role } from "../schemas/access";
import { NewRoleDialog, SaveRightsDialog } from "./custom-role-forms";

/** The database refuses these too. Greying them out only saves a wasted click. */
const locked = (role: Role) => role.held || role.rights.includes("admin.assign");

export function RightsGrid() {
  const [query, setQuery] = useState("");
  // One role is changed at a time, so each save is one audited change.
  const [draft, setDraft] = useState<{ roleId: string; rights: ReadonlySet<string> } | null>(null);
  const roles = useRoles();
  const rights = useRights();
  if (roles.isError || rights.isError) {
    return <StateMessage title={t("access.loadFailed")} body={t("error.server.body")} action={<Button onClick={() => { void roles.refetch(); void rights.refetch(); }}>{t("error.server.action")}</Button>} />;
  }
  if (!roles.data || !rights.data) return <p role="status">{t("ui.loading")}</p>;

  const editing = roles.data.find((role) => role.id === draft?.roleId);
  const add = editing ? [...draft!.rights].filter((right) => !editing.rights.includes(right)).sort() : [];
  const remove = editing ? editing.rights.filter((right) => !draft!.rights.has(right)) : [];

  const toggle = (role: Role, right: string, on: boolean) => {
    const next = new Set(draft?.roleId === role.id ? draft.rights : role.rights);
    if (on) next.add(right);
    else next.delete(right);
    const same = next.size === role.rights.length && role.rights.every((item) => next.has(item));
    setDraft(same ? null : { roleId: role.id, rights: next });
  };

  const columns: Column<string>[] = [
    { id: "right", title: t("access.right"), cell: (right) => right },
    ...roles.data.map((role): Column<string> => ({
      id: role.id, title: role.name,
      cell: (right) => {
        const has = draft?.roleId === role.id ? draft.rights.has(right) : role.rights.includes(right);
        // The sign-up role gets no staff rights, and nobody hands out the right to appoint admins here.
        const fixed = locked(role) || right === "admin.assign" || (role.key === "user" && !has);
        if (fixed) {
          return has
            ? <><Check aria-hidden className="size-5 text-success" /><span className="sr-only">{t("access.has")}</span></>
            : <><span aria-hidden className="text-muted">–</span><span className="sr-only">{t("access.hasNot")}</span></>;
        }
        return (
          <label className="-my-3 grid size-11 cursor-pointer place-items-center">
            <input
              type="checkbox" className="size-5 accent-primary" checked={has}
              disabled={draft !== null && draft.roleId !== role.id}
              aria-label={t("access.toggle", { right, role: role.name })}
              onChange={(event) => toggle(role, right, event.target.checked)}
            />
          </label>
        );
      },
    })),
  ];

  return (
    <div className="grid gap-4">
      <div><NewRoleDialog roles={roles.data.filter((role) => !role.rights.includes("admin.assign"))} /></div>
      {editing && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-card border border-primary bg-surface p-4">
          <p className="mr-auto font-semibold">{t("access.unsaved", { role: editing.name, add: add.length, remove: remove.length })}</p>
          <Button variant="secondary" onClick={() => setDraft(null)}>{t("access.discard")}</Button>
          <SaveRightsDialog role={editing} add={add} remove={remove} onSaved={() => setDraft(null)} />
        </div>
      )}
      <DataTable
        caption={t("access.rights")} columns={columns} rowKey={(right) => right}
        rows={rights.data.filter((right) => right.includes(query.trim().toLowerCase()))}
        filters={<div className="max-w-md"><Input type="search" label={t("access.searchRights")} autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} /></div>}
      />
    </div>
  );
}
