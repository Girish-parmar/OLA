import { notFound } from "next/navigation";
import { z } from "zod";
import { InvoicePage } from "@/features/commerce/components/invoice";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../../guard";

export const metadata = pageMetadata("/learn/orders/[id]");

export default async function OrderInvoicePage({ params }: PageProps<"/learn/orders/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <Guard path="/learn/orders/[id]"><div className="mx-auto w-full max-w-2xl"><InvoicePage orderId={id} /></div></Guard>;
}
