import { publishCourse } from "../_shared/course-actions.ts";
import { refreshFromEnv, serve } from "../_shared/serve.ts";

serve((admin) => publishCourse(admin, refreshFromEnv()));
