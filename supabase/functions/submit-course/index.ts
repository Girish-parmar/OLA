import { submitCourse } from "../_shared/course-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => submitCourse(admin));
