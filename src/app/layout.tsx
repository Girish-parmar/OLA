import type { Metadata } from "next";
import { connection } from "next/server";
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

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Every page is made per visit, so its scripts can carry the nonce from src/proxy.ts (CR-1).
  await connection();
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
