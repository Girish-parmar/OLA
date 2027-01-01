import type { Metadata } from "next";
import { t } from "./i18n";
import { ROUTES, type RoutePath } from "./routes";

/** Title and search engine rules from the page list. `more` adds to them. */
export function pageMetadata(path: RoutePath, more: Metadata = {}): Metadata {
  const route: { title: Parameters<typeof t>[0]; indexable?: true; rights?: readonly string[] } = ROUTES[path];
  return {
    title: t(route.title),
    ...(route.indexable ? { alternates: { canonical: path } } : { robots: route.rights ? { index: false, follow: false } : { index: false } }),
    ...more,
  };
}
