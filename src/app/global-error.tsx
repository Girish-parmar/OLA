"use client";

import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import "./globals.css";

/** Used only when the root layout itself fails. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body className="p-4">
        <title>{t("error.server.title")}</title>
        <StateMessage level="h1" title={t("error.server.title")} body={t("error.server.body")} action={<Button onClick={reset}>{t("error.server.action")}</Button>} />
      </body>
    </html>
  );
}
