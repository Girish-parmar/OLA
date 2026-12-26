"use client";

import { SiteShell } from "@/components/layout/site-shell";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <SiteShell>
      <StateMessage level="h1" title={t("error.server.title")} body={t("error.server.body")} action={<Button onClick={reset}>{t("error.server.action")}</Button>} />
    </SiteShell>
  );
}
