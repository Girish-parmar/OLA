"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { t, type TextKey } from "@/lib/i18n";
import { useMyName, useSaveName } from "../hooks/use-identity";
import { type NameForm as Values, nameSchema } from "../schemas/identity";

export function NameForm({ hint = t("profile.hint") }: { hint?: string }) {
  const name = useMyName();
  const save = useSaveName();
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(nameSchema), values: { name: name.data ?? "" } });
  return (
    <section aria-labelledby="name" className="grid gap-3">
      <h2 id="name" className="text-xl font-bold">{t("profile.title")}</h2>
      {name.isError ? <p role="alert" className="text-danger">{t("staff.failed")}</p> : (
        <form noValidate onSubmit={handleSubmit((form) => save.mutate(form.name, { onSuccess: () => toast.success(t("staff.saved")) }))} className="grid gap-3">
          <Input required autoComplete="name" maxLength={120} disabled={name.isPending} label={t("profile.label")} hint={hint} error={errors.name?.message ? t(errors.name.message as TextKey) : undefined} {...register("name")} />
          {save.error && <p role="alert" className="text-danger">{save.error.message}</p>}
          <Button type="submit" variant="secondary" className="justify-self-start" disabled={name.isPending || save.isPending}>{t("profile.save")}</Button>
        </form>
      )}
    </section>
  );
}
