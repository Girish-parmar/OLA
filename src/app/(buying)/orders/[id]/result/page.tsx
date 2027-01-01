import { notFound } from "next/navigation";
import { z } from "zod";
import { OrderResult } from "@/features/commerce/components/order-result";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../../guard";

export const metadata = pageMetadata("/orders/[id]/result");

export default async function ResultPage({ params }: PageProps<"/orders/[id]/result">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <Guard path="/orders/[id]/result"><OrderResult id={id} /></Guard>;
}
