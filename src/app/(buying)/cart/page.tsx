import { Cart } from "@/features/commerce/components/cart";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/cart");

export default function CartPage() {
  return <div className="grid grid-cols-1 gap-6"><h1 className="text-3xl font-extrabold">{t("cart.title")}</h1><Cart /></div>;
}
