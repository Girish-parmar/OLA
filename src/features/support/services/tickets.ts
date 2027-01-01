import type { Page } from "@/components/ui/staff-list";
import { fileLink, sendFile } from "@/features/authoring/services/courses";
import { callAction, callOptionalAction } from "@/lib/call-action";
import { browserDatabase } from "@/lib/supabase-browser";
import { type AddedFile, canReply, type DeskTicket, DONE, type Message, type MyTicket, sentSchema, type TicketForm, type TicketStatus } from "../schemas/ticket";

const LIMIT = 100;
const DONE_FILTER = `(${DONE.join(",")})`;
const failed = (code: string) => new Error(`Tickets could not be read (${code})`);

export const createTicket = async ({ files, ...form }: TicketForm & { files: string[] }) => sentSchema.parse(await callOptionalAction("create-ticket", { ...form, files }));
export const replyTicket = (input: { id: string; body: string; files: string[]; internal: boolean }) => callAction("reply-ticket", input);
export const setTicketState = (input: { id: string; state: TicketStatus }) => callAction("set-ticket-state", input);
export const openFile = (assetId: string) => fileLink({ assetId });

export async function addFile(file: File, onProgress: (percent: number) => void): Promise<AddedFile> {
  return { id: (await sendFile({ kind: "ticket" }, file, onProgress)).assetId, name: file.name };
}

/** Only your own, even for staff who may read everyone's. */
export async function listMyTickets(reopenDays: number): Promise<Page<MyTicket>> {
  const db = browserDatabase();
  const { data: session } = await db.auth.getSession();
  const { data, error, count } = await db.from("tickets")
    .select("id, number, category, status, created_at, resolve_due_at, resolved_at", { count: "exact" })
    .eq("user_id", session.session?.user.id ?? "").order("created_at", { ascending: false }).limit(LIMIT);
  if (error) throw failed(error.code);
  return {
    total: count ?? data.length,
    rows: data.map(({ id, number, category, status, created_at, resolve_due_at, resolved_at }) => ({
      id, number, category, status, createdAt: created_at, resolveDueAt: resolve_due_at, open: !DONE.includes(status), canReply: canReply(status, resolved_at, reopenDays, Date.now()),
    })),
  };
}

/** Open ones urgent first, then by time left; the others newest first. */
export async function listTickets(open: boolean): Promise<Page<DeskTicket>> {
  const query = browserDatabase().from("tickets")
    .select("id, number, category, priority, status, created_at, ack_due_at, resolve_due_at, contact_name, contact_email, writer:profiles!tickets_user_id_fkey(full_name), assignee:profiles!tickets_assignee_id_fkey(full_name)", { count: "exact" })
    .limit(LIMIT);
  const { data, error, count } = await (open
    ? query.not("status", "in", DONE_FILTER).order("priority", { ascending: false }).order("resolve_due_at")
    : query.in("status", DONE).order("updated_at", { ascending: false }));
  if (error) throw failed(error.code);
  return {
    total: count ?? data.length,
    rows: data.map((row) => {
      const dueAt = row.status === "new" ? row.ack_due_at : row.resolve_due_at;
      return {
        id: row.id, number: row.number, category: row.category, status: row.status, createdAt: row.created_at, resolveDueAt: row.resolve_due_at,
        urgent: row.priority === "high", dueAt, late: open && Date.parse(dueAt) < Date.now(),
        from: row.contact_name ?? row.writer?.full_name ?? null, email: row.contact_email, assignee: row.assignee?.full_name ?? null,
      };
    }),
  };
}

/** The newest 200, oldest first. Notes of the staff are asked for only on the staff page, and the database gives them to nobody else. */
export async function listMessages(ticketId: string, staff: boolean): Promise<Message[]> {
  const query = browserDatabase().from("ticket_messages")
    .select("id, body, is_internal, from_staff, created_at, profiles(full_name), ticket_files(id, name, scan_status)")
    .eq("ticket_id", ticketId).order("created_at", { ascending: false }).limit(200);
  const { data, error } = await (staff ? query : query.eq("is_internal", false));
  if (error) throw failed(error.code);
  return data.reverse().map((row) => ({
    id: row.id, body: row.body, isInternal: row.is_internal, fromStaff: row.from_staff, author: row.profiles?.full_name ?? null, at: row.created_at,
    files: row.ticket_files.map(({ id, name, scan_status }) => ({ id, name, scan: scan_status })),
  }));
}
