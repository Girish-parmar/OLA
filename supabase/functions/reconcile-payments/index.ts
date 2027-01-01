import { reconcilePayments } from "../_shared/payment-actions.ts";
import { paymentsFromEnv, serve } from "../_shared/serve.ts";

serve((admin) => reconcilePayments(admin, Deno.env.get("PAYMENT_CHECKER_SECRET") ?? "", paymentsFromEnv()));
