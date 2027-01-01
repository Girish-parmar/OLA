import { MyOrders } from "@/features/commerce/components/my-orders";
import { getCommerceDetails } from "@/features/commerce/services/details";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/learn/orders");

export default async function OrdersPage() {
  const details = await getCommerceDetails();
  return (
    <Guard path="/learn/orders">
      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6"><h1 className="text-3xl font-extrabold">{t("orders.title")}</h1><MyOrders details={details} /></div>
    </Guard>
  );
}
