import { notFound } from "next/navigation";
import { getCourse } from "@/features/catalogue/services/catalogue";
import { LessonPage } from "@/features/learning/components/lesson-page";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/learn/[course]/[lesson]");

export default async function Page({ params }: PageProps<"/learn/[course]/[lesson]">) {
  const { course: slug, lesson: id } = await params;
  const course = await getCourse(slug);
  const lesson = course?.sections.flatMap((section) => section.lessons).find((item) => item.id === id);
  if (!course || !lesson) notFound();
  return <LessonPage key={lesson.id} course={{ slug: course.slug, title: course.title, sections: course.sections }} lesson={lesson} />;
}
