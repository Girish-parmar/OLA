import { serve } from "../_shared/serve.ts";
import { replyTicket } from "../_shared/ticket-actions.ts";

serve((admin) => replyTicket(admin));
