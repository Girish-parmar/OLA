"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ActionError } from "@/lib/call-action";
import { t } from "@/lib/i18n";
import { withNext } from "@/lib/routes";
import { useCreateDataRequest, usePrivacy, useSignInAgain } from "../hooks/use-legal";

/** Sends an "erase" request. The server refuses it without a recent sign-in. */
export function DeleteAccount() {
  const privacy = usePrivacy();
  const create = useCreateDataRequest();
  const again = useSignInAgain();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const asked = privacy.data?.requests.some(({ kind, status }) => kind === "erase" && (status === "received" || status === "in_progress"));
  const old = create.error instanceof ActionError && create.error.code === "UNAUTHENTICATED";
  return (
    <section aria-labelledby="delete" className="grid gap-3">
      <h2 id="delete" className="text-xl font-bold">{t("account.delete")}</h2>
      <p className="text-muted">{t(asked ? "account.deleteOpen" : "account.deleteBody")}</p>
      {privacy.data && !asked && (
        <Dialog open={open} onOpenChange={(next) => { setOpen(next); create.reset(); }} title={t("account.delete")} description={t("account.deleteBody")} trigger={<Button variant="secondary" className="justify-self-start">{t("account.delete")}</Button>}>
          <div className="grid gap-4">
            <p>{t("account.deleteSteps")}</p>
            <div role="alert" className="text-danger empty:hidden">{old ? t("account.signInFirst") : create.error?.message}</div>
            {old
              ? <Button disabled={again.isPending} onClick={() => again.mutate(undefined, { onSuccess: () => { router.replace(withNext("/sign-in", "/learn/settings")); router.refresh(); }, onError: (error) => { toast.error(error.message); } })}>{t("account.signInAgain")}</Button>
              : <Button variant="danger" disabled={create.isPending} onClick={() => create.mutate({ kind: "erase", details: "" }, { onSuccess: () => { setOpen(false); toast.success(t("account.deleteSent")); } })}>{t("account.deleteConfirm")}</Button>}
          </div>
        </Dialog>
      )}
    </section>
  );
}
