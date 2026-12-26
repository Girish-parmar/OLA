import type { Metadata } from "next";
import { SignInForm } from "@/features/identity/components/forms";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("identity.signIn.title"), robots: { index: false } };

export default function Page() {
  return <SignInForm />;
}
