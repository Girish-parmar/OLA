import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { SignUpForm } from "@/features/identity/components/forms";
import { isOn } from "@/features/traffic/services/site-rules";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { ROUTES } from "@/lib/routes";

export const metadata = pageMetadata("/sign-up");

export default async function Page() {
  if (await isOn(ROUTES["/sign-up"].flag)) return <SignUpForm />;
  return <StateMessage level="h1" title={t("signUpClosed.title")} body={t("signUpClosed.body")} action={<Button asChild><Link href="/sign-in">{t("nav.signIn")}</Link></Button>} />;
}
