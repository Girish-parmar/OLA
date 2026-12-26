import { serve, videoFromEnv } from "../_shared/serve.ts";
import { getVideoUsage } from "../_shared/video-actions.ts";

serve((admin) => getVideoUsage(admin, videoFromEnv()));
