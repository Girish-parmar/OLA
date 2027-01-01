import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Decision, ReviewCourse, ReviewForm } from "../schemas/review";
import { decideCourse, listQueue, loadReview, publishCourse } from "../services/review";

export const useReviewQueue = (status: "submitted" | "approved") =>
  useQuery({ queryKey: ["authoring", "review", "queue", status], queryFn: () => listQueue(status) });
export const useReview = (versionId: string) =>
  useQuery({ queryKey: ["authoring", "review", "course", versionId], queryFn: () => loadReview(versionId) });

/** Reads again after a refusal too: it usually means the course has moved on. */
function useChange<Input>(change: (input: Input) => Promise<void>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSettled: () => client.invalidateQueries({ queryKey: ["authoring", "review"] }) });
}
export const useDecide = () =>
  useChange(({ course, decision, form }: { course: ReviewCourse; decision: Decision; form: ReviewForm }) => decideCourse(course, decision, form));
export const usePublish = (versionId: string) => useChange(() => publishCourse(versionId));
