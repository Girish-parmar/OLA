import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/features/catalogue/services/catalogue";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { courses, creators } = await getSitemapEntries();
  const address = (path: string) => new URL(path, env.siteUrl).href;
  return [
    ...["/", "/courses", "/about", "/contact"].map((path) => ({ url: address(path) })),
    ...courses.map((course) => ({ url: address(`/courses/${course.slug}`), lastModified: course.updated_at })),
    ...creators.map((slug) => ({ url: address(`/creators/${slug}`) })),
  ];
}
