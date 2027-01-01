"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select, Textarea } from "@/components/ui/field";
import { OpenOrClosed, StaffList, when } from "@/components/ui/staff-list";
import { t, type TextKey } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { useDecideRefund, useRefunds } from "../hooks/use-orders";
import { type CommerceDetails, type Decision, decisionSchema, type RefundRow } from "../schemas/commerce";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

/** `canDecide` only chooses what is shown. The server checks every decision. */
export function RefundDesk({ canDecide, details }: { canDecide: boolean; details: CommerceDetails | null }) {
  const [open, setOpen] = useState(true);
  const refunds = useRefunds(open);
  return (
    <div className="grid grid-cols-1 gap-4">
      {details && <p>{t("refund.rule", { days: details.refundDays, percent: details.refundMaxWatched })}</p>}
      <OpenOrClosed open={open} onChange={setOpen} />
      <StaffList query={refunds}>
        {(row) => (
          <>
            <h2 className="flex flex-wrap items-center gap-2 font-semibold">{row.orders.number}<Badge tone={row.status === "failed" ? "danger" : row.status === "requested" ? "warning" : "neutral"}>{t(`refunds.status.${row.status}`)}</Badge></h2>
            <p className="wrap-anywhere">{row.order_items.title}, <strong>{formatPaise(row.amount_paise)}</strong></p>
            <p className="text-sm text-muted">{row.orders.paid_at && t("refunds.paid", { when: when(row.orders.paid_at) })} {t("refunds.asked", { when: when(row.created_at), name: row.requested_by ? row.orders.buyer_name ?? "" : t("refunds.system") })}</p>
            {row.watched !== null && <p className={details && row.watched > details.refundMaxWatched ? "font-semibold text-danger" : ""}>{t("refunds.watched", { percent: row.watched })}</p>}
            <p className="wrap-anywhere whitespace-pre-line">{row.reason}</p>
            {row.decision_reason && <p className="text-sm wrap-anywhere">{t("refunds.decided")} {row.decision_reason}</p>}
            {canDecide && (row.status === "requested" || row.status === "failed") && <DecideDialog refund={row} />}
          </>
        )}
      </StaffList>
    </div>
  );
}

function DecideDialog({ refund }: { refund: RefundRow }) {
  const [open, setOpen] = useState(false);
  const again = refund.status === "failed";
  const label = t(again ? "refunds.again" : "refunds.decide");
  return (
    <Dialog
      open={open} onOpenChange={setOpen} title={label} description={t("refunds.decideBody", { amount: formatPaise(refund.amount_paise), number: refund.orders.number })}
      trigger={<Button variant="secondary" className="justify-self-start" aria-label={`${label}: ${refund.orders.number}`}>{label}</Button>}
    >
      <DecideForm refundId={refund.id} again={again} onDone={() => setOpen(false)} />
    </Dialog>
  );
}

function DecideForm({ refundId, again, onDone }: { refundId: string; again: boolean; onDone: () => void }) {
  const decide = useDecideRefund();
  const { register, handleSubmit, formState: { errors } } = useForm<Decision>({ resolver: zodResolver(decisionSchema), defaultValues: { decision: again ? "approved" : undefined, reason: "" } });
  const submit = handleSubmit((form) => decide.mutate({ ...form, refundId }, { onSuccess: () => { toast.success(t("refunds.saved")); onDone(); } }));
  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      {!again && (
        <Select label={t("refunds.decision")} required error={message(errors.decision)} {...register("decision")}>
          <option value="">{t("refunds.choose")}</option>
          <option value="approved">{t("refunds.approve")}</option>
          <option value="rejected">{t("refunds.reject")}</option>
        </Select>
      )}
      <Textarea label={t("access.reason")} hint={t("refunds.reasonHint")} required maxLength={500} error={message(errors.reason)} {...register("reason")} />
      {decide.error && <p role="alert" className="text-danger">{decide.error.message}</p>}
      <Button type="submit" disabled={decide.isPending}>{decide.isPending ? t("ui.saving") : t(again ? "refunds.again" : "refunds.save")}</Button>
    </form>
  );
}
