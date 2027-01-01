import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listFlags, setFlag } from "../services/flags";

const key = ["traffic", "flags"];
export const useFlags = () => useQuery({ queryKey: key, queryFn: listFlags });
export function useSetFlag() {
  const client = useQueryClient();
  return useMutation({ mutationFn: setFlag, onSuccess: () => client.invalidateQueries({ queryKey: key }) });
}
