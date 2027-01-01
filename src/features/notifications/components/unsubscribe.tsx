"use client";

import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useUnsubscribe } from "../hooks/use-messages";

export function Unsubscribe({ token }: { token: string }) {
  const stop = useUnsubscribe();
  if (stop.isSuccess) return <StateMessage level="h1" title={t("unsubscribe.done.title")} body={t("unsubscribe.done.body")} />;
  return (
    <>
      <h1 className="text-3xl font-extrabold">{t("unsubscribe.title")}</h1>
      <p>{t("unsubscribe.body")}</p>
      <div role="alert" className="text-danger empty:hidden">{stop.error?.message}</div>
      <Button className="justify-self-start" disabled={stop.isPending} onClick={() => stop.mutate(token)}>{t("unsubscribe.submit")}</Button>
    </>
  );
}
