import { z } from "zod";

// The messages of the player.js standard, which Bunny names for its player. We send and read them ourselves, so no script of theirs runs here.
const CONTEXT = "player.js";
const VERSION = "0.0.11";
// Play, pause and ended come without a value.
export const messageSchema = z.object({ context: z.literal(CONTEXT), event: z.string(), value: z.unknown().optional() });
const timeSchema = z.object({ seconds: z.number().min(0).max(86_400) });

export type PlayerEvents = { ready(): void; time(seconds: number): void; playing(now: boolean): void; jumped(): void; ended(): void };
export type PlayerControls = { play(): void; pause(): void; seek(seconds: number): void; speed(rate: number): void };

/** The place our page asks for: our buttons replace some of theirs, and we keep the position ourselves. */
export function playerAddress(url: string): string {
  const address = new URL(url);
  for (const [name, value] of Object.entries({ autoplay: "false", showSpeed: "false", rememberPosition: "false" })) address.searchParams.set(name, value);
  return address.href;
}

export function connectPlayer(frame: HTMLIFrameElement, events: PlayerEvents): PlayerControls & { disconnect(): void } {
  const origin = new URL(frame.src).origin;
  const send = (method: string, value?: unknown) => frame.contentWindow?.postMessage(JSON.stringify({ context: CONTEXT, version: VERSION, method, ...(value !== undefined && { value }) }), origin);
  const read = (message: MessageEvent) => {
    if (message.origin !== origin || message.source !== frame.contentWindow) return;
    let data: unknown = message.data;
    try { if (typeof data === "string") data = JSON.parse(data); } catch { return; }
    const parsed = messageSchema.safeParse(data);
    if (!parsed.success) return;
    const { event, value } = parsed.data;
    if (event === "ready") {
      for (const name of ["timeupdate", "play", "pause", "seeked", "ended"]) frame.contentWindow?.postMessage(JSON.stringify({ context: CONTEXT, version: VERSION, method: "addEventListener", value: name, listener: name }), origin);
      events.ready();
    } else if (event === "timeupdate") {
      const time = timeSchema.safeParse(value);
      if (time.success) events.time(time.data.seconds);
    } else if (event === "play" || event === "pause") events.playing(event === "play");
    else if (event === "seeked") events.jumped();
    else if (event === "ended") events.ended();
  };
  window.addEventListener("message", read);
  return {
    play: () => send("play"), pause: () => send("pause"), seek: (seconds) => send("setCurrentTime", seconds), speed: (rate) => send("setPlaybackRate", rate),
    disconnect: () => window.removeEventListener("message", read),
  };
}
