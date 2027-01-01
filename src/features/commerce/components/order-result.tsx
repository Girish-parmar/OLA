"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { useOrder } from "../hooks/use-orders";

export function OrderResult({ id }: { id: string }) {
  const query = useOrder(id);
  const order = query.data;
  if (query.isError) return <StateMessage level="h1" title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (order === undefined) return <><h1 className="sr-only">{t("result.title")}</h1><p role="status">{t("ui.loading")}</p></>;
  const orders = <Button asChild variant="secondary"><Link href="/learn/orders">{t("orders.title")}</Link></Button>;
  if (order === null) return <StateMessage level="h1" title={t("result.missing")} body={t("result.missingBody")} action={orders} />;
  // Free orders have no number worth showing to a bank, but the number helps support.
  const about = t("result.about", { number: order.number, total: order.total_paise ? formatPaise(order.total_paise) : t("checkout.free") });
  if (order.status === "pending" || order.status === "created") return <div aria-live="polite"><StateMessage level="h1" title={t("result.waiting")} body={`${t("result.waitingBody")} ${about}`} action={orders} /></div>;
  if (order.status === "failed" || order.status === "expired") return <StateMessage level="h1" title={t("result.failed")} body={`${t("result.failedBody")} ${about}`} action={<Button asChild><Link href="/courses">{t("cart.browse")}</Link></Button>} />;
  const held = order.items.some(({ refund }) => refund);
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid gap-2">
        <h1 className="text-3xl font-extrabold">{t(held ? "result.held" : "result.paid")}</h1>
        <p role="status">{about}</p>
        {held && <p>{t("result.heldBody")}</p>}
      </div>
      <ul className="grid grid-cols-1 gap-3">
        {order.items.map((item) => (
          <li key={item.id} className="grid justify-items-start gap-3 rounded-card border border-line bg-surface p-4">
            <h2 className="font-semibold wrap-anywhere">{item.title}</h2>
            {item.href && !item.refund && <Button asChild><Link href={item.href} aria-label={`${t("orders.start")}: ${item.title}`}>{t("orders.start")}</Link></Button>}
          </li>
        ))}
      </ul>
      <p>{orders}</p>
    </div>
  );
}
