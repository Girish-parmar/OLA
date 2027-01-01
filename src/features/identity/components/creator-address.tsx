"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { t, type TextKey } from "@/lib/i18n";
import { useCreatorAddress, useSetCreatorAddress } from "../hooks/use-identity";
import { type AddressForm, addressSchema } from "../schemas/identity";

/** The address is chosen once, so the person sees it again before it is saved. */
export function CreatorAddress() {
  const address = useCreatorAddress();
  const save = useSetCreatorAddress();
  const [chosen, setChosen] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<AddressForm>({ resolver: zodResolver(addressSchema), defaultValues: { address: "" } });
  return (
    <section aria-labelledby="address" className="grid grid-cols-1 gap-3">
      <h2 id="address" className="text-xl font-bold">{t("creatorProfile.address")}</h2>
      <p className="text-muted">{t("creatorProfile.body")}</p>
      {address.isError && <p role="alert" className="text-danger">{t("staff.failed")}</p>}
      {address.isPending && <p role="status">{t("ui.loading")}</p>}
      {address.data && (
        <>
          <p className="font-semibold wrap-anywhere">/creators/{address.data}</p>
          <p><Link href={`/creators/${address.data}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("creatorProfile.open")}</Link></p>
        </>
      )}
      {address.data === null && (
        <form noValidate onSubmit={handleSubmit((form) => { save.reset(); setChosen(form.address); })} className="grid gap-3">
          <Input required autoCapitalize="none" spellCheck={false} maxLength={120} label={t("creatorProfile.label")} hint={t("creatorProfile.hint")} error={errors.address?.message ? t(errors.address.message as TextKey) : undefined} {...register("address")} />
          <Button type="submit" variant="secondary" className="justify-self-start">{t("creatorProfile.save")}</Button>
        </form>
      )}
      <Dialog open={chosen !== null} onOpenChange={(open) => { if (!open) setChosen(null); }} trigger={<span hidden />} title={t("creatorProfile.address")} description={`${t("creatorProfile.confirm")} /creators/${chosen ?? ""}`}>
        <div className="grid gap-4">
          {save.error && <p role="alert" className="text-danger">{save.error.message}</p>}
          <Button disabled={save.isPending} onClick={() => { if (chosen) save.mutate(chosen, { onSuccess: () => { setChosen(null); toast.success(t("staff.saved")); } }); }}>{t("creatorProfile.yes")}</Button>
        </div>
      </Dialog>
    </section>
  );
}
