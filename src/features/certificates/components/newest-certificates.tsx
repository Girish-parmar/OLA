"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { useCertificates } from "../hooks/use-certificates";

/** For the learner's home page. Shows nothing when there is nothing to show. */
export function NewestCertificates() {
  const rows = useCertificates().data?.rows.filter(({ revoked_at }) => !revoked_at).slice(0, 3) ?? [];
  if (!rows.length) return null;
  return (
    <section aria-labelledby="certificates" className="grid grid-cols-1 gap-2">
      <h2 id="certificates" className="text-xl font-bold">{t("learner.certificates")}</h2>
      <ul className="grid grid-cols-1">{rows.map((one) => <li key={one.id}><Link href={`/learn/certificates/${one.public_id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 wrap-anywhere">{one.course_snapshot}</Link></li>)}</ul>
    </section>
  );
}
