import type { Metadata } from "next";
import { ResetRequestForm } from "@/features/identity/components/forms";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("identity.reset.title"), robots: { index: false } };

export default function Page() {
  return <ResetRequestForm />;
}
