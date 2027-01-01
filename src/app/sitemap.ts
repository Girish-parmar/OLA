import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/features/catalogue/services/catalogue";
import { listPolicies } from "@/features/legal/services/policies";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ courses, creators }, policies] = await Promise.all([getSitemapEntries(), listPolicies()]);
  const address = (path: string) => new URL(path, env.siteUrl).href;
  return [
    ...["/", "/courses", "/about", "/contact", "/report", "/grievance"].map((path) => ({ url: address(path) })),
    ...policies.map((policy) => ({ url: address(`/legal/${policy.kind}`), lastModified: policy.effective_at })),
    ...courses.map((course) => ({ url: address(`/courses/${course.slug}`), lastModified: course.updated_at })),
    ...creators.map((slug) => ({ url: address(`/creators/${slug}`) })),
  ];
}
