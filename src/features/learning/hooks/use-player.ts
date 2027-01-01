import { useCallback, useEffect, useRef, useState } from "react";
import { type Part, watchTracker } from "../schemas/watched";
import { connectPlayer, type PlayerControls } from "../services/player-frame";
import { saveProgress } from "../services/learning";
import type { Progress } from "../schemas/learning";

const EVERY_MS = 15_000;
type Options = { lessonId: string; url: string; startAt: number; saves: boolean; onProgress?: (progress: Progress) => void };

/** Follows the video in the frame, and saves the position and the watched parts. */
export function usePlayer({ lessonId, url, startAt, saves, onProgress }: Options) {
  const frame = useRef<HTMLIFrameElement>(null);
  const controls = useRef<PlayerControls>(null);
  const now = useRef(startAt);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const first = useRef({ startAt, onProgress });
  useEffect(() => { first.current.onProgress = onProgress; }, [onProgress]);

  useEffect(() => {
    if (!frame.current) return;
    const tracker = watchTracker();
    let changed = false;
    let busy = false;
    async function save(leaving = false) {
      if (!saves || !changed || (busy && !leaving)) return;
      busy = true;
      changed = false;
      const watched: Part[] = tracker.take();
      try {
        const saved = await saveProgress({ lessonId, positionS: Math.floor(now.current), watched, complete: false }, leaving);
        first.current.onProgress?.(saved);
      } catch {
        // Sent again with the next save. The learner can go on watching.
        tracker.giveBack(watched);
        changed = true;
      } finally { busy = false; }
    }
    const player = connectPlayer(frame.current, {
      ready() {
        setReady(true);
        if (first.current.startAt > 0) player.seek(first.current.startAt);
      },
      time(seconds) { tracker.at(seconds, performance.now()); changed ||= Math.floor(seconds) !== Math.floor(now.current); now.current = seconds; },
      playing(isPlaying) { setPlaying(isPlaying); if (!isPlaying) { void save(); tracker.jumped(); } },
      jumped() { tracker.jumped(); },
      ended() { setPlaying(false); void save(); },
    });
    controls.current = player;
    const timer = setInterval(() => void save(), EVERY_MS);
    const hidden = () => { if (document.visibilityState === "hidden") void save(true); };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      // Going to another lesson inside the site.
      void save(true);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hidden);
      player.disconnect();
      controls.current = null;
    };
  }, [lessonId, url, saves]);

  const seek = useCallback((seconds: number) => { const to = Math.max(0, Math.floor(seconds)); controls.current?.seek(to); now.current = to; }, []);
  const toggle = useCallback((isPlaying: boolean) => { if (isPlaying) controls.current?.pause(); else controls.current?.play(); }, []);
  const speed = useCallback((rate: number) => controls.current?.speed(rate), []);
  const time = useCallback(() => Math.floor(now.current), []);
  return { frame, ready, playing, seek, toggle, speed, time };
}
