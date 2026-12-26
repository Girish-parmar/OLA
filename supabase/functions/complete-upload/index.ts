import { serve, videoFromEnv } from "../_shared/serve.ts";
import { completeUpload } from "../_shared/video-actions.ts";

serve((admin) => completeUpload(admin, videoFromEnv()));
