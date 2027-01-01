"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Due, OpenOrClosed, StaffList } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useSetState, useTickets } from "../hooks/use-tickets";
import { type DeskTicket, NEXT } from "../schemas/ticket";
import { Conversation, Messages, ReplyForm } from "./conversation";

export function TicketDesk({ canEdit }: { canEdit: boolean }) {
  const [open, setOpen] = useState(true);
  const tickets = useTickets(open);
  return (
    <div className="grid grid-cols-1 gap-4">
      <OpenOrClosed open={open} onChange={setOpen} />
      <StaffList query={tickets}>
        {(ticket) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold">{ticket.number}</h2>
              <span className="flex flex-wrap gap-2">{ticket.urgent && <Badge tone="warning">{t("desk.urgent")}</Badge>}<Badge>{t(`desk.status.${ticket.status}`)}</Badge></span>
            </div>
            <p className="font-semibold">{t(`ticket.category.${ticket.category}`)}</p>
            {open && <Due at={ticket.dueAt} late={ticket.late} />}
            <p className="text-sm text-muted wrap-anywhere">{from(ticket)}</p>
            {ticket.assignee && <p className="text-sm text-muted wrap-anywhere">{t("desk.assignee", { name: ticket.assignee })}</p>}
            <Conversation title={t("desk.conversation")} name={ticket.number}>
              <Messages ticketId={ticket.id} staff />
              {canEdit && open && <ReplyForm ticketId={ticket.id} staff submit={t("desk.reply.submit")} />}
            </Conversation>
            {canEdit && <Steps ticket={ticket} />}
          </>
        )}
      </StaffList>
    </div>
  );
}

function from({ from: name, email }: DeskTicket): string {
  return email ? t("desk.from.visitor", { name: name ?? "", email }) : t("desk.from.user", { name: name ?? t("desk.from.unknown") });
}

function Steps({ ticket }: { ticket: DeskTicket }) {
  const change = useSetState();
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex flex-wrap gap-2">
        {NEXT[ticket.status].map((state) => (
          <Button key={state} variant="secondary" disabled={change.isPending} aria-label={`${t(`desk.do.${state}`)}: ${ticket.number}`}
            onClick={() => change.mutate({ id: ticket.id, state }, { onSuccess: () => toast.success(t("staff.saved")) })}>{t(`desk.do.${state}`)}</Button>
        ))}
      </div>
      <div role="alert" className="text-danger empty:hidden">{change.error?.message}</div>
    </div>
  );
}
