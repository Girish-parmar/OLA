"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { when } from "@/components/ui/staff-list";
import { StateMessage } from "@/components/ui/state-message";
import { t, type TextKey } from "@/lib/i18n";
import { useCreateTicket } from "../hooks/use-tickets";
import { type AddedFile, CATEGORIES, type TicketForm as Values, ticketSchema } from "../schemas/ticket";
import { FilePicker } from "./file-picker";

const message = (error?: { message?: string }) => (error?.message ? t(error.message as TextKey) : undefined);

export function TicketForm({ visitor }: { visitor: boolean }) {
  const create = useCreateTicket();
  const [files, setFiles] = useState<AddedFile[]>([]);
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({ resolver: zodResolver(ticketSchema(visitor)), defaultValues: { body: "", ...(visitor ? { name: "", email: "" } : {}) } });
  if (create.data) {
    const { number, ackDueAt, resolveDueAt } = create.data;
    return (
      <div role="status">
        <StateMessage title={t("ticket.sent.title")} body={t("ticket.sent.body", { number, ack: when(ackDueAt), resolve: when(resolveDueAt) })}
          action={visitor ? undefined : <Button asChild><Link href="/learn/support">{t("ticket.sent.open")}</Link></Button>} />
      </div>
    );
  }
  return (
    <form noValidate method="post" onSubmit={handleSubmit((form) => create.mutate({ ...form, files: files.map(({ id }) => id) }))} className="grid grid-cols-1 gap-4">
      <Select required label={t("ticket.category")} error={message(errors.category)} {...register("category")}>
        <option value="">{t("ticket.category.choose")}</option>
        {CATEGORIES.map((category) => <option key={category} value={category}>{t(`ticket.category.${category}`)}</option>)}
      </Select>
      <Textarea required rows={6} maxLength={5000} label={t("ticket.body")} hint={t("ticket.body.hint")} error={message(errors.body)} {...register("body")} />
      {visitor
        ? <>
          <Input required autoComplete="name" maxLength={120} label={t("ticket.name")} error={message(errors.name)} {...register("name")} />
          <Input type="email" required autoComplete="email" label={t("ticket.email")} hint={t("ticket.email.hint")} error={message(errors.email)} {...register("email")} />
        </>
        : <FilePicker files={files} onChange={setFiles} />}
      <div role="alert" className="text-danger empty:hidden">{create.error?.message}</div>
      <Button type="submit" className="justify-self-start" disabled={create.isPending}>{create.isPending ? t("ui.saving") : t("ticket.submit")}</Button>
    </form>
  );
}
