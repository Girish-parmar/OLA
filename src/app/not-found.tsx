import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { NoteBrokenLink } from "@/features/traffic/components/note-broken-link";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("error.notFound.title") };

export default function NotFound() {
  return (
    <SiteShell>
      <NoteBrokenLink />
      <StateMessage level="h1" title={t("error.notFound.title")} body={t("error.notFound.body")} action={<Button asChild><Link href="/courses">{t("error.notFound.action")}</Link></Button>} />
    </SiteShell>
  );
}
