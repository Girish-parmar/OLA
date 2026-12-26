import type { Metadata } from "next";
import { VideoLessons } from "@/features/authoring/components/video-lessons";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("authoring.title") };

export default function CreatorCoursesPage() {
  return (
    <div className="grid max-w-2xl gap-6">
      <h1 className="text-3xl font-extrabold">{t("authoring.title")}</h1>
      <p className="text-muted">{t("authoring.intro")}</p>
      <VideoLessons />
    </div>
  );
}
