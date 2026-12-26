"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { t, type TextKey } from "@/lib/i18n";
import { useAssignRole, useRevokeRole } from "../hooks/use-roles";
import { type AssignForm, assignSchema, type Person, type RevokeForm, revokeSchema, type Role, todayInIndia } from "../schemas/access";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);
export const personName = (person: Person) => person.full_name ?? person.masked_email ?? t("access.noName");

export function AssignRoleDialog({ person, roles }: { person: Person; roles: Role[] }) {
  const [open, setOpen] = useState(false);
  const name = personName(person);
  return (
    <Dialog
      open={open} onOpenChange={setOpen} title={t("access.assign.title", { name })} description={person.masked_email ?? ""}
      trigger={<Button variant="secondary" aria-label={t("access.assign.title", { name })}>{t("access.assign.open")}</Button>}
    >
      <AssignRoleForm person={person} roles={roles} onDone={() => setOpen(false)} />
    </Dialog>
  );
}

function AssignRoleForm({ person, roles, onDone }: { person: Person; roles: Role[]; onDone: () => void }) {
  const assign = useAssignRole(person.user_id);
  const { register, handleSubmit, control, formState: { errors } } = useForm<AssignForm>({
    resolver: zodResolver(assignSchema), defaultValues: { roleId: "", endDate: "", reason: "" },
  });
  const roleId = useWatch({ control, name: "roleId" });
  const role = roles.find((item) => item.id === roleId);
  const submit = handleSubmit((form) =>
    assign.mutate(form, {
      onSuccess: () => { toast.success(t("access.assign.done", { name: personName(person), role: role?.name ?? "" })); onDone(); },
    }));

  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <Select label={t("access.role")} required error={message(errors.roleId)} {...register("roleId")}>
        <option value="">{t("access.assign.choose")}</option>
        {roles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select>
      {role && (
        <details className="rounded-control border border-line px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{t("access.assign.preview", { count: role.rights.length })}</summary>
          <p className="pb-3 text-sm text-muted wrap-anywhere">{role.rights.join(", ") || t("access.noRights")}</p>
        </details>
      )}
      <Input type="date" min={todayInIndia()} label={t("access.endDate")} hint={t("access.endDateHint")} error={message(errors.endDate)} {...register("endDate")} />
      <Input label={t("access.reason")} hint={t("access.reasonHint")} required maxLength={500} autoComplete="off" error={message(errors.reason)} {...register("reason")} />
      {assign.error && <p role="alert" className="text-danger">{assign.error.message}</p>}
      <Button type="submit" disabled={assign.isPending}>{assign.isPending ? t("ui.saving") : t("access.assign.submit")}</Button>
    </form>
  );
}

export function RevokeRoleDialog({ person, role }: { person: Person; role: { id: string; name: string } }) {
  const [open, setOpen] = useState(false);
  const values = { name: personName(person), role: role.name };
  return (
    <Dialog
      open={open} onOpenChange={setOpen} title={t("access.revoke.title", values)} description={t("access.revoke.body")}
      trigger={<Button variant="quiet" className="px-2" aria-label={t("access.revoke.title", values)}>{t("access.revoke.open")}</Button>}
    >
      <RevokeRoleForm person={person} role={role} onDone={() => setOpen(false)} />
    </Dialog>
  );
}

function RevokeRoleForm({ person, role, onDone }: { person: Person; role: { id: string; name: string }; onDone: () => void }) {
  const revoke = useRevokeRole(person.user_id, role.id);
  const { register, handleSubmit, formState: { errors } } = useForm<RevokeForm>({ resolver: zodResolver(revokeSchema), defaultValues: { reason: "" } });
  const submit = handleSubmit((form) =>
    revoke.mutate(form, {
      onSuccess: () => { toast.success(t("access.revoke.done", { name: personName(person), role: role.name })); onDone(); },
    }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <Input label={t("access.reason")} hint={t("access.reasonHint")} required maxLength={500} autoComplete="off" error={message(errors.reason)} {...register("reason")} />
      {revoke.error && <p role="alert" className="text-danger">{revoke.error.message}</p>}
      <Button type="submit" variant="danger" disabled={revoke.isPending}>{revoke.isPending ? t("ui.saving") : t("access.revoke.submit")}</Button>
    </form>
  );
}
