"use client";

import { type KeyboardEvent, type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { usePlayback } from "../hooks/use-playback";
import { usePlayer } from "../hooks/use-player";
import { type Progress, SPEEDS } from "../schemas/learning";

const places = ["top-2 left-2", "bottom-14 right-2", "top-2 right-2", "bottom-14 left-2", "top-1/2 left-1/3"];

/** For notes and bookmarks, which sit beside the video. */
export type PlayerHandle = { time(): number; seek(seconds: number): void };
/** Only learners save anything. Reviewers and creators just watch. */
type Props = { lessonId: string; title: string; startAt?: number; saves?: boolean; onProgress?: (progress: Progress) => void; onBookmark?: (at: number) => void; handle?: Ref<PlayerHandle> };

export function Player(props: Props) {
  const playback = usePlayback(props.lessonId);
  if (playback.isError) return <StateMessage title={t("player.unavailable")} body={playback.error.message} action={<Button onClick={() => void playback.refetch()}>{t("error.server.action")}</Button>} />;
  if (!playback.data) return <p role="status" className="grid aspect-video place-items-center rounded-card border border-line">{t("player.loading")}</p>;
  return <Screen {...props} url={playback.data.url} viewer={playback.data.viewer} />;
}

function Screen({ lessonId, title, startAt = 0, saves = false, onProgress, onBookmark, handle, url, viewer }: Props & { url: string; viewer: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState(0);
  const [full, setFull] = useState(false);
  const [canFill, setCanFill] = useState(false);
  const { frame, ready, playing, seek, toggle, speed, time } = usePlayer({ lessonId, url, startAt, saves, onProgress });
  useImperativeHandle(handle, () => ({ time, seek }), [time, seek]);
  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === box.current);
    const shown = requestAnimationFrame(() => setCanFill(document.fullscreenEnabled));
    document.addEventListener("fullscreenchange", changed);
    const moving = setInterval(() => setPlace((value) => (value + 1) % places.length), 10_000);
    return () => { cancelAnimationFrame(shown); document.removeEventListener("fullscreenchange", changed); clearInterval(moving); };
  }, []);

  // Only while one of these buttons has the focus, so that letters never surprise people who speak or type elsewhere.
  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLSelectElement) return;
    const key = event.key.toLowerCase();
    if (key === "k") toggle(playing);
    else if (key === "j") seek(time() - 10);
    else if (key === "l") seek(time() + 10);
    else if (key === "b" && onBookmark) onBookmark(time());
    else return;
    event.preventDefault();
  }
  return (
    <div className="grid gap-2">
      <div ref={box} className="relative grid place-items-center overflow-hidden rounded-card bg-black">
        {/* The player's own full screen and picture-in-picture are off: both would leave the watermark behind. */}
        <iframe ref={frame} src={url} title={t("player.frame", { title })} allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" className="aspect-video max-h-full w-full border-0" />
        {viewer && (
          <span aria-hidden="true" data-testid="watermark" className={`pointer-events-none absolute max-w-[90%] truncate text-sm font-semibold text-white/60 [text-shadow:0_0_3px_black] ${places[place]}`}>
            {viewer}
          </span>
        )}
      </div>
      <div role="group" aria-label={t("player.controls")} onKeyDown={onKeyDown} className="flex flex-wrap items-center gap-2">
        {ready && (
          <>
            <Button variant="secondary" aria-keyshortcuts="K" onClick={() => toggle(playing)}>{t(playing ? "player.pause" : "player.play")}</Button>
            <Button variant="secondary" aria-keyshortcuts="J" onClick={() => seek(time() - 10)}>{t("player.back10")}</Button>
            <Button variant="secondary" aria-keyshortcuts="L" onClick={() => seek(time() + 10)}>{t("player.forward10")}</Button>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              {t("player.speed")}
              <select defaultValue="1" onChange={(event) => speed(Number(event.target.value))} className="min-h-11 rounded-control border border-input bg-surface px-2 text-base">
                {SPEEDS.map((value) => <option key={value} value={value}>{value}x</option>)}
              </select>
            </label>
            {onBookmark && <Button variant="secondary" aria-keyshortcuts="B" onClick={() => onBookmark(time())}>{t("player.bookmark")}</Button>}
          </>
        )}
        {canFill && (
          <Button variant="secondary" onClick={() => void (full ? document.exitFullscreen() : box.current?.requestFullscreen())}>
            {t(full ? "player.exitFullscreen" : "player.fullscreen")}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted">{ready && t(onBookmark ? "player.keys" : "player.keysShort")} {viewer && t("player.watermark")}</p>
    </div>
  );
}
