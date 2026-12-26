"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { StateMessage } from "@/components/ui/state-message";
import { t } from "@/lib/i18n";
import { usePlayback } from "../hooks/use-playback";

const places = ["top-2 left-2", "bottom-14 right-2", "top-2 right-2", "bottom-14 left-2", "top-1/2 left-1/3"];

export function Player({ lessonId, title }: { lessonId: string; title: string }) {
  const playback = usePlayback(lessonId);
  if (playback.isError) return <StateMessage title={t("player.unavailable")} body={playback.error.message} action={<Button onClick={() => void playback.refetch()}>{t("error.server.action")}</Button>} />;
  if (!playback.data) return <p role="status" className="grid aspect-video place-items-center rounded-card border border-line">{t("player.loading")}</p>;
  return <Screen title={title} url={playback.data.url} viewer={playback.data.viewer} />;
}

function Screen({ title, url, viewer }: { title: string; url: string; viewer: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState(0);
  const [full, setFull] = useState(false);
  const [canFill, setCanFill] = useState(false);
  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === box.current);
    const frame = requestAnimationFrame(() => setCanFill(document.fullscreenEnabled));
    document.addEventListener("fullscreenchange", changed);
    const moving = setInterval(() => setPlace((value) => (value + 1) % places.length), 10_000);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("fullscreenchange", changed); clearInterval(moving); };
  }, []);
  return (
    <div className="grid gap-2">
      <div ref={box} className="relative grid place-items-center overflow-hidden rounded-card bg-black">
        {/* The player's own full screen and picture-in-picture are off: both would leave the watermark behind. */}
        <iframe src={url} title={t("player.frame", { title })} allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" className="aspect-video max-h-full w-full border-0" />
        {viewer && (
          <span aria-hidden="true" data-testid="watermark" className={`pointer-events-none absolute max-w-[90%] truncate text-sm font-semibold text-white/60 [text-shadow:0_0_3px_black] ${places[place]}`}>
            {viewer}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{viewer ? t("player.watermark") : ""}</p>
        {canFill && (
          <Button variant="secondary" onClick={() => void (full ? document.exitFullscreen() : box.current?.requestFullscreen())}>
            {t(full ? "player.exitFullscreen" : "player.fullscreen")}
          </Button>
        )}
      </div>
    </div>
  );
}
