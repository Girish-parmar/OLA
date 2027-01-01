import { serve } from "../_shared/serve.ts";
import { setTicketState } from "../_shared/ticket-actions.ts";

serve((admin) => setTicketState(admin));
