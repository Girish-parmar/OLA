import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { acceptPolicies, createDataRequest, exportConsents, loadPrivacy, reportContent, setConsent } from "../services/legal";

const KEY = ["legal", "privacy"];
export const usePrivacy = () => useQuery({ queryKey: KEY, queryFn: loadPrivacy });
export const useAcceptPolicies = () => useMutation({ mutationFn: acceptPolicies });
export const useReport = () => useMutation({ mutationFn: reportContent });
export const useExportConsents = () => useMutation({ mutationFn: exportConsents });

function useChange<Input>(change: (input: Input) => Promise<void>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSettled: () => client.invalidateQueries({ queryKey: KEY }) });
}
export const useSetConsent = () => useChange(setConsent);
export const useCreateDataRequest = () => useChange(createDataRequest);
