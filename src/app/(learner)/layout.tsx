import type { ReactNode } from "react";
import { SiteLayout } from "../site-layout";

export default function LearnerLayout({ children }: { children: ReactNode }) {
  return <SiteLayout learner>{children}</SiteLayout>;
}
