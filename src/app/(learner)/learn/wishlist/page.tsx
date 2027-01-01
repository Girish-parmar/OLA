import { Wishlist } from "@/features/learning/components/wishlist";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../../guard";

export const metadata = pageMetadata("/learn/wishlist");

export default function WishlistPage() {
  return (
    <Guard path="/learn/wishlist">
      <div className="mx-auto grid w-full max-w-xl grid-cols-1 gap-6"><h1 className="text-3xl font-extrabold">{t("wishlist.title")}</h1><Wishlist /></div>
    </Guard>
  );
}
