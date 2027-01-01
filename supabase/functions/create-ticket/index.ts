import { serve } from "../_shared/serve.ts";
import { createTicket } from "../_shared/ticket-actions.ts";

serve((admin) => createTicket(admin));
