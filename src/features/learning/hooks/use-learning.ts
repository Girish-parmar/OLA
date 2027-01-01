import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { LearningState, Progress } from "../schemas/learning";
import { getArticle, getFileLink, getState, listMarks, listQuestions, postQuestion, saveNote, saveProgress, setBookmark, submitReview } from "../services/learning";

const stateKey = (slug: string) => ["learning", "state", slug];
// Read again for each lesson opened, so that another device's progress is seen.
export const useLearningState = (slug: string) => useQuery({ queryKey: stateKey(slug), queryFn: () => getState(slug), staleTime: 0 });
export const useArticle = (lessonId: string) => useQuery({ queryKey: ["learning", "article", lessonId], queryFn: () => getArticle(lessonId) });

/** Puts a saved step into what the page shows. */
export function useShowProgress(slug: string, lessonId: string) {
  const client = useQueryClient();
  return useCallback(({ percent, ...mine }: Progress) => client.setQueryData<LearningState | null>(stateKey(slug), (state) => state && {
    ...state, percent, lastLessonId: lessonId, lessons: state.lessons.map((lesson) => (lesson.id === lessonId ? { ...lesson, ...mine } : lesson)),
  }), [client, slug, lessonId]);
}
export function useMarkComplete(slug: string, lessonId: string) {
  const show = useShowProgress(slug, lessonId);
  return useMutation({ mutationFn: (positionS: number) => saveProgress({ lessonId, positionS, watched: [], complete: true }), onSuccess: show });
}

export const useOpenFile = () => useMutation({ mutationFn: getFileLink });

function useRefreshing<Input>(work: (input: Input) => Promise<unknown>, key: string[]) {
  const client = useQueryClient();
  return useMutation({ mutationFn: work, onSuccess: () => client.invalidateQueries({ queryKey: key }) });
}
export const useMarks = (origin: string) => useQuery({ queryKey: ["learning", "marks", origin], queryFn: () => listMarks(origin) });
export const useSaveNote = (origin: string) => useRefreshing(saveNote, ["learning", "marks", origin]);
export const useSetBookmark = (origin: string) => useRefreshing(setBookmark, ["learning", "marks", origin]);
export const useQuestions = (lessonId: string, limit: number) => useQuery({ queryKey: ["learning", "questions", lessonId, limit], queryFn: () => listQuestions(lessonId, limit), placeholderData: (before) => before });
export const usePostQuestion = (lessonId: string) => useRefreshing(postQuestion, ["learning", "questions", lessonId]);
export const useSubmitReview = (slug: string) => useRefreshing(submitReview, stateKey(slug));
