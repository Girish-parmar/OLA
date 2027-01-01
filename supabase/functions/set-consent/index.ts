import { setConsent } from "../_shared/legal-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => setConsent(admin));
