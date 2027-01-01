import { getViewer } from "@/features/access/services/viewer";
import { RefundDesk } from "@/features/commerce/components/refund-desk";
import { getCommerceDetails } from "@/features/commerce/services/details";
import { t } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { Guard } from "../../guard";

export const metadata = pageMetadata("/admin/refunds");

export default async function RefundsPage() {
  const [viewer, details] = await Promise.all([getViewer(), getCommerceDetails()]);
  return (
    <Guard path="/admin/refunds">
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("refunds.title")}</h1>
        <RefundDesk canDecide={viewer?.rights.has("order.refund") ?? false} details={details} />
      </div>
    </Guard>
  );
}
