import { useQuery } from "@tanstack/react-query";
import { getPlayback } from "../services/playback";

/** A new link each time the player is opened. One already playing is left alone. */
export const usePlayback = (lessonId: string) =>
  useQuery({ queryKey: ["learning", "playback", lessonId], queryFn: () => getPlayback(lessonId), retry: false, gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });
