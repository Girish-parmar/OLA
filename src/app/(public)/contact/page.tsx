import type { Metadata } from "next";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("contact.title"), description: t("contact.description"), alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return (
    <div className="grid max-w-prose gap-4">
      <h1 className="text-3xl font-extrabold">{t("contact.title")}</h1>
      <p>{t("contact.body")}</p>
    </div>
  );
}
