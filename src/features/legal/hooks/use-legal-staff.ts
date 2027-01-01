import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listStaffReviews, moderatePost } from "@/features/learning/services/moderation";
import { refresh } from "@/lib/refresh-queries";
import { decideReport, decideRequest, exportFor, listIncidents, listReports, listRequests, listSteps, listVersions, publishPolicy, saveIncident, savePolicy } from "../services/legal-staff";
import type { PolicyKind } from "../schemas/legal";

const KEY = ["legal", "staff"];
export const useReports = (open: boolean) => useQuery({ queryKey: [...KEY, "reports", open], queryFn: () => listReports(open) });
export const useRequests = (open: boolean) => useQuery({ queryKey: [...KEY, "requests", open], queryFn: () => listRequests(open) });
export const useIncidents = (open: boolean) => useQuery({ queryKey: [...KEY, "incidents", open], queryFn: () => listIncidents(open) });
export const useVersions = (kind: PolicyKind) => useQuery({ queryKey: [...KEY, "policies", kind], queryFn: () => listVersions(kind) });
export const useSteps = (entity: "takedown_reports" | "data_requests", id: string, enabled: boolean) =>
  useQuery({ queryKey: [...KEY, "steps", entity, id], queryFn: () => listSteps(entity, id), enabled });

/** Reads again after a refusal too: someone else may have been quicker. */
function useChange<Input>(change: (input: Input) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSettled: () => refresh(client, KEY) });
}
export const useStaffReviews = (hidden: boolean) => useQuery({ queryKey: [...KEY, "reviews", hidden], queryFn: () => listStaffReviews(hidden) });
export const useModerate = () => useChange(moderatePost);
export const useDecideReport = () => useChange(decideReport);
export const useDecideRequest = () => useChange(decideRequest);
export const useSavePolicy = () => useChange(savePolicy);
export const usePublishPolicy = () => useChange(publishPolicy);
export const useSaveIncident = () => useChange(saveIncident);
export const useExportFor = () => useMutation({ mutationFn: exportFor });
