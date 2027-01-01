import { publicDatabase } from "@/lib/supabase-public";
import { type CommerceDetails, detailsSchema } from "../schemas/commerce";

/** Whether paid courses can be bought now, and the refund rule. Null when it cannot be read: the buy button then stays closed. */
export async function getCommerceDetails(): Promise<CommerceDetails | null> {
  const { data, error } = await publicDatabase.rpc("commerce_details");
  return error ? null : detailsSchema.parse(data);
}
