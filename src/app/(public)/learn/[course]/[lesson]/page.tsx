import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCourse } from "@/features/catalogue/services/catalogue";
import { Player } from "@/features/learning/components/player";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("player.title"), robots: { index: false } };

export default async function LessonPage({ params }: PageProps<"/learn/[course]/[lesson]">) {
  const { course: slug, lesson: id } = await params;
  const course = await getCourse(slug);
  const lessons = course?.sections.flatMap((section) => section.lessons) ?? [];
  const lesson = lessons.find((item) => item.id === id && item.type === "video");
  if (!course || !lesson) notFound();

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <div className="grid gap-1">
        <p><Link href={`/courses/${course.slug}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("player.back")}: {course.title}</Link></p>
        <h1 className="text-2xl font-extrabold wrap-anywhere">{lesson.title}</h1>
      </div>
      {/* The server action decides who may watch. */}
      <Player key={lesson.id} lessonId={lesson.id} title={lesson.title} />
      <section className="grid gap-2">
        <h2 className="text-xl font-bold">{t("player.lessons")}</h2>
        <ol className="rounded-card border border-line bg-surface">
          {lessons.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 last:border-0">
              {item.is_preview && item.type === "video"
                ? <Link href={`/learn/${course.slug}/${item.id}`} aria-current={item.id === lesson.id ? "page" : undefined} className="inline-flex min-h-11 min-w-0 items-center font-semibold underline underline-offset-4 wrap-anywhere">{item.title}</Link>
                : <><span className="min-h-11 min-w-0 content-center wrap-anywhere">{item.title}</span><span className="text-sm text-muted">{t("player.locked")}</span></>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
