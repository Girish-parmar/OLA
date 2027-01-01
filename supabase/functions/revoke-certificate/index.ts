import { revokeCertificate } from "../_shared/certificate-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => revokeCertificate(admin));
