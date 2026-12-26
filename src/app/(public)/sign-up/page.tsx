import type { Metadata } from "next";
import { SignUpForm } from "@/features/identity/components/forms";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("identity.signUp.title"), robots: { index: false } };

export default function Page() {
  return <SignUpForm />;
}
