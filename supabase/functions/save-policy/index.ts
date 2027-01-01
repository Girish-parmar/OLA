import { savePolicy } from "../_shared/legal-staff-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => savePolicy(admin));
