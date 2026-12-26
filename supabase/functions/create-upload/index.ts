import { serve, videoFromEnv } from "../_shared/serve.ts";
import { createUpload } from "../_shared/video-actions.ts";

serve((admin) => createUpload(admin, videoFromEnv()));
