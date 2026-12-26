import type { Metadata } from "next";
import type { ReactNode } from "react";
import { env } from "@/lib/env";
import { t } from "@/lib/i18n";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: { default: t("app.name"), template: `%s | ${t("app.name")}` },
  description: t("app.description"),
  openGraph: { type: "website", siteName: t("app.name"), locale: "en_IN" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
