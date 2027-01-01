import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoursePage } from "@/features/catalogue/components/course-page";
import { BuyButton } from "@/features/commerce/components/buy-button";
import { getCommerceDetails } from "@/features/commerce/services/details";
import { getCourse } from "@/features/catalogue/services/catalogue";
import { CourseReviews } from "@/features/learning/components/course-reviews";
import { WishButton } from "@/features/learning/components/wishlist";
import { getReviews } from "@/features/learning/services/reviews";
import { env } from "@/lib/env";
import { t } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/courses/[slug]">): Promise<Metadata> {
  const course = await getCourse((await params).slug);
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
  const course = await getCourse((await params).slug);
  if (!course) notFound();
  const free = course.price_paise === 0;
  const [details, reviews] = await Promise.all([free ? null : getCommerceDetails(), getReviews(course.slug)]);
  const open = free || details?.open === true;
  const note = open ? details && t("course.refund", { days: details.refundDays, percent: details.refundMaxWatched }) : t("course.notOpen");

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
      {/* eslint-disable-next-line react/no-danger -- JSON made here, with "<" escaped so it cannot close the tag */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c") }} />
      <CoursePage course={course} note={note} save={<WishButton slug={course.slug} />} reviews={<CourseReviews reviews={reviews} address={`${env.siteUrl}/courses/${course.slug}`} />} buy={<BuyButton slug={course.slug} free={free} open={open} />} />
    </>
  );
}
