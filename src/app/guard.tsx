import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { getViewer } from "@/features/access/services/viewer";
import { t } from "@/lib/i18n";
import { ROUTES, type RoutePath, safeNext, withNext } from "@/lib/routes";

/** Shows a page only to those the page list names. This is for clear screens: the database protects the data itself. */
export async function Guard({ path, children }: { path: RoutePath; children: ReactNode }) {
  const route = ROUTES[path];
  const rights: readonly string[] | null = "rights" in route ? route.rights : null;
  const viewer = await getViewer();
  // src/proxy.ts has already sent signed-out visitors to sign-in. This is what remains when sign-in cannot be reached.
  if (!viewer) return <StateMessage level="h1" title={t("access.signedOut.title")} body={t("access.signedOut.body")} action={<Button asChild><Link href="/sign-in">{t("nav.signIn")}</Link></Button>} />;
  if (rights) {
    if (viewer.needsSecondStep) redirect(withNext("/two-step", safeNext((await headers()).get("x-page"))));
    if (!rights.some((right) => viewer.rights.has(right))) return <StateMessage level="h1" title={t("access.denied.title")} body={t("access.denied.body")} />;
  }
  return children;
}
