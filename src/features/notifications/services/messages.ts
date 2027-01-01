import { callAction, callPublicAction } from "@/lib/call-action";
import { browserDatabase } from "@/lib/supabase-browser";
import type { LogRow, Message, Status, Template } from "../schemas/messages";

const failed = (code: string) => new Error(`Messages could not be read (${code})`);

export async function countUnread(): Promise<number> {
  const { count, error } = await browserDatabase().from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (error) throw failed(error.code);
  return count ?? 0;
}

export async function listMessages(limit: number): Promise<{ rows: Message[]; total: number }> {
  const { data, error, count } = await browserDatabase().from("notifications").select("id, title, body, path, created_at, read_at", { count: "exact" })
    .order("created_at", { ascending: false }).order("id").limit(limit);
  if (error) throw failed(error.code);
  return { rows: data, total: count ?? data.length };
}

export const markRead = (notificationId: string | null) => callAction("mark-read", { notificationId });
export const unsubscribe = (token: string) => callPublicAction("unsubscribe", { token });

export async function listTemplates(): Promise<Template[]> {
  const { data, error } = await browserDatabase().from("templates").select("id, channel, title, body, variables, is_urgent, updated_at").order("event").order("channel");
  if (error) throw failed(error.code);
  return data;
}
export const saveTemplate = (input: { templateId: string; title: string; body: string; seen: string }) => callAction("save-template", input);
export const sendTest = (templateId: string) => callAction("send-test", { templateId });

export async function listEmails(status: Status | null): Promise<{ rows: LogRow[]; total: number }> {
  const { data, error } = await browserDatabase().rpc("email_log", status ? { p_status: status } : {});
  if (error) throw failed(error.code);
  return { rows: data, total: data[0]?.total ?? 0 };
}
