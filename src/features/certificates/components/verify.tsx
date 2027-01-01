"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DecisionButton } from "@/components/ui/decision-button";
import { Input } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { readCode } from "@/lib/certificate-code";
import { t } from "@/lib/i18n";
import { useRevoke, useVerify } from "../hooks/use-certificates";
import { day } from "../schemas/certificate";

export function CodeForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const code = readCode(text);
    if (code) router.push(`/verify/${code}`);
    else setError(t("certificate.codeError"));
  }
  return (
    <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-4">
      <Input required maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} label={t("certificate.code")} hint={t("certificate.codeHint")} error={error || undefined} value={text} onChange={(event) => { setText(event.target.value); setError(""); }} />
      <Button type="submit">{t("certificate.checkButton")}</Button>
    </form>
  );
}

/** `mayRevoke` only shows the button. The server checks the right. */
export function VerifyResult({ publicId, mayRevoke }: { publicId: string; mayRevoke: boolean }) {
  const query = useVerify(publicId);
  const revoke = useRevoke();
  if (query.isError) return <StateMessage title={t("staff.failed")} body={query.error.message} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (query.data === undefined) return <p role="status">{t("ui.loading")}</p>;
  if (!query.data) return <StateMessage title={t("certificate.unknown")} body={t("certificate.unknownBody")} />;
  const one = query.data;
  const valid = one.status === "valid";
  return (
    <div className="grid grid-cols-1 gap-4">
      <section aria-labelledby="result" className="grid grid-cols-1 gap-4 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="result" className="text-xl font-bold">{t(valid ? "certificate.real" : "certificate.notValid")}</h2><Badge tone={valid ? "success" : "danger"}>{t(valid ? "certificate.valid" : "certificate.revoked")}</Badge></div>
        {!valid && <p>{t("certificate.notValidBody")}</p>}
        <dl className="grid grid-cols-1 gap-3">
          {([["certificate.name", one.name], ["certificate.course", one.course], ["certificate.date", day(one.date)], ["certificate.grade", one.grade ?? t("certificate.completed")]] as const).map(([label, value]) => (
            <div key={label}><dt className="text-sm text-muted">{t(label)}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>
          ))}
        </dl>
        <p className="text-sm text-muted">{publicId}</p>
      </section>
      <p className="text-sm text-muted">{t("certificate.notOfficial")}</p>
      {mayRevoke && valid && <p><DecisionButton label={t("certificate.revoke")} name={one.name} body={t("certificate.revokeBody")} decide={(reason) => revoke.mutateAsync({ publicId, reason })} /></p>}
    </div>
  );
}
