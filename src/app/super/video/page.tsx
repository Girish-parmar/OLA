import { VideoUsageFigures } from "@/features/reports/components/video-usage";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/super/video");

export default function VideoUsagePage() {
  return (
    <Guard path="/super/video">
      <div className="grid max-w-2xl gap-6">
        <h1 className="text-3xl font-extrabold">{t("usage.title")}</h1>
        <p className="text-muted">{t("usage.intro")}</p>
        <VideoUsageFigures />
      </div>
    </Guard>
  );
}
