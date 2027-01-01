"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { when } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useOpenFile, useReply, useTicketMessages } from "../hooks/use-tickets";
import { type AddedFile, type Message, validReply } from "../schemas/ticket";
import { FilePicker } from "./file-picker";

/** The messages are read only when opened. */
export function Conversation({ title, name, children }: { title: string; name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">{title}<span className="sr-only">: {name}</span></summary>
      {open && <div className="grid grid-cols-1 gap-4 pt-2">{children}</div>}
    </details>
  );
}

export function Messages({ ticketId, staff }: { ticketId: string; staff: boolean }) {
  const messages = useTicketMessages(ticketId, staff);
  if (messages.isError) return <p>{t("staff.failed")} <Button variant="quiet" onClick={() => void messages.refetch()}>{t("error.server.action")}</Button></p>;
  if (!messages.data) return <p role="status">{t("ui.loading")}</p>;
  return (
    <ol className="grid grid-cols-1 gap-4">
      {messages.data.map((message) => (
        <li key={message.id} className="grid grid-cols-1 gap-1 border-l-2 border-line pl-3">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="font-semibold text-foreground wrap-anywhere">{writer(message, staff)}</span>{when(message.at)}{message.isInternal && <Badge>{t("desk.note")}</Badge>}
          </p>
          <p className="whitespace-pre-line wrap-anywhere">{message.body}</p>
          {message.files.map((file) => <TicketFile key={file.id} file={file} />)}
        </li>
      ))}
    </ol>
  );
}

function writer({ fromStaff, author }: Message, staff: boolean): string {
  if (!staff) return t(fromStaff ? "support.us" : "support.you");
  return author ?? t(fromStaff ? "support.us" : "desk.visitor");
}

function TicketFile({ file }: { file: Message["files"][number] }) {
  const open = useOpenFile();
  if (file.scan !== "clean") return <p className="text-sm wrap-anywhere">{t(`ticket.file.${file.scan}`, { name: file.name })}</p>;
  const show = (url: string) => Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener noreferrer" }).click();
  return (
    <div>
      <Button variant="secondary" disabled={open.isPending} onClick={() => open.mutate(file.id, { onSuccess: show })}>{t("ticket.file.open", { name: file.name })}</Button>
      <div role="alert" className="text-danger empty:hidden">{open.error?.message}</div>
    </div>
  );
}

export function ReplyForm({ ticketId, staff, submit }: { ticketId: string; staff: boolean; submit: string }) {
  const reply = useReply();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<AddedFile[]>([]);
  const [internal, setInternal] = useState(false);
  const [round, setRound] = useState(0);
  const [error, setError] = useState("");
  function send(event: FormEvent) {
    event.preventDefault();
    if (!validReply(body)) return setError(t("ticket.error.reply"));
    reply.mutate({ id: ticketId, body, files: files.map(({ id }) => id), internal }, {
      onSuccess: () => { setBody(""); setFiles([]); setRound(round + 1); toast.success(t("support.replied")); },
    });
  }
  return (
    <form noValidate method="post" onSubmit={send} className="grid grid-cols-1 gap-4">
      {staff && (
        <Select label={t("desk.who")} value={internal ? "staff" : "person"} onChange={(event) => setInternal(event.target.value === "staff")}>
          <option value="person">{t("desk.who.person")}</option>
          <option value="staff">{t("desk.who.staff")}</option>
        </Select>
      )}
      <Textarea required maxLength={5000} label={t(staff ? "desk.reply" : "support.reply")} error={error || undefined} value={body} onChange={(event) => { setBody(event.target.value); setError(""); }} />
      <FilePicker key={round} files={files} onChange={setFiles} />
      <div role="alert" className="text-danger empty:hidden">{reply.error?.message}</div>
      <Button type="submit" className="justify-self-start" disabled={reply.isPending}>{submit}</Button>
    </form>
  );
}
