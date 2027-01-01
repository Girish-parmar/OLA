import { cache } from "react";
import { publicDatabase } from "@/lib/supabase-public";
import { serverDatabase } from "@/lib/supabase-server";
import { type Policy, POLICY_KINDS, type PolicyKind } from "../schemas/legal";

export const isPolicyKind = (value: string): value is PolicyKind => (POLICY_KINDS as readonly string[]).includes(value);

/** The versions in force now, as a visitor sees them. */
export const listPolicies = cache(async (): Promise<Policy[]> => {
  const { data, error } = await publicDatabase.rpc("current_policies");
  if (error) throw new Error(`Policies could not be read (${error.code})`);
  return data;
});

/** What the signed-in person still has to accept. A failed read never stops the page: the notice shows on the next visit. */
export async function policiesToAccept(): Promise<{ id: string; kind: PolicyKind }[]> {
  try {
    const { data } = await (await serverDatabase()).rpc("current_policies");
    return (data ?? []).filter((policy) => policy.must_accept).map(({ id, kind }) => ({ id, kind }));
  } catch {
    return [];
  }
}
