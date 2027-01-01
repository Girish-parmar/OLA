"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { useAcceptPolicies } from "../hooks/use-legal";
import type { PolicyKind } from "../schemas/legal";

export function PolicyNotice({ policies }: { policies: { id: string; kind: PolicyKind }[] }) {
  const accept = useAcceptPolicies();
  const router = useRouter();
  return (
    <section aria-label={t("legal.accept.title")} className="mb-8 grid justify-items-start gap-2 rounded-card border border-warning bg-surface p-4">
      <p className="font-bold">{t("legal.accept.title")}</p>
      <p className="text-muted">{t("legal.accept.body")}</p>
      <p className="flex flex-wrap gap-x-6">
        {policies.map(({ id, kind }) => <Link key={id} href={`/legal/${kind}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t(`legal.${kind}`)}</Link>)}
      </p>
      <div role="alert" className="text-danger empty:hidden">{accept.error?.message}</div>
      <Button disabled={accept.isPending} onClick={() => accept.mutate(policies.map(({ id }) => id), { onSettled: () => router.refresh() })}>{t("legal.accept.submit")}</Button>
    </section>
  );
}
