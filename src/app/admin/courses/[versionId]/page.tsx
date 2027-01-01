import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getViewer } from "@/features/access/services/viewer";
import { t } from "@/lib/i18n";
import { Review } from "./review";

export const metadata: Metadata = { title: t("review.title") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReviewPage({ params }: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await params;
  if (!UUID.test(versionId)) notFound();
  const viewer = await getViewer();
  return <div className="max-w-2xl"><Review versionId={versionId} canPublish={viewer?.rights.has("course.publish") ?? false} /></div>;
}
