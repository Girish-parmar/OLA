import { createDataRequest } from "../_shared/legal-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => createDataRequest(admin));
