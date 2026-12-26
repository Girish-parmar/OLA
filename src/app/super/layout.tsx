import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StaffShell } from "@/components/layout/staff-shell";
import { RequireRight } from "@/features/access/components/require-right";
import { getViewer } from "@/features/access/services/viewer";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const RIGHT = "admin.assign";

export default async function SuperLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  const links = viewer?.rights.has(RIGHT)
    ? [{ href: "/super/roles", title: t("access.people") }, { href: "/super/roles/rights", title: t("access.rights") }, { href: "/super/video", title: t("usage.title") }]
    : [];
  return <StaffShell links={links}><RequireRight viewer={viewer} right={RIGHT}>{children}</RequireRight></StaffShell>;
}
