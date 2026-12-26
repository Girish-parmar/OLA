import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { TwoStep } from "@/features/identity/components/two-step";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("identity.twoStep.title"), robots: { index: false } };

export default async function TwoStepPage() {
  const signedIn = (await cookies()).getAll().some(({ name }) => name.includes("-auth-token"));
  if (signedIn) return <TwoStep />;
  return <StateMessage level="h1" title={t("access.signedOut.title")} body={t("access.signedOut.body")} action={<Button asChild><Link href="/sign-in">{t("nav.signIn")}</Link></Button>} />;
}
