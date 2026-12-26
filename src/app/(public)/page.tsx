import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BlankBook } from "@/features/catalogue/components/blank-book";
import { CourseList } from "@/features/catalogue/components/course-list";
import { SearchForm } from "@/features/catalogue/components/search-form";
import { listCategories, searchCourses } from "@/features/catalogue/services/catalogue";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { alternates: { canonical: "/" } };
// P5 adds a refresh as soon as a course is published.
export const revalidate = 300;

const QUESTIONS = ["phone", "access", "certificate", "price"] as const;

export default async function HomePage() {
  const [featured, newest, categories] = await Promise.all([
    searchCourses({}, { featured: true, pageSize: 3 }),
    searchCourses({}, { pageSize: 9 }),
    listCategories(),
  ]);
  // A featured course is not repeated under "New courses".
  const shown = new Set(featured.courses.map((course) => course.slug));
  const others = newest.courses.filter((course) => !shown.has(course.slug)).slice(0, 6);
  return (
    <div className="grid gap-12">
      <section className="margin-rule -mx-4 -mt-8 grid items-center gap-8 border-b border-line py-8 pr-4 pl-12 sm:py-16 lg:grid-cols-[1fr_auto] lg:pr-16">
        <div className="grid gap-8">
          <div className="grid max-w-2xl gap-4">
            <h1 className="text-4xl font-extrabold">{t("home.title")}</h1>
            <p className="text-lg">{t("home.lead")}</p>
          </div>
          <SearchForm />
        </div>
        <BlankBook />
      </section>

      {featured.courses.length > 0 && (
        <section className="grid gap-6">
          <h2 className="text-2xl font-semibold">{t("home.featured")}</h2>
          <CourseList courses={featured.courses} />
        </section>
      )}

      {others.length > 0 && (
        <section className="grid gap-6">
          <h2 className="text-2xl font-semibold">{t("home.newest")}</h2>
          <CourseList courses={others} />
        </section>
      )}

      {newest.courses.length > 0 && (
        <Button asChild variant="secondary" className="justify-self-start"><Link href="/courses">{t("home.all")}</Link></Button>
      )}

      {categories.length > 0 && (
        <section className="grid gap-4">
          <h2 className="text-2xl font-semibold">{t("home.categories")}</h2>
          <ul className="flex flex-wrap gap-3">
            {categories.map((category) => (
              <li key={category.slug}><Button asChild variant="secondary"><Link href={`/courses?category=${category.slug}`}>{category.name}</Link></Button></li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-4">
        <h2 className="text-2xl font-semibold">{t("home.faq")}</h2>
        <div className="max-w-2xl divide-y divide-line rounded-card border border-line bg-surface">
          {QUESTIONS.map((question) => (
            <details key={question}>
              <summary className="min-h-11 p-4 font-semibold">{t(`home.faq.${question}.q`)}</summary>
              <p className="px-4 pb-4 text-muted">{t(`home.faq.${question}.a`)}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
