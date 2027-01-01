import { z } from "zod";
import type { Database } from "@/lib/database.types";

export const CATEGORIES = ["payment", "access", "content", "exam", "certificate", "privacy", "abuse", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export type TicketStatus = Database["public"]["Enums"]["ticket_status"];
export const DONE: readonly TicketStatus[] = ["resolved", "closed"];
export const MAX_FILES = 5;
export const FILE_MB = 10;
export const FILE_TYPES = { "application/pdf": "PDF", "image/jpeg": "JPEG", "image/png": "PNG" };

const signedIn = z.object({
  category: z.enum(CATEGORIES, "ticket.error.category"),
  body: z.string().trim().min(20, "ticket.error.body").max(5000, "ticket.error.body"),
});
const visitor = signedIn.extend({
  name: z.string().trim().min(2, "ticket.error.name").max(120, "ticket.error.name"),
  email: z.string().trim().max(254, "ticket.error.email").pipe(z.email("ticket.error.email")),
});
export const ticketSchema = (isVisitor: boolean) => (isVisitor ? visitor : signedIn);
export type TicketForm = z.input<typeof signedIn> & Partial<z.input<typeof visitor>>;
export const sentSchema = z.object({ number: z.string(), ackDueAt: z.string(), resolveDueAt: z.string() });

export const validReply = (text: string) => text.trim().length >= 2 && text.trim().length <= 5000;

export type FileState = Database["public"]["Enums"]["scan_status"];
export type AddedFile = { id: string; name: string };
export type Message = { id: string; body: string; isInternal: boolean; fromStaff: boolean; author: string | null; at: string; files: { id: string; name: string; scan: FileState }[] };
type Ticket = { id: string; number: string; category: Category; status: TicketStatus; createdAt: string; resolveDueAt: string };
export type MyTicket = Ticket & { open: boolean; canReply: boolean };
export type DeskTicket = Ticket & { urgent: boolean; dueAt: string; late: boolean; from: string | null; email: string | null; assignee: string | null };

/** The steps a person on the staff can take next. Only the writer can open a resolved ticket again. */
export const NEXT: Record<TicketStatus, Exclude<TicketStatus, "new">[]> = {
  new: ["acknowledged"], acknowledged: ["assigned"], assigned: ["in_progress"], in_progress: ["waiting_user", "resolved"], waiting_user: ["in_progress"], resolved: ["closed"], closed: [],
};

/** The same rule as the database, so the form is only offered when it will work. */
export const canReply = (status: TicketStatus, resolvedAt: string | null, reopenDays: number, now: number) =>
  !DONE.includes(status) || (resolvedAt !== null && Date.parse(resolvedAt) > now - reopenDays * 86_400_000);

const officer = z.object({ name: z.string(), email: z.string().default(""), phone: z.string().default(""), address: z.string().default("") });
export const detailsSchema = z.object({ acknowledgeHours: z.number(), resolveDays: z.number(), reopenDays: z.number(), officer: officer.nullable() });
export type SupportDetails = z.output<typeof detailsSchema>;
