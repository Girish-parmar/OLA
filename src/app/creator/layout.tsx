import type { ReactNode } from "react";
import { StaffShell } from "@/components/layout/staff-shell";
import { getViewer } from "@/features/access/services/viewer";
import { menuFor } from "@/lib/routes";
import { t } from "@/lib/i18n";

/** The menu only. Each page checks its own right. */
export default async function CreatorLayout({ children }: { children: ReactNode }) {
  const links = menuFor("/creator", (await getViewer())?.rights).map(({ href, title }) => ({ href, title: t(title) }));
  return <StaffShell links={links}>{children}</StaffShell>;
}
