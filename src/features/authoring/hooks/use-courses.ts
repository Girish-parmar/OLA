import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { refresh } from "@/lib/refresh-queries";
import { type Course, type Draft, type FileKind, problem, type Problem, type Version, withIds } from "../schemas/builder";
import type { Declarations } from "../schemas/content";
import { fileLink, listCategories, listMyCourses, loadCourse, loadFiles, saveDraft, submitCourse, uploadFile } from "../services/courses";

export const useMyCourses = () => useQuery({ queryKey: ["authoring", "courses"], queryFn: listMyCourses });
export const useCategories = () => useQuery({ queryKey: ["authoring", "categories"], queryFn: listCategories });

/** Read once when the builder opens; after that the screen holds the newest copy. */
export const useCourse = (courseId: string) =>
  useQuery({ queryKey: ["authoring", "course", courseId], queryFn: () => loadCourse(courseId), gcTime: 0, staleTime: Infinity });

export const useCreateCourse = () => async (draft: Draft) => (await saveDraft(draft, null)).courseId;

/** Shares its key with useFiles, so a new upload shows the new picture. A link lasts 5 minutes; the picture stays once loaded. */
export const useThumbnail = (versionId: string) =>
  useQuery({ queryKey: ["authoring", "files", versionId, "thumbnail"], queryFn: () => fileLink({ versionId }), staleTime: 240_000, refetchOnWindowFocus: false });
export const useOpenFile = () => useMutation({ mutationFn: (assetId: string) => fileLink({ assetId }) });

export function useFiles(versionId: string) {
  const client = useQueryClient();
  const key = ["authoring", "files", versionId];
  const files = useQuery({ queryKey: key, queryFn: () => loadFiles(versionId) });
  const upload = (kind: FileKind, targetId: string, file: File, onProgress: (percent: number) => void) =>
    uploadFile(kind, targetId, file, onProgress).finally(() => refresh(client, key));
  return { files: files.data, upload };
}

export type SaveState = "saved" | "saving" | "waiting" | { problem: Problem } | { error: string };

/** Saves a moment after the last change, one save at a time. */
export function useAutosave(course: Course) {
  const [draft, setDraft] = useState(course.draft);
  const [version, setVersion] = useState<Version>(course.version);
  const [state, setState] = useState<SaveState>("saved");
  const latest = useRef(course.draft);
  const saved = useRef(course.draft);
  const running = useRef<Promise<boolean> | null>(null);

  const change = useCallback((edit: (current: Draft) => Draft) => {
    const next = edit(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    setDraft(next);
    setState("waiting");
  }, []);

  /** Saves what is not yet saved. True when everything on screen is stored. */
  const flush = useCallback(async function save(force = false): Promise<boolean> {
    if (running.current) {
      await running.current;
      return save(force);
    }
    const sent = latest.current;
    if (sent === saved.current && !force) return true;
    const wrong = problem(sent);
    if (wrong) {
      setState({ problem: wrong });
      return false;
    }
    setState("saving");
    running.current = saveDraft(sent, version.courseId).then((result) => {
      const unchanged = latest.current === sent;
      latest.current = withIds(latest.current, sent, result);
      saved.current = unchanged ? latest.current : sent;
      setDraft(latest.current);
      setVersion((before) => ({ ...before, versionId: result.versionId, status: result.status as Version["status"] }));
      setState(unchanged ? "saved" : "waiting");
      return unchanged;
    }, (error: Error) => {
      setState({ error: error.message });
      return false;
    }).finally(() => { running.current = null; });
    return running.current;
  }, [version.courseId]);

  useEffect(() => {
    const timer = setTimeout(() => void flush(), 1200);
    return () => clearTimeout(timer);
  }, [draft, flush]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (latest.current !== saved.current) event.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  const submit = async (declarations: Declarations) => {
    if (!await flush()) return;
    await submitCourse(version.versionId, declarations);
    setVersion((before) => ({ ...before, status: "submitted" }));
  };

  return { draft, version, state, change, flush, submit };
}
