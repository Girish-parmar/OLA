import { submitReview } from "../_shared/learning-actions.ts";
import { serve } from "../_shared/serve.ts";

serve((admin) => submitReview(admin));
