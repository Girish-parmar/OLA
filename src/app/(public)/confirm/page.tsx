import { notFound } from "next/navigation";
import { ConfirmLink } from "@/features/identity/components/forms";
import { pageMetadata } from "@/lib/page-metadata";

// The token is in the address, so it must not leak through links or search engines.
export const metadata = pageMetadata("/confirm", { referrer: "no-referrer" });

export default async function ConfirmPage({ searchParams }: PageProps<"/confirm">) {
  const { token_hash: tokenHash, type } = await searchParams;
  if (typeof tokenHash !== "string" || !/^[A-Za-z0-9_-]{10,200}$/.test(tokenHash) || (type !== "email" && type !== "recovery")) notFound();
  return <ConfirmLink tokenHash={tokenHash} type={type} />;
}
