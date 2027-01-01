import { z } from "zod";
import type { Database } from "@/lib/database.types";
import type { Channel } from "./preferences";

export type Message = { id: string; title: string; body: string; path: string | null; created_at: string; read_at: string | null };
export type Status = Database["public"]["Enums"]["notification_status"];
export const STATUSES: readonly Status[] = ["queued", "sending", "sent", "failed", "skipped"];
export type LogRow = { id: string; title: string; receiver: string | null; status: Status; attempts: number; last_error: string | null; created_at: string; sent_at: string | null; send_at: string };
export type Template = { id: string; channel: Channel; title: string; body: string; variables: string[]; is_urgent: boolean; updated_at: string };

/** As the server fills a test: each value shows as its own name. */
export const preview = (text: string, variables: string[]) => text.replace(/\{([^{}]*)\}/g, (whole, name: string) => (variables.includes(name) ? `[${name}]` : whole));
export const unknownVariable = (text: string, variables: string[]) => [...text.matchAll(/\{([^{}]*)\}/g)].map((match) => match[1]!).find((name) => !variables.includes(name));

export const templateSchema = (variables: string[]) => {
  const known = (text: string) => unknownVariable(text, variables) === undefined;
  return z.object({
    title: z.string().trim().min(2, "outbox.error.title").max(150, "outbox.error.title").refine(known, "outbox.error.variable"),
    body: z.string().trim().min(2, "outbox.error.body").max(5000, "outbox.error.body").refine(known, "outbox.error.variable"),
  });
};
export type TemplateForm = z.input<ReturnType<typeof templateSchema>>;
