import type { Metadata } from "next";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("about.title"), description: t("about.description"), alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <div className="grid max-w-prose gap-4">
      <h1 className="text-3xl font-extrabold">{t("about.title")}</h1>
      <p>{t("about.body1")}</p>
      <p>{t("about.body2")}</p>
    </div>
  );
}
