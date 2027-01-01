import { getFile } from "../_shared/file-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => getFile(admin));
