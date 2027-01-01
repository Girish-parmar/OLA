"use client";

import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { useCertificate } from "../hooks/use-certificates";
import { day } from "../schemas/certificate";
import { QrCode } from "./qr-code";

/** Made for the screen and for paper. The browser's print window saves it as a PDF. `site` is the address of this website. */
export function CertificatePage({ publicId, site }: { publicId: string; site: string }) {
  const query = useCertificate(publicId);
  const mine = <Button asChild><Link href="/learn/certificates">{t("certificate.mine")}</Link></Button>;
  if (query.isError) return <StateMessage level="h1" title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (query.data === undefined) return <><h1 className="sr-only">{t("certificate.title")}</h1><p role="status">{t("ui.loading")}</p></>;
  if (!query.data) return <StateMessage level="h1" title={t("certificate.missing")} body={t("certificate.missingBody")} action={mine} />;
  const one = query.data;
  if (one.revoked_at) return <StateMessage level="h1" title={t("certificate.revokedTitle", { course: one.course_snapshot })} body={t("certificate.revokedBody", { reason: one.revoke_reason ?? "" })} action={mine} />;
  const address = new URL(`/verify/${one.public_id}`, site).href;
  const copy = () => navigator.clipboard.writeText(address).then(() => toast.success(t("certificate.copied")), () => toast.error(t("certificate.copyFailed")));
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/learn/certificates" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("certificate.mine")}</Link>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void copy()}>{t("certificate.copy")}</Button>
          <Button onClick={() => window.print()}>{t("invoice.print")}</Button>
        </div>
      </div>
      <article className="grid grid-cols-1 justify-items-center gap-6 rounded-card border-4 border-double border-primary bg-surface px-4 py-8 text-center sm:px-10 sm:py-12">
        <p className="font-heading text-lg font-extrabold text-primary">{t("app.name")}</p>
        <h1 className="text-3xl font-extrabold">{t("certificate.title")}</h1>
        <div className="grid grid-cols-1 gap-2">
          <p className="text-muted">{t("certificate.given")}</p>
          <p className="text-2xl font-bold wrap-anywhere">{one.name_snapshot}</p>
          <p className="text-muted">{t("certificate.for")}</p>
          <p className="text-xl font-semibold wrap-anywhere">{one.course_snapshot}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-1">
          <div><dt className="text-sm text-muted">{t("certificate.date")}</dt><dd className="font-semibold">{day(one.issued_at)}</dd></div>
          <div><dt className="text-sm text-muted">{t("certificate.grade")}</dt><dd className="font-semibold">{t("certificate.completed")}</dd></div>
        </dl>
        <QrCode text={address} label={t("certificate.qr")} />
        <div className="grid grid-cols-1 gap-1">
          <p className="font-semibold tracking-wide whitespace-nowrap">{one.public_id}</p>
          <p className="text-sm text-muted wrap-anywhere">{t("certificate.checkAt", { address: new URL("/verify", site).href })}</p>
        </div>
        <p className="max-w-prose text-sm text-muted">{t("certificate.notOfficial")}</p>
      </article>
    </div>
  );
}
