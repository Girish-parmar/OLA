import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const HOUR = 3600;
const ipLimit = { max: 300, windowSeconds: HOUR };
const text = (min: number) => z.string().trim().min(min, `Write ${min} to 5,000 characters.`).max(5000, `Write ${min} to 5,000 characters.`);
const files = z.array(z.uuid()).max(5, "Add 5 files at most.").refine((ids) => new Set(ids).size === ids.length, "Each file can be added once.").default([]);

const createInput = z.strictObject({
  category: z.enum(["payment", "access", "content", "exam", "certificate", "privacy", "abuse", "other"]),
  body: text(20),
  files,
  // Only for visitors. The database asks for both when nobody is signed in.
  name: z.string().trim().min(2, "Use 2 to 120 characters.").max(120, "Use 2 to 120 characters.").optional(),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Give a valid email address.")).optional(),
});
export function createTicket(admin: SupabaseClient): ActionConfig<typeof createInput> {
  return {
    action: "create-ticket", input: createInput, ipLimit,
    access: { kind: "optional", limits: { visitor: { max: 5, windowSeconds: HOUR }, user: { max: 10, windowSeconds: HOUR } } },
    service: ({ input, userId }) =>
      callDatabase(admin, "create_ticket", {
        p_user: userId, p_category: input.category, p_body: input.body, p_files: input.files, p_name: input.name ?? null, p_email: input.email ?? null,
      }),
  };
}

const replyInput = z.strictObject({ id: z.uuid(), body: text(2), files, internal: z.boolean().default(false) });
/** The database tells the person from the staff, and hides tickets of others. */
export function replyTicket(admin: SupabaseClient): ActionConfig<typeof replyInput> {
  return {
    action: "reply-ticket", input: replyInput, ipLimit, access: { kind: "user", permission: null, userLimit: { max: 120, windowSeconds: HOUR } },
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "reply_ticket", {
        p_user: userId, p_ticket: input.id, p_body: input.body, p_files: input.files, p_internal: input.internal, p_ip: ip, p_request_id: requestId,
      }),
  };
}

const stateInput = z.strictObject({ id: z.uuid(), state: z.enum(["acknowledged", "assigned", "in_progress", "waiting_user", "resolved", "closed"]) });
export function setTicketState(admin: SupabaseClient): ActionConfig<typeof stateInput> {
  return {
    action: "set-ticket-state", input: stateInput, ipLimit, access: { kind: "user", permission: "ticket.edit", userLimit: { max: 300, windowSeconds: HOUR } },
    service: ({ input, userId, ip, requestId }) =>
      callDatabase(admin, "set_ticket_state", { p_user: userId, p_ticket: input.id, p_state: input.state, p_ip: ip, p_request_id: requestId }),
  };
}
