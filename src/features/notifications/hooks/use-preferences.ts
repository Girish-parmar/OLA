import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import { loadPreferences, savePreference } from "../services/preferences";

const KEY = ["notifications", "preferences"];
export const usePreferences = () => useQuery({ queryKey: KEY, queryFn: loadPreferences });
export function useSavePreference() {
  const client = useQueryClient();
  // Only after a success. Reading again over a broken connection would hold back the error message.
  return useMutation({ mutationFn: savePreference, onSuccess: () => refresh(client, KEY) });
}
