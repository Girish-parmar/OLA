import type { Metadata } from "next";
import { VideoUsageFigures } from "@/features/reports/components/video-usage";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("usage.title") };

export default function VideoUsagePage() {
  return (
    <div className="grid max-w-2xl gap-6">
      <h1 className="text-3xl font-extrabold">{t("usage.title")}</h1>
      <p className="text-muted">{t("usage.intro")}</p>
      <VideoUsageFigures />
    </div>
  );
}
