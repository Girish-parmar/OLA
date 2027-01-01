"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t, type TextKey } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { useCartCourses } from "../hooks/use-cart";
import { usePay } from "../hooks/use-orders";
import { type Billing, billingSchema, type CartCourse, type CommerceDetails } from "../schemas/commerce";
import { STATE_LIST } from "../schemas/states";
import { Total } from "./cart";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);
const link = "text-primary underline underline-offset-4";

export function Checkout({ details }: { details: CommerceDetails | null }) {
  const { query, courses, slugs, remove, totalPaise } = useCartCourses();
  // The cart is emptied when the order is made. This keeps the page still until the next one opens.
  const [leaving, setLeaving] = useState(false);
  if (query.isError) return <StateMessage title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (!courses || leaving) return <p role="status">{t("ui.loading")}</p>;
  if (!courses.length || courses.length < slugs.length) return <StateMessage title={t("checkout.look")} body={t("checkout.lookBody")} action={<Button asChild><Link href="/cart">{t("cart.open")}</Link></Button>} />;
  if (totalPaise > 0 && !details?.open) return <StateMessage title={t("checkout.closed")} body={t("checkout.closedBody")} />;
  return (
    <div className="grid grid-cols-1 gap-8">
      <section className="grid grid-cols-1 gap-3">
        <h2 className="text-xl font-bold">{t("checkout.order")}</h2>
        <ul className="grid grid-cols-1 gap-2">
          {courses.map((course) => (
            <li key={course.slug} className="flex justify-between gap-4">
              <span className="min-w-0 wrap-anywhere">{course.title}</span>
              <span className="whitespace-nowrap">{course.pricePaise ? formatPaise(course.pricePaise) : t("checkout.free")}</span>
            </li>
          ))}
        </ul>
        <Total paise={totalPaise} />
      </section>
      <PayForm courses={courses} totalPaise={totalPaise} details={details} refresh={() => void query.refetch()} onDone={() => { setLeaving(true); remove(slugs); }} />
    </div>
  );
}

type PayFormProps = { courses: CartCourse[]; totalPaise: number; details: CommerceDetails | null; refresh: () => void; onDone: () => void };
function PayForm({ courses, totalPaise, details, refresh, onDone }: PayFormProps) {
  const router = useRouter();
  const pay = usePay();
  const { register, handleSubmit, formState: { errors } } = useForm<Billing>({ resolver: zodResolver(billingSchema), defaultValues: { name: "", state: "", gstin: "", address: "" } });
  const go = (billing: Billing | null) => pay.mutate({ courses, totalPaise, billing }, {
    onSuccess: (orderId) => { if (orderId) { onDone(); router.push(`/orders/${orderId}/result`); } },
    onError: refresh,
  });
  const free = totalPaise === 0;
  return (
    <form noValidate onSubmit={free ? (event) => { event.preventDefault(); go(null); } : handleSubmit(go)} className="grid grid-cols-1 gap-4">
      {!free && (
        <>
          <h2 className="text-xl font-bold">{t("checkout.billing")}</h2>
          <Input label={t("checkout.name")} hint={t("checkout.nameHint")} required maxLength={100} autoComplete="name" error={message(errors.name)} {...register("name")} />
          <Select label={t("checkout.state")} hint={t("checkout.stateHint")} required error={message(errors.state)} {...register("state")}>
            <option value="">{t("checkout.stateChoose")}</option>
            {STATE_LIST.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </Select>
          <details className="rounded-card border border-line bg-surface p-4" open={errors.gstin || errors.address ? true : undefined}>
            <summary className="min-h-11 content-center font-semibold">{t("checkout.business")}</summary>
            <div className="mt-2 grid grid-cols-1 gap-4">
              <Input label={t("checkout.gstin")} hint={t("checkout.gstinHint")} maxLength={15} autoComplete="off" spellCheck={false} className="uppercase" error={message(errors.gstin)} {...register("gstin")} />
              <Textarea label={t("checkout.address")} maxLength={300} autoComplete="street-address" error={message(errors.address)} {...register("address")} />
            </div>
          </details>
          {details && <p className="text-sm">{t("refund.rule", { days: details.refundDays, percent: details.refundMaxWatched })}</p>}
        </>
      )}
      <p className="text-sm">{t("checkout.agree")}{" "}<Link href="/legal/terms" target="_blank" className={link}>{t("legal.terms")}</Link>{", "}<Link href="/legal/privacy" target="_blank" className={link}>{t("legal.privacy")}</Link></p>
      {pay.error && <p role="alert" className="text-danger">{pay.error.message}</p>}
      {pay.data === null && <p role="status">{t("checkout.stopped")}</p>}
      <Button type="submit" disabled={pay.isPending}>{pay.isPending ? t("checkout.working") : free ? t("course.enrolFree") : t("checkout.pay", { total: formatPaise(totalPaise) })}</Button>
      {!free && <p className="text-sm text-muted">{t("checkout.safe")}</p>}
    </form>
  );
}
