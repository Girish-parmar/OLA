import { serve, videoFromEnv } from "../_shared/serve.ts";
import { getPlayback } from "../_shared/video-actions.ts";

serve((admin) => getPlayback(admin, videoFromEnv()));
