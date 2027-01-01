import { exportConsents } from "../_shared/legal-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => exportConsents(admin));
