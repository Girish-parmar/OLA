import type { ReactNode } from "react";
import { RequireRight } from "@/features/access/components/require-right";
import { getViewer } from "@/features/access/services/viewer";
import { COURSE_RIGHTS } from "../rights";

export default async function CoursesLayout({ children }: { children: ReactNode }) {
  return <RequireRight viewer={await getViewer()} right={COURSE_RIGHTS}>{children}</RequireRight>;
}
