import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StaffShell } from "@/components/layout/staff-shell";
import { RequireRight } from "@/features/access/components/require-right";
import { getViewer } from "@/features/access/services/viewer";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const RIGHT = "course.create";

export default async function CreatorLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  const links = viewer?.rights.has(RIGHT) ? [{ href: "/creator/courses", title: t("authoring.title") }] : [];
  return <StaffShell links={links}><RequireRight viewer={viewer} right={RIGHT}>{children}</RequireRight></StaffShell>;
}
