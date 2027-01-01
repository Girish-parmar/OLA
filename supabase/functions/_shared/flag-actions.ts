import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { callDatabase } from "./database.ts";
import type { ActionConfig } from "./pipeline.ts";

const flagInput = z.strictObject({
  key: z.string().regex(/^[a-z][a-z0-9_.]{1,99}$/, "Not a switch."),
  value: z.boolean(),
  reason: z.string().trim().min(10, "Give a reason of at least 10 characters.").max(500, "Use 500 characters or fewer."),
});

/** The database also asks for a code entered in this session a moment ago. */
export function setFlag(admin: SupabaseClient): ActionConfig<typeof flagInput> {
  return {
    action: "set-flag", input: flagInput, ipLimit: { max: 60, windowSeconds: 3600 }, duringMaintenance: true,
    access: { kind: "user", permission: "flag.edit", userLimit: { max: 20, windowSeconds: 3600 } },
    service: ({ input, userId, sessionId, ip, requestId }) =>
      callDatabase(admin, "set_flag", {
        p_user: userId, p_session: sessionId, p_key: input.key, p_enabled: input.value, p_reason: input.reason, p_ip: ip, p_request_id: requestId,
      }),
  };
}
