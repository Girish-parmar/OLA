"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

/** Sidebar on desktop, a row of links on a phone. Pass only the links this person may open. */
export function StaffShell({ links, children }: { links: { href: string; title: string }[]; children: ReactNode }) {
  const path = usePathname();
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a href="#content" className="sr-only z-10 rounded-control bg-primary px-4 py-3 text-on-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t("nav.skip")}</a>
      <header className="border-b border-line bg-surface px-4 py-2 lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0 lg:py-6">
        <Link href="/" aria-label={t("nav.home")} className="inline-flex min-h-11 items-center font-heading text-lg leading-tight font-extrabold text-primary">{t("app.name")}</Link>
        {links.length > 0 && (
          <nav aria-label={t("nav.main")} className="flex flex-wrap gap-x-6 lg:mt-6 lg:grid">
            {links.map((link) => (
              <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined}
                className={cn("inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline", path === link.href && "text-primary underline")}>
                {link.title}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main id="content" tabIndex={-1} className="w-full min-w-0 max-w-6xl flex-1 px-4 py-8 outline-none lg:px-8">{children}</main>
      <Toaster />
    </div>
  );
}
