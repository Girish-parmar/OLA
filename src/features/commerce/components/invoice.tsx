"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { useInvoice } from "../hooks/use-orders";
import type { Invoice } from "../schemas/commerce";
import { STATES } from "../schemas/states";

const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
const place = (code: string) => `${STATES[code] ?? ""} (${code})`;

/** Made for the screen and for paper. The browser's print window saves it as a PDF. */
export function InvoicePage({ orderId }: { orderId: string }) {
  const query = useInvoice(orderId);
  if (query.isError) return <StateMessage level="h1" title={t("staff.failed")} body={t("error.server.body")} action={<Button onClick={() => void query.refetch()}>{t("error.server.action")}</Button>} />;
  if (query.data === undefined) return <><h1 className="sr-only">{t("invoice.title")}</h1><p role="status">{t("ui.loading")}</p></>;
  if (!query.data) return <StateMessage level="h1" title={t("invoice.missing")} body={t("invoice.missingBody")} action={<Button asChild><Link href="/learn/orders">{t("orders.title")}</Link></Button>} />;
  const invoice = query.data;
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/learn/orders" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{t("orders.title")}</Link>
        <Button variant="secondary" onClick={() => window.print()}>{t("invoice.print")}</Button>
      </div>
      <article className="grid grid-cols-1 gap-6 rounded-card border border-line bg-surface p-4 sm:p-6 print:border-0 print:p-0">
        {/* Without GST registration no tax may be shown, and the paper has another name. */}
        <Head title={t(invoice.seller.gstin ? "invoice.title" : "invoice.billOfSupply")} number={invoice.number} date={invoice.created_at} order={invoice.orders.number} level="h1" />
        <Parties invoice={invoice} />
        <ul className="grid grid-cols-1 gap-2 border-y border-line py-3">
          {invoice.lines.map((line, index) => <li key={index} className="flex justify-between gap-4"><span className="min-w-0 wrap-anywhere">{line.title}{invoice.seller.sac && <span className="block text-sm text-muted">{t("invoice.sac")} {invoice.seller.sac}</span>}</span><span className="whitespace-nowrap">{formatPaise(line.taxable)}</span></li>)}
        </ul>
        <Sums sums={invoice} rate={invoice.tax_rate_bps} total={t("checkout.total")} />
      </article>
      {invoice.credit_notes.map((note) => (
        <article key={note.id} className="grid grid-cols-1 gap-6 rounded-card border border-line bg-surface p-4 sm:p-6 print:break-before-page print:border-0 print:p-0">
          <Head title={t("invoice.creditNote")} number={note.number} date={note.created_at} order={invoice.orders.number} against={invoice.number} level="h2" />
          <Parties invoice={invoice} />
          <p className="border-y border-line py-3 wrap-anywhere">{note.title}</p>
          <Sums sums={note} rate={invoice.tax_rate_bps} total={t("invoice.refunded")} />
        </article>
      ))}
    </div>
  );
}

function Head({ title, number, date, order, against, level: Heading }: { title: string; number: string; date: string; order: string; against?: string; level: "h1" | "h2" }) {
  return (
    <div className="grid gap-1">
      <Heading className="text-2xl font-extrabold">{title}</Heading>
      <p className="font-semibold">{number}</p>
      <p className="text-sm text-muted">{day.format(new Date(date))} · {t("invoice.order", { number: order })}{against && ` · ${t("invoice.against", { number: against })}`}</p>
    </div>
  );
}

function Parties({ invoice }: { invoice: Invoice }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {([["invoice.seller", invoice.seller], ["invoice.buyer", invoice.buyer]] as const).map(([label, one]) => (
        <div key={label} className="min-w-0 wrap-anywhere">
          <dt className="text-sm text-muted">{t(label)}</dt>
          <dd className="font-semibold">{one.name}</dd>
          {one.address && <dd className="whitespace-pre-line">{one.address}</dd>}
          <dd>{label === "invoice.buyer" && `${t("invoice.place")}: `}{place(one.state)}</dd>
          {one.gstin && <dd>{t("checkout.gstin")}: {one.gstin}</dd>}
        </div>
      ))}
    </dl>
  );
}

type SumsOf = Pick<Invoice, "taxable_paise" | "cgst_paise" | "sgst_paise" | "igst_paise" | "total_paise">;
function Sums({ sums, rate, total }: { sums: SumsOf; rate: number; total: string }) {
  const percent = rate / 100;
  const rows = rate === 0 ? [] : [
    [t("invoice.taxable"), sums.taxable_paise],
    ...(sums.igst_paise ? [[t("invoice.igst", { percent }), sums.igst_paise]] : [[t("invoice.cgst", { percent: percent / 2 }), sums.cgst_paise], [t("invoice.sgst", { percent: percent / 2 }), sums.sgst_paise]]),
  ] as [string, number][];
  return (
    <dl className="grid grid-cols-1 gap-1">
      {rows.map(([label, paise]) => <div key={label} className="flex justify-between gap-4"><dt>{label}</dt><dd>{formatPaise(paise)}</dd></div>)}
      <div className="flex justify-between gap-4 text-lg font-bold"><dt>{total}</dt><dd>{formatPaise(sums.total_paise)}</dd></div>
    </dl>
  );
}
