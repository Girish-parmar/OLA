import { saveTemplate } from "../_shared/message-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => saveTemplate(admin));
