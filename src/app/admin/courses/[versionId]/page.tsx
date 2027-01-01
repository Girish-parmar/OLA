import { notFound } from "next/navigation";
import { getViewer } from "@/features/access/services/viewer";
import { Review } from "./review";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/admin/courses/[versionId]");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReviewPage({ params }: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await params;
  if (!UUID.test(versionId)) notFound();
  const viewer = await getViewer();
  return <Guard path="/admin/courses/[versionId]"><div className="max-w-2xl"><Review versionId={versionId} canPublish={viewer?.rights.has("course.publish") ?? false} /></div></Guard>;
}
