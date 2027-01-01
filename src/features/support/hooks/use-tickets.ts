import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import { addFile, createTicket, listMessages, listMyTickets, listTickets, openFile, replyTicket, setTicketState } from "../services/tickets";

const KEY = ["support"];
export const useMyTickets = (reopenDays: number) => useQuery({ queryKey: [...KEY, "mine", reopenDays], queryFn: () => listMyTickets(reopenDays) });
export const useTickets = (open: boolean) => useQuery({ queryKey: [...KEY, "desk", open], queryFn: () => listTickets(open) });
export const useTicketMessages = (ticketId: string, staff: boolean) => useQuery({ queryKey: [...KEY, "messages", ticketId, staff], queryFn: () => listMessages(ticketId, staff) });
export const useCreateTicket = () => useMutation({ mutationFn: createTicket });
export const useOpenFile = () => useMutation({ mutationFn: openFile });
export const useAddFile = () => addFile;

/** Only after a success. Reading again over a broken connection would hold back the error message. */
function useChange<Input>(change: (input: Input) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => refresh(client, KEY) });
}
export const useReply = () => useChange(replyTicket);
export const useSetState = () => useChange(setTicketState);
