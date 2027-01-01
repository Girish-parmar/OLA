import { z } from "zod";
import { callOptionalAction } from "@/lib/call-action";
import { browserDatabase } from "@/lib/supabase-browser";
import { playerAddress } from "./player-frame";

const playback = z.object({ url: z.url({ protocol: /^https$/ }), expiresAt: z.string() });

export async function getPlayback(lessonId: string): Promise<{ url: string; viewer: string | null }> {
  const [answer, { data }] = await Promise.all([callOptionalAction("get-playback", { lessonId }), browserDatabase().auth.getSession()]);
  return { url: playerAddress(playback.parse(answer).url), viewer: data.session?.user.email ?? null };
}
