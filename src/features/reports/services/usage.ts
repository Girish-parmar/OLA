import { callAction } from "@/lib/call-action";
import { videoUsageSchema } from "../schemas/usage";

export const getVideoUsage = async () => videoUsageSchema.parse(await callAction("get-video-usage", {}));
