import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { ActionError } from "@/lib/call-action";
import { refresh } from "@/lib/refresh-queries";
import type { Billing, CartCourse, Decision } from "../schemas/commerce";
import { decideRefund, getInvoice, getOrder, listMyOrders, listRefunds, requestRefund, startOrder, verifyPayment } from "../services/orders";
import { openPaymentWindow } from "../services/payment-window";

/** The same key is sent again only when the answer was lost, so pressing twice cannot do it twice. */
function useOnce<Input, Result>(work: (input: Input, key: string) => Promise<Result>) {
  const key = useRef<string | null>(null);
  return async (input: Input) => {
    key.current ??= crypto.randomUUID();
    try {
      const result = await work(input, key.current);
      key.current = null;
      return result;
    } catch (error) {
      if (!(error instanceof ActionError && error.code === "NETWORK")) key.current = null;
      throw error;
    }
  };
}

/** Gives the order to show next, or null when the buyer closed the payment window. */
export function usePay() {
  const start = useOnce(startOrder);
  return useMutation({
    mutationFn: async (input: { courses: CartCourse[]; totalPaise: number; billing: Billing | null }) => {
      const { checkout, ...order } = await start(input);
      if (checkout) {
        const paid = await openPaymentWindow({ ...order, checkout });
        if (!paid) return null;
        // If this fails the payment still counts. The next page waits for Razorpay's own message.
        await verifyPayment(order.orderId, paid).catch(() => {});
      }
      return order.orderId;
    },
  });
}

export const useMyOrders = () => useQuery({ queryKey: ["commerce", "orders"], queryFn: listMyOrders });
export const useInvoice = (orderId: string) => useQuery({ queryKey: ["commerce", "invoice", orderId], queryFn: () => getInvoice(orderId) });
/** Asks again every 3 seconds while the payment is on its way, for 5 minutes at most. */
export const useOrder = (id: string) => useQuery({
  queryKey: ["commerce", "order", id], queryFn: () => getOrder(id),
  refetchInterval: ({ state }) => (state.data && ["created", "pending", "failed"].includes(state.data.status) && state.dataUpdateCount < 100 ? 3_000 : false),
});

function useChange<Input>(work: (input: Input, key: string) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: useOnce(work), onSuccess: () => refresh(client, ["commerce"]) });
}
export const useRequestRefund = () => useChange(requestRefund);
export const useRefunds = (open: boolean) => useQuery({ queryKey: ["commerce", "refunds", open], queryFn: () => listRefunds(open) });
export const useDecideRefund = () => useChange((input: Decision & { refundId: string }, key) => decideRefund(input, key));
