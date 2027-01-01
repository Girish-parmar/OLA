"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { StateMessage } from "@/components/ui/state-message";
import { t, type TextKey } from "@/lib/i18n";
import { useReport } from "../hooks/use-legal";
import { REPORT_CATEGORIES, type ReportForm as Values, reportSchema } from "../schemas/legal";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);
const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function ReportForm({ url }: { url: string }) {
  const report = useReport();
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(reportSchema), defaultValues: { url, details: "", name: "", email: "" } });
  if (report.data) {
    return <div role="status"><StateMessage title={t("report.sent.title")} body={t("report.sent.body", { reference: report.data.reference, date: time.format(new Date(report.data.dueAt)) })} /></div>;
  }
  return (
    <form noValidate method="post" onSubmit={handleSubmit((form) => report.mutate(form))} className="grid gap-4">
      <Select required label={t("report.category")} error={message(errors.category)} {...register("category")}>
        <option value="">{t("legal.request.choose")}</option>
        {REPORT_CATEGORIES.map((category) => <option key={category} value={category}>{t(`report.category.${category}`)}</option>)}
      </Select>
      <Input type="url" inputMode="url" required maxLength={2000} label={t("report.url")} hint={t("report.url.hint")} error={message(errors.url)} {...register("url")} />
      <Textarea required rows={6} maxLength={5000} label={t("report.details")} hint={t("report.details.hint")} error={message(errors.details)} {...register("details")} />
      <Input required autoComplete="name" maxLength={120} label={t("report.name")} error={message(errors.name)} {...register("name")} />
      <Input type="email" required autoComplete="email" label={t("report.email")} error={message(errors.email)} {...register("email")} />
      <div role="alert" className="text-danger empty:hidden">{report.error?.message}</div>
      <Button type="submit" className="justify-self-start" disabled={report.isPending}>{report.isPending ? t("ui.saving") : t("report.submit")}</Button>
    </form>
  );
}
