import { Star } from "lucide-react";
import Link from "next/link";
import { t } from "@/lib/i18n";
import type { Reviews } from "../schemas/learning";

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

/** `address` is the full address of the course page, for reports. */
export function CourseReviews({ reviews, address }: { reviews: Reviews; address: string }) {
  if (!reviews.total) return null;
  return (
    <section className="grid gap-4">
      <h2 className="text-2xl font-semibold">{t("learn.reviews.title", { count: reviews.total })}</h2>
      <p className="text-sm text-muted">{t("learn.reviews.who")}</p>
      <ul className="grid grid-cols-1 gap-4">
        {reviews.rows.map((review) => (
          <li key={review.id} id={`review-${review.id}`} className="grid grid-cols-1 gap-2 rounded-card border border-line bg-surface p-4">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {review.name}
              <span className="flex items-center gap-1"><Star aria-hidden className="size-4 fill-current text-accent" />{t("learn.reviews.stars", { stars: review.rating })}</span>
            </p>
            {review.body && <p className="whitespace-pre-line wrap-anywhere">{review.body}</p>}
            <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
              {day.format(new Date(review.at))}
              <Link href={`/report?${new URLSearchParams({ url: `${address}#review-${review.id}` })}`} aria-label={t("learn.reviews.reportName", { name: review.name })} className="inline-flex min-h-11 items-center underline underline-offset-4">{t("learn.reviews.report")}</Link>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
