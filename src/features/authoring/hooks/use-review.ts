import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { refresh } from "@/lib/refresh-queries";
import type { Decision, QueueStatus, ReviewCourse, ReviewForm } from "../schemas/review";
import { decideCourse, listQueue, loadReview, publishCourse, unpublishCourse } from "../services/review";

export const useReviewQueue = (status: QueueStatus) =>
  useQuery({ queryKey: ["authoring", "review", "queue", status], queryFn: () => listQueue(status) });
export const useReview = (versionId: string) =>
  useQuery({ queryKey: ["authoring", "review", "course", versionId], queryFn: () => loadReview(versionId) });

/** Reads again after a refusal too: it usually means the course has moved on. */
function useChange<Input>(change: (input: Input) => Promise<void>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSettled: () => refresh(client, ["authoring", "review"]) });
}
export const useDecide = () =>
  useChange(({ course, decision, form }: { course: ReviewCourse; decision: Decision; form: ReviewForm }) => decideCourse(course, decision, form));
export const useUnpublish = () => useChange(unpublishCourse);
export const usePublish = (versionId: string) => useChange(() => publishCourse(versionId));
