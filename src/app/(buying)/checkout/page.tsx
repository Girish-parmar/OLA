import { Checkout } from "@/features/commerce/components/checkout";
import { getCommerceDetails } from "@/features/commerce/services/details";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/checkout");

export default async function CheckoutPage() {
  const details = await getCommerceDetails();
  return (
    <Guard path="/checkout">
      <div className="grid grid-cols-1 gap-6"><h1 className="text-3xl font-extrabold">{t("checkout.title")}</h1><Checkout details={details} /></div>
    </Guard>
  );
}
