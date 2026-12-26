import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { CoursePage } from "@/features/catalogue/components/course-page";
import { getCourse } from "@/features/catalogue/services/catalogue";
import { env } from "@/lib/env";
import { t } from "@/lib/i18n";

// Pages are made on the first visit and kept. P5 refreshes them when a course changes.
export const revalidate = 300;
export const generateStaticParams = () => [];

const readCourse = cache(getCourse);

export async function generateMetadata({ params }: PageProps<"/courses/[slug]">): Promise<Metadata> {
  const course = await readCourse((await params).slug);
  if (!course) return {};
  const description = course.subtitle ?? course.description?.slice(0, 160) ?? t("app.description");
  return {
    title: course.title,
    description,
    alternates: { canonical: `/courses/${course.slug}` },
    openGraph: { type: "website", siteName: t("app.name"), title: course.title, description, url: `/courses/${course.slug}` },
  };
}

export default async function Page({ params }: PageProps<"/courses/[slug]">) {
  const course = await readCourse((await params).slug);
  if (!course) notFound();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.subtitle ?? course.description ?? course.title,
    url: `${env.siteUrl}/courses/${course.slug}`,
    inLanguage: course.language,
    provider: { "@type": "Organization", name: t("app.name"), url: env.siteUrl },
    offers: { "@type": "Offer", category: course.price_paise === 0 ? "Free" : "Paid", price: (course.price_paise / 100).toFixed(2), priceCurrency: "INR" },
  };
  return (
    <>
      {/* "<" is escaped so course text can never close the script tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c") }} />
      <CoursePage course={course} />
    </>
  );
}
