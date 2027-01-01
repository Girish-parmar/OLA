import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import type { Status } from "../schemas/messages";
import { countUnread, listEmails, listMessages, listTemplates, markRead, saveTemplate, sendTest, unsubscribe } from "../services/messages";

const INBOX = ["notifications", "inbox"];
const OUTBOX = ["notifications", "outbox"];
export const useUnread = () => useQuery({ queryKey: [...INBOX, "unread"], queryFn: countUnread, refetchInterval: 120_000 });
export const useMessages = (limit: number) => useQuery({ queryKey: [...INBOX, "list", limit], queryFn: () => listMessages(limit), placeholderData: keepPreviousData });
export const useTemplates = () => useQuery({ queryKey: [...OUTBOX, "templates"], queryFn: listTemplates });
export const useEmails = (status: Status | null) => useQuery({ queryKey: [...OUTBOX, "emails", status], queryFn: () => listEmails(status) });

/** Only after a success. Reading again over a broken connection would hold back the error message. */
function useChange<Input>(key: string[], change: (input: Input) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => refresh(client, key) });
}
export const useMarkRead = () => useChange(INBOX, markRead);
export const useSaveTemplate = () => useChange(OUTBOX, saveTemplate);
export const useSendTest = () => useMutation({ mutationFn: sendTest });
export const useUnsubscribe = () => useMutation({ mutationFn: unsubscribe });
