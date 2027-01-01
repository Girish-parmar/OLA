import { MyCertificates } from "@/features/certificates/components/my-certificates";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/learn/certificates");

export default function CertificatesPage() {
  return (
    <Guard path="/learn/certificates">
      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6"><h1 className="text-3xl font-extrabold">{t("certificate.mine")}</h1><MyCertificates /></div>
    </Guard>
  );
}
