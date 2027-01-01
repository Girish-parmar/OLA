"use client";

import { BookOpen, Ellipsis, House, LifeBuoy, type LucideIcon, Receipt } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { LEARNER_MENU, ROUTES } from "@/lib/routes";

type Path = (typeof LEARNER_MENU)[number];
// Seven names do not fit on a phone. These four have a tab, and the others are behind "More".
const TABS: Partial<Record<Path, LucideIcon>> = { "/learn": House, "/learn/courses": BookOpen, "/learn/orders": Receipt, "/learn/support": LifeBuoy };
const tab = "flex min-h-14 flex-auto flex-col items-center justify-center gap-0.5 text-sm font-semibold whitespace-nowrap";
const name = (path: Path) => t(path === "/learn" ? "learner.home" : ROUTES[path].title);

/** The page itself, or one below it: an invoice belongs to Orders. */
const isHere = (path: Path, here: string) => here === path || (path !== "/learn" && here.startsWith(`${path}/`));

export function LearnerSidebar() {
  const here = usePathname();
  return (
    <nav aria-label={t("learner.menu")} className="hidden w-48 shrink-0 content-start py-8 pl-4 lg:grid print:hidden">
      {LEARNER_MENU.map((path) => (
        <Link key={path} href={path} aria-current={isHere(path, here) ? "page" : undefined} className={cn("inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline", isHere(path, here) && "text-primary underline")}>{name(path)}</Link>
      ))}
    </nav>
  );
}

export function LearnerTabs() {
  const here = usePathname();
  const [open, setOpen] = useState(false);
  const more = LEARNER_MENU.filter((path) => !TABS[path]);
  return (
    <nav aria-label={t("learner.menu")} className="sticky bottom-0 flex border-t border-line bg-surface lg:hidden print:hidden">
      {LEARNER_MENU.map((path) => {
        const Icon = TABS[path];
        return Icon && <Link key={path} href={path} aria-current={isHere(path, here) ? "page" : undefined} className={cn(tab, isHere(path, here) && "text-primary underline underline-offset-4")}><Icon aria-hidden className="size-5" />{name(path)}</Link>;
      })}
      <Dialog open={open} onOpenChange={setOpen} title={t("learner.more")} description={t("learner.moreBody")}
        trigger={<button type="button" className={cn(tab, more.some((path) => isHere(path, here)) && "text-primary underline underline-offset-4")}><Ellipsis aria-hidden className="size-5" />{t("learner.more")}</button>}>
        <ul className="grid">
          {more.map((path) => <li key={path} className="border-b border-line last:border-0"><Link href={path} aria-current={isHere(path, here) ? "page" : undefined} onClick={() => setOpen(false)} className="flex min-h-11 items-center font-semibold">{name(path)}</Link></li>)}
        </ul>
      </Dialog>
    </nav>
  );
}
