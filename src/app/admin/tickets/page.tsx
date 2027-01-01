import type { Metadata } from "next";
import { RequireRight } from "@/features/access/components/require-right";
import { getViewer } from "@/features/access/services/viewer";
import { TicketDesk } from "@/features/support/components/ticket-desk";
import { t } from "@/lib/i18n";
import { TICKET_RIGHTS } from "../rights";

export const metadata: Metadata = { title: t("desk.title") };

export default async function TicketsPage() {
  const viewer = await getViewer();
  return (
    <RequireRight viewer={viewer} right={TICKET_RIGHTS}>
      <div className="grid max-w-2xl grid-cols-1 gap-6">
        <h1 className="text-3xl font-extrabold">{t("desk.title")}</h1>
        <p className="text-muted">{t("desk.intro")}</p>
        {/* Only chooses what is shown. The database checks every read and every action. */}
        <TicketDesk canEdit={viewer?.rights.has("ticket.edit") ?? false} />
      </div>
    </RequireRight>
  );
}
