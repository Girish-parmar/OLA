import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import { getCertificate, listCertificates, revoke, verify } from "../services/certificates";

export const useCertificates = () => useQuery({ queryKey: ["certificates", "mine"], queryFn: listCertificates });
export const useCertificate = (publicId: string) => useQuery({ queryKey: ["certificates", "mine", publicId], queryFn: () => getCertificate(publicId) });
/** Asked once. Trying again by itself would only use up the visitor's hourly checks. */
export const useVerify = (publicId: string) => useQuery({ queryKey: ["certificates", "check", publicId], queryFn: () => verify(publicId), retry: false, refetchOnWindowFocus: false });
export function useRevoke() {
  const client = useQueryClient();
  return useMutation({ mutationFn: revoke, onSettled: () => refresh(client, ["certificates"]) });
}
