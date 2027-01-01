import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

// This only guides search engines. Private pages are protected by sign-in and the database.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/learn", "/creator$", "/creator/", "/admin", "/super", "/cart", "/checkout", "/orders/", "/unsubscribe"] },
    sitemap: new URL("/sitemap.xml", env.siteUrl).href,
  };
}
