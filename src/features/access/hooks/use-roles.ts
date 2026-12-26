import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AssignForm, RevokeForm } from "../schemas/access";
import { assignRole, listPeople, listRights, listRoles, revokeRole } from "../services/roles";

export const useRoles = () => useQuery({ queryKey: ["access", "roles"], queryFn: listRoles });
export const useRights = () => useQuery({ queryKey: ["access", "rights"], queryFn: listRights });
export const usePeople = (query: string) =>
  useQuery({ queryKey: ["access", "people", query], queryFn: () => listPeople(query), placeholderData: keepPreviousData });

function useRoleChange<Input>(change: (input: Input) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => client.invalidateQueries({ queryKey: ["access", "people"] }) });
}
export const useAssignRole = (userId: string) => useRoleChange((form: AssignForm) => assignRole(userId, form));
export const useRevokeRole = (userId: string, roleId: string) => useRoleChange((form: RevokeForm) => revokeRole(userId, roleId, form));
