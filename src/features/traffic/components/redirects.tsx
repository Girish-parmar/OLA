"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { StaffList, when } from "@/components/ui/staff-list";
import { t, type TextKey } from "@/lib/i18n";
import { useAddRedirect, useBrokenLinks, useRedirects, useRemoveRedirect } from "../hooks/use-redirects";
import { type NewRedirect, newRedirectSchema, type Redirect, type RemoveForm, removeSchema } from "../schemas/redirects";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

/** `canEdit` only chooses what is shown. The server checks every change. */
export function RedirectSettings({ canEdit }: { canEdit: boolean }) {
  const redirects = useRedirects();
  const broken = useBrokenLinks();
  return (
    <>
      <section className="grid grid-cols-1 gap-3">
        <h2 className="text-xl font-bold">{t("redirects.title")}</h2>
        <p className="text-muted">{t("redirects.intro")}</p>
        {canEdit && <AddDialog label={t("redirects.add")} />}
        <StaffList query={redirects} empty={t("redirects.empty")}>
          {(row) => (
            <>
              <dl className="grid grid-cols-1 gap-2">
                <div><dt className="text-sm text-muted">{t("redirects.from")}</dt><dd className="font-semibold wrap-anywhere">{row.from_path}</dd></div>
                <div><dt className="text-sm text-muted">{t("redirects.to")}</dt><dd className="font-semibold wrap-anywhere">{row.to_path}</dd></div>
              </dl>
              <p className="text-sm text-muted">{t(row.code === 301 ? "redirects.forGood" : "redirects.forNow")}</p>
              {canEdit && <RemoveDialog redirect={row} />}
            </>
          )}
        </StaffList>
      </section>
      <section className="grid grid-cols-1 gap-3">
        <h2 className="text-xl font-bold">{t("broken.title")}</h2>
        <p className="text-muted">{t("broken.intro")}</p>
        <StaffList query={broken} empty={t("broken.empty")}>
          {(row) => (
            <>
              <h3 className="font-semibold wrap-anywhere">{row.path}</h3>
              <p className="text-sm text-muted">{t("broken.seen", { count: row.count, when: when(row.last_seen_at) })}</p>
              {canEdit && <AddDialog label={t("broken.fix")} name={t("broken.fixName", { path: row.path })} from={row.path} />}
            </>
          )}
        </StaffList>
      </section>
    </>
  );
}

function AddDialog({ label, name, from = "" }: { label: string; name?: string; from?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open} onOpenChange={setOpen} title={t("redirects.add")} description={t("redirects.addBody")}
      trigger={<Button variant="secondary" className="justify-self-start" aria-label={name}>{label}</Button>}
    >
      <AddForm from={from} onDone={() => setOpen(false)} />
    </Dialog>
  );
}

function AddForm({ from, onDone }: { from: string; onDone: () => void }) {
  const add = useAddRedirect();
  // "For now" comes first, because browsers remember "for good" even after it is removed.
  const { register, handleSubmit, formState: { errors } } = useForm<NewRedirect>({ resolver: zodResolver(newRedirectSchema), defaultValues: { from, to: "", code: "302", reason: "" } });
  const submit = handleSubmit((form) => add.mutate(form, { onSuccess: () => { toast.success(t("redirects.added")); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <Input label={t("redirects.from")} hint={t("redirects.fromHint")} required autoComplete="off" spellCheck={false} error={message(errors.from)} {...register("from")} />
      <Input label={t("redirects.to")} required autoComplete="off" spellCheck={false} error={message(errors.to)} {...register("to")} />
      <Select label={t("redirects.kind")} hint={t("redirects.kindHint")} {...register("code")}>
        <option value="302">{t("redirects.forNow")}</option>
        <option value="301">{t("redirects.forGood")}</option>
      </Select>
      <Input label={t("access.reason")} hint={t("access.reasonHint")} required maxLength={500} autoComplete="off" error={message(errors.reason)} {...register("reason")} />
      {add.error && <p role="alert" className="text-danger">{add.error.message}</p>}
      <Button type="submit" disabled={add.isPending}>{add.isPending ? t("ui.saving") : t("redirects.add")}</Button>
    </form>
  );
}

function RemoveDialog({ redirect }: { redirect: Redirect }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open} onOpenChange={setOpen} title={t("redirects.remove")} description={t("redirects.removeBody", { path: redirect.from_path })}
      trigger={<Button variant="quiet" className="justify-self-start px-0" aria-label={t("redirects.removeName", { path: redirect.from_path })}>{t("access.revoke.open")}</Button>}
    >
      <RemoveFields id={redirect.id} onDone={() => setOpen(false)} />
    </Dialog>
  );
}

function RemoveFields({ id, onDone }: { id: string; onDone: () => void }) {
  const remove = useRemoveRedirect(id);
  const { register, handleSubmit, formState: { errors } } = useForm<RemoveForm>({ resolver: zodResolver(removeSchema), defaultValues: { reason: "" } });
  const submit = handleSubmit(({ reason }) => remove.mutate(reason, { onSuccess: () => { toast.success(t("redirects.removed")); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <Input label={t("access.reason")} hint={t("access.reasonHint")} required maxLength={500} autoComplete="off" error={message(errors.reason)} {...register("reason")} />
      {remove.error && <p role="alert" className="text-danger">{remove.error.message}</p>}
      <Button type="submit" variant="danger" disabled={remove.isPending}>{remove.isPending ? t("ui.saving") : t("redirects.remove")}</Button>
    </form>
  );
}
