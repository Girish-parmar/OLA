import { useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import { listVideoLessons, uploadVideo } from "../services/video";

const key = ["authoring", "video-lessons"];

export const useVideoLessons = () =>
  useQuery({
    queryKey: key, queryFn: listVideoLessons,
    // Keep checking while the host is still working.
    refetchInterval: (query) => (query.state.data?.some((lesson) => lesson.status === "processing") ? 10_000 : false),
  });

export function useUploadVideo() {
  const client = useQueryClient();
  return (lessonId: string, file: File, onProgress: (percent: number) => void) =>
    uploadVideo(lessonId, file, onProgress).finally(() => refresh(client, key));
}
