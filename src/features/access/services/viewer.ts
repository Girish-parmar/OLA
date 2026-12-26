import { cache } from "react";
import { serverDatabase } from "@/lib/supabase-server";

/** Server only. Null when signed out. Rights come from live data, not from the session. */
export const getViewer = cache(async (): Promise<{ id: string; rights: ReadonlySet<string>; needsSecondStep: boolean } | null> => {
  const database = await serverDatabase();
  const { data } = await database.auth.getUser();
  if (!data.user) return null;
  const [{ data: rights, error }, twoStep] = await Promise.all([database.rpc("my_permissions"), database.rpc("my_two_step")]);
  if (error || twoStep.error) throw new Error(`Rights read failed (${error?.code ?? twoStep.error?.code})`);
  const { step } = twoStep.data as { step: string };
  return { id: data.user.id, rights: new Set(rights), needsSecondStep: step !== "done" };
});
