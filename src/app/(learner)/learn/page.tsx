import { NewestCertificates } from "@/features/certificates/components/newest-certificates";
import { LearnerHome } from "@/features/learning/components/my-courses";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/learn");

export default function LearnPage() {
  return (
    <Guard path="/learn">
      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6"><h1 className="text-3xl font-extrabold">{t("learner.title")}</h1><LearnerHome /><NewestCertificates /></div>
    </Guard>
  );
}
