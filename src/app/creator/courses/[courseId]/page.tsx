import { notFound } from "next/navigation";
import { CourseBuilder } from "@/features/authoring/components/course-builder";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/creator/courses/[courseId]");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BuilderPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  if (!UUID.test(courseId)) notFound();
  return <Guard path="/creator/courses/[courseId]"><div className="max-w-2xl"><CourseBuilder courseId={courseId} /></div></Guard>;
}
