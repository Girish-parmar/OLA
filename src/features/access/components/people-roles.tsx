"use client";

import { type FormEvent, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { usePeople, useRoles } from "../hooks/use-roles";
import type { Person, Role } from "../schemas/access";
import { AssignRoleDialog, personName, RevokeRoleDialog } from "./role-forms";

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export function PeopleRoles() {
  const [query, setQuery] = useState("");
  const people = usePeople(query);
  const roles = useRoles();
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(String(new FormData(event.currentTarget).get("q") ?? "").trim());
  };

  return (
    <div className="grid gap-6">
      <form role="search" onSubmit={search} className="flex max-w-xl items-end gap-2">
        <div className="min-w-0 flex-1"><Input type="search" name="q" label={t("access.search")} maxLength={254} autoComplete="off" /></div>
        <Button type="submit">{t("access.searchSubmit")}</Button>
      </form>
      {people.isError || roles.isError ? (
        <StateMessage title={t("access.loadFailed")} body={t("error.server.body")} action={<Button onClick={() => { void people.refetch(); void roles.refetch(); }}>{t("error.server.action")}</Button>} />
      ) : !people.data || !roles.data ? (
        <p role="status">{t("ui.loading")}</p>
      ) : (
        <section className="grid gap-4" aria-busy={people.isFetching}>
          <h2 className="text-2xl font-semibold">{query ? t("access.results") : t("access.staff")}</h2>
          {people.data.people.length === 0 && <StateMessage title={t("access.none")} body={t("access.noneBody")} />}
          <ul className="grid gap-4 lg:grid-cols-2">
            {people.data.people.map((person) => <PersonCard key={person.user_id} person={person} roles={roles.data} />)}
          </ul>
          {people.data.total > people.data.people.length && <p className="text-muted">{t("access.more", { shown: people.data.people.length, total: people.data.total })}</p>}
        </section>
      )}
    </div>
  );
}

function PersonCard({ person, roles }: { person: Person; roles: Role[] }) {
  return (
    <li className="grid content-start gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold wrap-anywhere">{personName(person)}</h3>
          <p className="text-sm text-muted wrap-anywhere">{person.masked_email}</p>
        </div>
        {person.is_self ? <Badge tone="primary">{t("access.you")}</Badge> : person.state !== "active" && <Badge tone="warning">{t(`access.state.${person.state}`)}</Badge>}
      </div>
      <ul className="grid">
        {person.roles.map((role) => {
          const ended = role.expires_at !== null && new Date(role.expires_at) <= new Date();
          return (
            <li key={role.id} className="flex min-h-11 items-center justify-between gap-3 border-t border-line py-2">
              <div className="min-w-0">
                <p className="font-semibold">{role.name}</p>
                <p className="text-sm text-muted">{role.expires_at === null ? t("access.noEnd") : t(ended ? "access.ended" : "access.ends", { date: day.format(new Date(role.expires_at)) })}</p>
                <p className="text-sm text-muted wrap-anywhere">{role.reason}</p>
              </div>
              {!person.is_self && <RevokeRoleDialog person={person} role={role} />}
            </li>
          );
        })}
      </ul>
      {person.is_self ? <p className="text-sm text-muted">{t("access.ownRole")}</p> : person.state === "active" && <div><AssignRoleDialog person={person} roles={roles} /></div>}
    </li>
  );
}
