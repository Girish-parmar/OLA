import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { refresh } from "@/lib/refresh-queries";
import type { NewRedirect } from "../schemas/redirects";
import { addRedirect, listBrokenLinks, listRedirects, noteBrokenLink, removeRedirect } from "../services/redirects";

export const useRedirects = () => useQuery({ queryKey: ["traffic", "redirects"], queryFn: listRedirects });
export const useBrokenLinks = () => useQuery({ queryKey: ["traffic", "broken-links"], queryFn: listBrokenLinks });

function useChange<Input>(change: (input: Input) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => refresh(client, ["traffic"]) });
}
export const useAddRedirect = () => useChange((form: NewRedirect) => addRedirect(form));
export const useRemoveRedirect = (id: string) => useChange((reason: string) => removeRedirect(id, reason));

export function useNoteBrokenLink() {
  useEffect(() => { void noteBrokenLink(window.location.pathname).catch(() => {}); }, []);
}
