import { oneClick, unsubscribe } from "../_shared/message-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => unsubscribe(admin, Deno.env.get("UNSUBSCRIBE_SECRET") ?? ""), oneClick);
