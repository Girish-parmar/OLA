import { WaitingQuestions } from "@/features/learning/components/waiting-questions";
import { CreatorHome } from "@/features/reports/components/creator-home";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../guard";

export const metadata = pageMetadata("/creator");

export default function CreatorHomePage() {
  return (
    <Guard path="/creator">
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("creatorHome.title")}</h1>
        <CreatorHome questions={<WaitingQuestions />} />
      </div>
    </Guard>
  );
}
