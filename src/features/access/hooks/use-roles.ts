import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import type { AssignForm, NewRoleForm, RevokeForm } from "../schemas/access";
import { assignRole, createRole, listPeople, listRights, listRoles, revokeRole, updateRole } from "../services/roles";

export const useRoles = () => useQuery({ queryKey: ["access", "roles"], queryFn: listRoles });
export const useRights = () => useQuery({ queryKey: ["access", "rights"], queryFn: listRights });
export const usePeople = (query: string) =>
  useQuery({ queryKey: ["access", "people", query], queryFn: () => listPeople(query), placeholderData: keepPreviousData });

function useRoleChange<Input>(change: (input: Input) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => refresh(client, ["access"]) });
}
export const useAssignRole = (userId: string) => useRoleChange((form: AssignForm) => assignRole(userId, form));
export const useRevokeRole = (userId: string, roleId: string) => useRoleChange((form: RevokeForm) => revokeRole(userId, roleId, form));
export const useCreateRole = () => useRoleChange((form: NewRoleForm) => createRole(form));
export const useUpdateRole = () =>
  useRoleChange((change: { roleId: string; add: string[]; remove: string[]; reason: string }) => updateRole(change.roleId, change.add, change.remove, change.reason));
