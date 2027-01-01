import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import { listMyCourses, listWishes, readWish, setWish } from "../services/my-learning";

// Read again on each visit, so that progress from the lesson page or another device is seen.
export const useMyCourses = () => useQuery({ queryKey: ["learning", "mine"], queryFn: listMyCourses, staleTime: 0 });
export const useWishes = () => useQuery({ queryKey: ["learning", "wishes"], queryFn: listWishes, staleTime: 0 });
export const useWish = (slug: string) => useQuery({ queryKey: ["learning", "wishes", slug], queryFn: () => readWish(slug), staleTime: 0 });
export function useSetWish() {
  const client = useQueryClient();
  return useMutation({ mutationFn: setWish, onSettled: () => refresh(client, ["learning", "wishes"]) });
}
