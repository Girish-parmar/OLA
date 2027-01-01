"use client";

import Link from "next/link";
import { useState } from "react";
import { Select } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { useModerate, useStaffReviews } from "../hooks/use-legal-staff";
import { DecisionButton, StaffList, when } from "./staff-parts";

export function Reviews({ canEdit }: { canEdit: boolean }) {
  const [hidden, setHidden] = useState(false);
  const reviews = useStaffReviews(hidden);
  const moderate = useModerate();
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="max-w-56">
        <Select label={t("staff.show")} value={hidden ? "hidden" : "published"} onChange={(event) => setHidden(event.target.value === "hidden")}>
          <option value="published">{t("moderation.published")}</option>
          <option value="hidden">{t("moderation.hidden")}</option>
        </Select>
      </div>
      <StaffList query={reviews}>
        {(review) => (
          <>
            <h2 className="font-bold wrap-anywhere"><Link href={`/courses/${review.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{review.course}</Link></h2>
            <p className="text-sm text-muted">{review.name} · {t("learn.reviews.stars", { stars: review.rating })} · {when(review.at)}</p>
            <p className="whitespace-pre-line wrap-anywhere">{review.body ?? t("moderation.noText")}</p>
            {review.reason && <p className="text-sm text-muted wrap-anywhere">{t("moderation.reason", { reason: review.reason })}</p>}
            {canEdit && <p><DecisionButton label={t(hidden ? "moderation.show" : "moderation.hide")} name={`${review.name}, ${review.course}`} body={t("moderation.body")} decide={(reason) => moderate.mutateAsync({ kind: "review", id: review.id, hide: !hidden, reason })} /></p>}
          </>
        )}
      </StaffList>
    </div>
  );
}
