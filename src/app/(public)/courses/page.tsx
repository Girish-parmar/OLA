import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { StateMessage } from "@/components/ui/state-message";
import { CourseList } from "@/features/catalogue/components/course-list";
import { FilterForm } from "@/features/catalogue/components/filter-form";
import { filtersSchema, filtersToHref, listCategories, PAGE_SIZE, searchCourses } from "@/features/catalogue/services/catalogue";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t("catalogue.title"),
  description: t("catalogue.description"),
  alternates: { canonical: "/courses" },
};

export default async function CataloguePage({ searchParams }: PageProps<"/courses">) {
  const filters = filtersSchema.parse(await searchParams);
  const [{ courses, total }, categories] = await Promise.all([searchCourses(filters), listCategories()]);
  return (
    <div className="grid gap-8">
      <h1 className="text-3xl font-extrabold">{t("catalogue.title")}</h1>
      <FilterForm filters={filters} categories={categories} />
      {courses.length > 0 ? (
        <section className="grid gap-6">
          <h2 className="text-xl font-semibold">{total === 1 ? t("catalogue.count.one") : t("catalogue.count.many", { count: total })}</h2>
          <CourseList courses={courses} />
          <Pagination page={filters.page} pages={Math.ceil(total / PAGE_SIZE)} hrefFor={(page) => filtersToHref({ ...filters, page })} />
        </section>
      ) : (
        <StateMessage
          title={t("catalogue.empty.title")}
          body={t("catalogue.empty.body")}
          action={<Button asChild variant="secondary"><Link href="/courses">{t("catalogue.filter.clear")}</Link></Button>}
        />
      )}
    </div>
  );
}
