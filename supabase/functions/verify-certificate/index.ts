import { verifyCertificate } from "../_shared/certificate-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => verifyCertificate(admin));
