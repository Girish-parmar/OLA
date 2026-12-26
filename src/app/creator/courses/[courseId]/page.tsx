import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CourseBuilder } from "@/features/authoring/components/course-builder";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("authoring.title") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BuilderPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  if (!UUID.test(courseId)) notFound();
  return <div className="max-w-2xl"><CourseBuilder courseId={courseId} /></div>;
}
