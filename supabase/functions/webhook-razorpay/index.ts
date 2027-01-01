import { razorpayWebhook } from "../_shared/payment-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => razorpayWebhook(admin, Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? ""));
