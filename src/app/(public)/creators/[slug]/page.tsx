import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pagination } from "@/components/ui/pagination";
import { CourseList } from "@/features/catalogue/components/course-list";
import { filtersSchema, getCreatorPage, PAGE_SIZE } from "@/features/catalogue/services/catalogue";
import { t } from "@/lib/i18n";

type Props = PageProps<"/creators/[slug]">;

async function read({ params, searchParams }: Props) {
  const { page } = filtersSchema.parse(await searchParams);
  const result = await getCreatorPage((await params).slug, page);
  return result && result.courses.length > 0 ? { ...result, page } : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const result = await read(props);
  if (!result) return {};
  const { name, slug } = result.creator;
  const description = t("creator.description", { name });
  const url = result.page === 1 ? `/creators/${slug}` : `/creators/${slug}?page=${result.page}`;
  return { title: name, description, alternates: { canonical: url }, openGraph: { type: "profile", siteName: t("app.name"), title: name, description, url } };
}

export default async function CreatorPage(props: Props) {
  const result = await read(props);
  if (!result) notFound();
  const { creator, courses, page } = result;
  return (
    <div className="grid gap-8">
      <div className="margin-rule -mt-8 py-8 pl-12">
        <h1 className="text-4xl font-extrabold wrap-anywhere">{creator.name}</h1>
      </div>
      <section className="grid gap-6">
        <h2 className="text-2xl font-semibold">{creator.course_count === 1 ? t("catalogue.count.one") : t("catalogue.count.many", { count: creator.course_count })}</h2>
        <CourseList courses={courses} />
        <Pagination page={page} pages={Math.ceil(creator.course_count / PAGE_SIZE)} hrefFor={(next) => `/creators/${creator.slug}${next === 1 ? "" : `?page=${next}`}`} />
      </section>
    </div>
  );
}
