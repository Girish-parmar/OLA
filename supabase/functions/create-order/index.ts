import { createOrder } from "../_shared/payment-actions.ts";
import { paymentsFromEnv, serve } from "../_shared/serve.ts";

serve((admin) => createOrder(admin, paymentsFromEnv()));
