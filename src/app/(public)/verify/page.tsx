import { CodeForm } from "@/features/certificates/components/verify";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/verify", { description: t("certificate.checkIntro") });

export default function VerifyPage() {
  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-1 gap-4">
      <h1 className="text-3xl font-extrabold">{t("certificate.check")}</h1>
      <p>{t("certificate.checkIntro")}</p>
      <CodeForm />
    </div>
  );
}
