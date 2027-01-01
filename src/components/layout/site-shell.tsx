import Link from "next/link";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import { LearnerSidebar, LearnerTabs } from "./learner-menu";

const link = "inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline";

/** `learner` adds the learner's own menu. `minimal` leaves out the menus, so nothing distracts from paying. */
export function SiteShell({ children, account, learner, minimal }: { children: ReactNode; account?: ReactNode; learner?: boolean; minimal?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#content" className="sr-only z-10 rounded-control bg-primary px-4 py-3 text-on-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t("nav.skip")}</a>
      <header className="border-b border-line bg-surface print:hidden">
        {/* Rows are set by screen width, not by wrapping, so the page does not jump when fonts load. */}
        <div className="mx-auto flex max-w-6xl flex-col items-start px-4 py-2 min-[30rem]:flex-row min-[30rem]:items-center min-[30rem]:justify-between">
          <Link href="/" aria-label={t("nav.home")} className="inline-flex min-h-11 items-center font-heading text-lg leading-tight font-extrabold text-primary">{t("app.name")}</Link>
          {!minimal && <nav aria-label={t("nav.main")} className="flex gap-3 whitespace-nowrap min-[40rem]:gap-6">
            <Link href="/courses" className={link}>{t("nav.courses")}</Link>
            <Link href="/verify" className={`${link} max-[55rem]:hidden`}>{t("certificate.check")}</Link>
            <Link href="/contact" className={link}>{t("nav.contact")}</Link>
            {account ?? <Link href="/sign-in" className={link}>{t("nav.signIn")}</Link>}
          </nav>}
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-6xl flex-1">
        {learner && <LearnerSidebar />}
        <main id="content" tabIndex={-1} className="w-full min-w-0 flex-1 px-4 py-8 outline-none">{children}</main>
      </div>
      <footer className="border-t border-line bg-surface print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6">
          <p className="text-sm text-muted">{t("footer.note")}</p>
          {!minimal && <nav aria-label={t("nav.footer")} className="flex flex-wrap gap-x-6">
            <Link href="/courses" className={link}>{t("nav.courses")}</Link>
            <Link href="/about" className={link}>{t("nav.about")}</Link>
            <Link href="/contact" className={link}>{t("nav.contact")}</Link>
            <Link href="/verify" className={link}>{t("certificate.check")}</Link>
            <Link href="/legal/terms" className={link}>{t("legal.terms")}</Link>
            <Link href="/legal/privacy" className={link}>{t("legal.privacy")}</Link>
            <Link href="/report" className={link}>{t("report.title")}</Link>
            <Link href="/grievance" className={link}>{t("grievance.link")}</Link>
          </nav>}
        </div>
      </footer>
      {learner && <LearnerTabs />}
    </div>
  );
}
