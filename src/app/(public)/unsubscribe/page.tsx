import { Unsubscribe } from "@/features/notifications/components/unsubscribe";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/unsubscribe", { referrer: "no-referrer" });

/** Opening the page changes nothing, because mail scanners open every link. The button does. */
export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const { token } = await searchParams;
  return <div className="mx-auto grid w-full max-w-md gap-4"><Unsubscribe token={typeof token === "string" ? token : ""} /></div>;
}
