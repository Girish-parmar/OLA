import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StaffShell } from "@/components/layout/staff-shell";
import { RequireRight } from "@/features/access/components/require-right";
import { getViewer } from "@/features/access/services/viewer";
import { t } from "@/lib/i18n";
import { COURSE_RIGHTS, LEGAL_RIGHTS, MESSAGE_RIGHTS, TICKET_RIGHTS } from "./rights";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const PAGES = [
  { href: "/admin/courses", title: t("review.title"), rights: COURSE_RIGHTS },
  { href: "/admin/tickets", title: t("desk.title"), rights: TICKET_RIGHTS },
  { href: "/admin/legal", title: t("staff.title"), rights: LEGAL_RIGHTS },
  { href: "/admin/messages", title: t("outbox.title"), rights: MESSAGE_RIGHTS },
];

/** Opens for anyone who may use at least one page. Each page then checks its own right. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  const links = PAGES.filter(({ rights }) => rights.some((right) => viewer?.rights.has(right)));
  return <StaffShell links={links}><RequireRight viewer={viewer} right={PAGES.flatMap(({ rights }) => rights)}>{children}</RequireRight></StaffShell>;
}
