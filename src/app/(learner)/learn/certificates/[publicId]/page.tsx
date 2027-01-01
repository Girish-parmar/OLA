import { notFound } from "next/navigation";
import { CertificatePage } from "@/features/certificates/components/certificate-page";
import { readCode } from "@/lib/certificate-code";
import { env } from "@/lib/env";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../../guard";

export const metadata = pageMetadata("/learn/certificates/[publicId]");

export default async function OneCertificatePage({ params }: PageProps<"/learn/certificates/[publicId]">) {
  const { publicId } = await params;
  const code = readCode(publicId);
  if (!code) notFound();
  return <Guard path="/learn/certificates/[publicId]"><div className="mx-auto w-full max-w-2xl"><CertificatePage publicId={code} site={env.siteUrl} /></div></Guard>;
}
