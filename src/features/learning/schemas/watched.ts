export type Part = [from: number, to: number];

/** Parts in whole seconds, sorted and joined where they touch. */
export function join(parts: readonly Part[]): Part[] {
  const out: Part[] = [];
  for (const [from, to] of parts.toSorted((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else if (to > from) out.push([from, to]);
  }
  return out;
}

/** Turns the player's "I am at second x" messages into the parts that were really played. The server checks them again. */
export function watchTracker() {
  let parts: Part[] = [];
  let last: { at: number; time: number } | null = null;
  return {
    /** `time` is the clock in milliseconds. */
    at(seconds: number, time: number) {
      // A bigger step than playing could make is a jump, and a jump is not watching.
      if (last && seconds > last.at && seconds - last.at <= ((time - last.time) / 1000) * 2.25 + 0.5) {
        const [from, to] = [Math.floor(last.at), Math.floor(seconds)];
        if (to > from) parts = join([...parts, [from, to]]);
        else return; // Less than a second: wait, so that no part of a second is lost.
      }
      last = { at: seconds, time };
    },
    jumped() { last = null; },
    take(): Part[] { const taken = parts.slice(0, 200); parts = parts.slice(200); return taken; },
    /** After a save that failed, so that it is sent next time. */
    giveBack(taken: readonly Part[]) { parts = join([...parts, ...taken]); },
  };
}
