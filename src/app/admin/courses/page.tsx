import { ReviewQueue } from "@/features/authoring/components/review-queue";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/admin/courses");

export default function ReviewQueuePage() {
  return (
    <Guard path="/admin/courses">
      <div className="grid max-w-2xl gap-6">
        <h1 className="text-3xl font-extrabold">{t("review.title")}</h1>
        <p className="text-muted">{t("review.intro")}</p>
        <ReviewQueue />
      </div>
    </Guard>
  );
}
