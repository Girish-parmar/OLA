import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Reads again everything under this key, after a change was saved. A list still loading for the first time
 * is stopped first: the library would otherwise keep its answer, which can be from before the change.
 */
export async function refresh(client: QueryClient, queryKey: QueryKey): Promise<void> {
  await client.cancelQueries({ queryKey });
  await client.invalidateQueries({ queryKey });
}
