import { z } from "zod";
import { t } from "@/lib/i18n";
import type { StartedOrder } from "../schemas/commerce";

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
type Window_ = new (options: Record<string, unknown>) => { open(): void };
const answerSchema = z.object({ razorpay_payment_id: z.string(), razorpay_signature: z.string() });

let loading: Promise<Window_> | null = null;
/** Loaded only when someone pays, so no other page waits for it or is seen by Razorpay. */
function load(): Promise<Window_> {
  loading ??= new Promise<Window_>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () => resolve((window as unknown as { Razorpay: Window_ }).Razorpay);
    script.onerror = () => { script.remove(); loading = null; reject(new Error(t("checkout.windowFailed"))); };
    document.head.append(script);
  });
  return loading;
}

/** Opens Razorpay's own window, where the buyer pays. Null when they close it. Card details never reach our site. */
export async function openPaymentWindow(order: StartedOrder & { checkout: object }): Promise<{ paymentId: string; signature: string } | null> {
  const Razorpay = await load();
  const { keyId, providerOrderId } = order.checkout as NonNullable<StartedOrder["checkout"]>;
  return new Promise((resolve) => {
    new Razorpay({
      key: keyId, order_id: providerOrderId, amount: order.totalPaise, currency: "INR", name: t("app.name"), description: order.number,
      handler: (answer: unknown) => { const paid = answerSchema.parse(answer); resolve({ paymentId: paid.razorpay_payment_id, signature: paid.razorpay_signature }); },
      modal: { ondismiss: () => resolve(null) },
    }).open();
  });
}
