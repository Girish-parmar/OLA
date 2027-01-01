"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/field";
import { StaffList, when } from "@/components/ui/staff-list";
import { t, type TextKey } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { useMyOrders, useRequestRefund } from "../hooks/use-orders";
import { type CommerceDetails, mayAskRefund, type Order, type RefundReason, refundReasonSchema } from "../schemas/commerce";

const TONES = { paid: "success", failed: "danger", pending: "warning", disputed: "warning", created: "neutral", expired: "neutral", part_refunded: "neutral", refunded: "neutral" } as const;
const open = (order: Order) => order.status === "paid" || order.status === "part_refunded";

export function MyOrders({ details }: { details: CommerceDetails | null }) {
  const orders = useMyOrders();
  return (
    <StaffList query={orders} empty={t("orders.empty")}>
      {(order) => (
        <>
          <h2 className="flex flex-wrap items-center gap-2 font-semibold">{order.number}<Badge tone={TONES[order.status]}>{t(`orders.status.${order.status}`)}</Badge></h2>
          <p className="text-sm text-muted">{when(order.paid_at ?? order.created_at)} · {order.total_paise ? formatPaise(order.total_paise) : t("checkout.free")}</p>
          <ul className="grid grid-cols-1 gap-3">
            {order.items.map((item) => (
              <li key={item.id} className="grid justify-items-start gap-2 border-t border-line pt-3">
                <h3 className="wrap-anywhere">{item.title}</h3>
                {open(order) && item.href && item.refund?.status !== "completed" && <Button asChild variant="secondary"><Link href={item.href} aria-label={`${t("orders.start")}: ${item.title}`}>{t("orders.start")}</Link></Button>}
                {item.refund && <p className="text-sm">{t(`refund.mine.${item.refund.status}`)}{item.refund.status === "rejected" && ` ${item.refund.decision_reason ?? ""}`}</p>}
                {details && mayAskRefund(order, item, details.refundDays) && <RefundDialog order={order} item={item} details={details} />}
              </li>
            ))}
          </ul>
          {order.invoice && <p><Link href={`/learn/orders/${order.id}`} aria-label={`${t("invoice.open")}: ${order.number}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("invoice.open")}</Link></p>}
        </>
      )}
    </StaffList>
  );
}

type Item = Order["items"][number];
function RefundDialog({ order, item, details }: { order: Order; item: Item; details: CommerceDetails }) {
  const [shown, setShown] = useState(false);
  return (
    <Dialog
      open={shown} onOpenChange={setShown} title={t("refund.ask")} description={`${item.title}, ${formatPaise(item.price_paise)}. ${t("refund.rule", { days: details.refundDays, percent: details.refundMaxWatched })}`}
      trigger={<Button variant="quiet" className="px-0" aria-label={`${t("refund.ask")}: ${item.title}`}>{t("refund.ask")}</Button>}
    >
      <RefundForm orderId={order.id} itemId={item.id} onDone={() => setShown(false)} />
    </Dialog>
  );
}

function RefundForm({ orderId, itemId, onDone }: { orderId: string; itemId: string; onDone: () => void }) {
  const ask = useRequestRefund();
  const { register, handleSubmit, formState: { errors } } = useForm<RefundReason>({ resolver: zodResolver(refundReasonSchema), defaultValues: { reason: "" } });
  const submit = handleSubmit(({ reason }) => ask.mutate({ orderId, itemId, reason }, { onSuccess: () => { toast.success(t("refund.asked")); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      <Textarea label={t("refund.why")} hint={t("refund.error.reason")} required maxLength={500} error={errors.reason?.message ? t(errors.reason.message as TextKey) : undefined} {...register("reason")} />
      {ask.error && <p role="alert" className="text-danger">{ask.error.message}</p>}
      <Button type="submit" disabled={ask.isPending}>{ask.isPending ? t("ui.saving") : t("refund.ask")}</Button>
    </form>
  );
}
