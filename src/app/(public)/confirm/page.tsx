import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConfirmLink } from "@/features/identity/components/forms";
import { t } from "@/lib/i18n";

// The token is in the address, so it must not leak through links or search engines.
export const metadata: Metadata = { title: t("identity.confirm.title"), robots: { index: false }, referrer: "no-referrer" };

export default async function ConfirmPage({ searchParams }: PageProps<"/confirm">) {
  const { token_hash: tokenHash, type } = await searchParams;
  if (typeof tokenHash !== "string" || !/^[A-Za-z0-9_-]{10,200}$/.test(tokenHash) || (type !== "email" && type !== "recovery")) notFound();
  return <ConfirmLink tokenHash={tokenHash} type={type} />;
}
