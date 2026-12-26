"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { t, type TextKey } from "@/lib/i18n";
import { useCreateRole, useUpdateRole } from "../hooks/use-roles";
import { type NewRoleForm, newRoleSchema, type RevokeForm, revokeSchema, type Role } from "../schemas/access";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

export function NewRoleDialog({ roles }: { roles: Role[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen} title={t("access.new.title")} description={t("access.new.body")} trigger={<Button>{t("access.new.title")}</Button>}>
      <NewRole roles={roles} onDone={() => setOpen(false)} />
    </Dialog>
  );
}

function NewRole({ roles, onDone }: { roles: Role[]; onDone: () => void }) {
  const create = useCreateRole();
  const { register, handleSubmit, formState: { errors } } = useForm<NewRoleForm>({ resolver: zodResolver(newRoleSchema), defaultValues: { name: "", cloneRoleId: "", reason: "" } });
  const submit = handleSubmit((form) => create.mutate(form, { onSuccess: () => { toast.success(t("access.new.done", { role: form.name })); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <Input label={t("access.new.name")} required maxLength={120} autoComplete="off" error={message(errors.name)} {...register("name")} />
      <Select label={t("access.new.copy")} required error={message(errors.cloneRoleId)} {...register("cloneRoleId")}>
        <option value="">{t("access.assign.choose")}</option>
        {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
      </Select>
      <Input label={t("access.reason")} hint={t("access.reasonHint")} required maxLength={500} autoComplete="off" error={message(errors.reason)} {...register("reason")} />
      {create.error && <p role="alert" className="text-danger">{create.error.message}</p>}
      <Button type="submit" disabled={create.isPending}>{create.isPending ? t("ui.saving") : t("access.new.submit")}</Button>
    </form>
  );
}

type SaveProps = { role: Role; add: string[]; remove: string[]; onSaved: () => void };

/** The preview before saving: what changes, and for how many people. */
export function SaveRightsDialog(props: SaveProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open} onOpenChange={setOpen} title={t("access.save.title", { role: props.role.name })}
      description={t("access.save.body", { count: props.role.people })} trigger={<Button>{t("access.save.open")}</Button>}
    >
      <SaveRights {...props} onSaved={() => { setOpen(false); props.onSaved(); }} />
    </Dialog>
  );
}

function SaveRights({ role, add, remove, onSaved }: SaveProps) {
  const update = useUpdateRole();
  const { register, handleSubmit, formState: { errors } } = useForm<RevokeForm>({ resolver: zodResolver(revokeSchema), defaultValues: { reason: "" } });
  const submit = handleSubmit(({ reason }) =>
    update.mutate({ roleId: role.id, add, remove, reason }, { onSuccess: () => { toast.success(t("access.save.done", { role: role.name })); onSaved(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      {[{ title: "access.save.added" as const, list: add }, { title: "access.save.removed" as const, list: remove }].map(({ title, list }) => list.length > 0 && (
        <div key={title}>
          <h3 className="font-semibold">{t(title)}</h3>
          <p className="text-muted wrap-anywhere">{list.join(", ")}</p>
        </div>
      ))}
      <Input label={t("access.reason")} hint={t("access.reasonHint")} required maxLength={500} autoComplete="off" error={message(errors.reason)} {...register("reason")} />
      {update.error && <p role="alert" className="text-danger">{update.error.message}</p>}
      <Button type="submit" disabled={update.isPending}>{update.isPending ? t("ui.saving") : t("access.save.submit")}</Button>
    </form>
  );
}
