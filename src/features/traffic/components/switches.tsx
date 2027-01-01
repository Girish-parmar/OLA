"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { card, when } from "@/components/ui/staff-list";
import { StateMessage } from "@/components/ui/state-message";
import { t, type TextKey } from "@/lib/i18n";
import { useFlags, useSetFlag } from "../hooks/use-flags";
import { type Flag, type SwitchForm, switchSchema } from "../schemas/traffic";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

export function Switches() {
  const flags = useFlags();
  if (flags.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void flags.refetch()}>{t("error.server.action")}</Button>} />;
  if (!flags.data) return <p role="status">{t("ui.loading")}</p>;
  return (
    <ul className="grid grid-cols-1 gap-3">
      {flags.data.map((flag) => {
        // Maintenance is the one switch whose "on" needs attention.
        const unusual = flag.enabled === (flag.key === "maintenance");
        return (
          <li key={flag.key} className={card}>
            <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold">{t(`switches.${flag.key}`)}<Badge tone={unusual ? "warning" : "success"}>{t(flag.enabled ? "switches.on" : "switches.off")}</Badge></h2>
            <p>{t(`switches.${flag.key}.${flag.enabled ? "on" : "off"}`)}</p>
            <p className="text-sm text-muted">{t("switches.changed", { when: when(flag.updated_at) })}</p>
            <SwitchDialog flag={flag} />
          </li>
        );
      })}
    </ul>
  );
}

function SwitchDialog({ flag }: { flag: Flag }) {
  const [open, setOpen] = useState(false);
  const title = t(`switches.${flag.key}.${flag.enabled ? "turnOff" : "turnOn"}`);
  return (
    <Dialog
      open={open} onOpenChange={setOpen} title={title} description={t(`switches.${flag.key}.${flag.enabled ? "off" : "on"}`)}
      trigger={<Button variant="secondary" className="justify-self-start">{title}</Button>}
    >
      <SwitchFields flag={flag} title={title} onDone={() => setOpen(false)} />
    </Dialog>
  );
}

function SwitchFields({ flag, title, onDone }: { flag: Flag; title: string; onDone: () => void }) {
  const change = useSetFlag();
  const { register, handleSubmit, formState: { errors } } = useForm<SwitchForm>({ resolver: zodResolver(switchSchema), defaultValues: { reason: "", code: "" } });
  const submit = handleSubmit((form) => change.mutate({ ...form, key: flag.key, enabled: !flag.enabled }, {
    onSuccess: () => { toast.success(t("switches.done")); onDone(); },
  }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <Input label={t("access.reason")} hint={t("access.reasonHint")} required maxLength={500} autoComplete="off" error={message(errors.reason)} {...register("reason")} />
      <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required label={t("identity.twoStep.code")} hint={t("identity.twoStep.codeHint")} error={message(errors.code)} {...register("code")} />
      {change.error && <p role="alert" className="text-danger">{change.error.message}</p>}
      <Button type="submit" variant={flag.key === "maintenance" && !flag.enabled ? "danger" : "primary"} disabled={change.isPending}>{change.isPending ? t("ui.saving") : title}</Button>
    </form>
  );
}
