"use client";

import { Badge } from "@/components/ui/badge";
import { StaffList, when } from "@/components/ui/staff-list";
import { t } from "@/lib/i18n";
import { useMyTickets } from "../hooks/use-tickets";
import { Conversation, Messages, ReplyForm } from "./conversation";

export function MyTickets({ reopenDays }: { reopenDays: number }) {
  return (
    <StaffList query={useMyTickets(reopenDays)} empty={t("support.empty")}>
      {(ticket) => (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{ticket.number}</h2><Badge>{t(`support.status.${ticket.status}`)}</Badge></div>
          <p className="font-semibold">{t(`ticket.category.${ticket.category}`)}</p>
          <p className="text-sm text-muted">{t("support.sent", { when: when(ticket.createdAt) })}{ticket.open && <>. {t("support.resolveBy", { when: when(ticket.resolveDueAt) })}.</>}</p>
          <Conversation title={t("support.conversation")} name={ticket.number}>
            <Messages ticketId={ticket.id} staff={false} />
            {!ticket.open && <p>{t(ticket.canReply ? "support.reopen" : "support.reopen.over")}</p>}
            {ticket.canReply && <ReplyForm ticketId={ticket.id} staff={false} submit={t(ticket.open ? "support.reply.submit" : "support.reopen.submit")} />}
          </Conversation>
        </>
      )}
    </StaffList>
  );
}
