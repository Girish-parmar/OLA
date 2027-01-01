import { sendEmails } from "../_shared/message-actions.ts";
import { emailFromEnv, serve } from "../_shared/serve.ts";

serve((admin) => sendEmails(admin, Deno.env.get("EMAIL_SENDER_SECRET") ?? "", emailFromEnv()));
