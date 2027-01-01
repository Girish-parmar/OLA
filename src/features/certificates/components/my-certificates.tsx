"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { StaffList } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useCertificates } from "../hooks/use-certificates";
import { day } from "../schemas/certificate";

export function MyCertificates() {
  return (
    <StaffList query={useCertificates()} empty={t("certificate.none")}>
      {(one) => (
        <>
          <h2 className="font-semibold wrap-anywhere">{one.course_snapshot}</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">{day(one.issued_at)} {one.revoked_at && <Badge tone="danger">{t("certificate.revoked")}</Badge>}</p>
          <p><Link href={`/learn/certificates/${one.public_id}`} aria-label={`${t("certificate.open")}: ${one.course_snapshot}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("certificate.open")}</Link></p>
        </>
      )}
    </StaffList>
  );
}
