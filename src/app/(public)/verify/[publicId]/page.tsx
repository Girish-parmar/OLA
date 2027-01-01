import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/features/access/services/viewer";
import { CodeForm, VerifyResult } from "@/features/certificates/components/verify";
import { readCode } from "@/lib/certificate-code";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/verify/[publicId]");

export default async function VerifyOnePage({ params }: PageProps<"/verify/[publicId]">) {
  const { publicId } = await params;
  const code = readCode(publicId);
  if (!code) notFound();
  if (code !== publicId) redirect(`/verify/${code}`);
  const viewer = await getViewer();
  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-1 gap-6">
      <h1 className="text-3xl font-extrabold">{t("certificate.check")}</h1>
      <VerifyResult publicId={code} mayRevoke={viewer !== null && !viewer.needsSecondStep && viewer.rights.has("certificate.edit")} />
      <CodeForm />
    </div>
  );
}
