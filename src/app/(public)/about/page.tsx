import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/about", { description: t("about.description") });

export default function AboutPage() {
  return (
    <div className="grid max-w-prose gap-4">
      <h1 className="text-3xl font-extrabold">{t("about.title")}</h1>
      <p>{t("about.body1")}</p>
      <p>{t("about.body2")}</p>
    </div>
  );
}
