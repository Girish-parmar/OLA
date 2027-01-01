import { decideDataRequest } from "../_shared/legal-staff-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => decideDataRequest(admin));
