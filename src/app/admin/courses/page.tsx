import type { Metadata } from "next";
import { ReviewQueue } from "@/features/authoring/components/review-queue";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("review.title") };

export default function ReviewQueuePage() {
  return (
    <div className="grid max-w-2xl gap-6">
      <h1 className="text-3xl font-extrabold">{t("review.title")}</h1>
      <p className="text-muted">{t("review.intro")}</p>
      <ReviewQueue />
    </div>
  );
}
