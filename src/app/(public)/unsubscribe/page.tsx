import type { Metadata } from "next";
import { Unsubscribe } from "@/features/notifications/components/unsubscribe";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("unsubscribe.title"), robots: { index: false }, referrer: "no-referrer" };

/** Opening the page changes nothing, because mail scanners open every link. The button does. */
export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const { token } = await searchParams;
  return <div className="mx-auto grid w-full max-w-md gap-4"><Unsubscribe token={typeof token === "string" ? token : ""} /></div>;
}
