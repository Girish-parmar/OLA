import { publicDatabase } from "@/lib/supabase-public";
import { detailsSchema, type SupportDetails } from "../schemas/ticket";

/** The time limits, and the grievance officer once one is named. Read for every visit, so a change shows at once. */
export async function getSupportDetails(): Promise<SupportDetails> {
  const { data, error } = await publicDatabase.rpc("support_details");
  if (error) throw new Error(`Support details could not be read (${error.code})`);
  return detailsSchema.parse(data);
}
