import { describe, expect, it } from "vitest";
import { clock, reviewForm } from "@/features/learning/schemas/learning";
import { join, watchTracker } from "@/features/learning/schemas/watched";
import { messageSchema, playerAddress } from "@/features/learning/services/player-frame";

describe("watched parts", () => {
  it("join where they touch", () => {
    expect(join([[10, 20], [0, 5], [5, 8], [15, 30], [40, 40]])).toEqual([[0, 8], [10, 30]]);
  });
  /** Plays from `from` to `to`, with a message every quarter of a second. */
  function play(tracker: ReturnType<typeof watchTracker>, from: number, to: number, speed = 1, start = 0) {
    for (let at = from; at <= to; at += 0.25 * speed) tracker.at(at, start + ((at - from) / speed) * 1000);
  }
  it("count what was played, at any speed", () => {
    for (const speed of [0.75, 1, 2]) {
      const tracker = watchTracker();
      play(tracker, 0, 30, speed);
      expect(tracker.take()).toEqual([[0, 30]]);
    }
  });
  it("leave out a jump", () => {
    const tracker = watchTracker();
    play(tracker, 0, 10);
    play(tracker, 100, 110, 1, 10_250);
    expect(tracker.take()).toEqual([[0, 10], [100, 110]]);
    expect(tracker.take()).toEqual([]);
  });
  it("count a part seen again once, and keep one that was not saved", () => {
    const tracker = watchTracker();
    play(tracker, 0, 10);
    const taken = tracker.take();
    tracker.jumped();
    play(tracker, 5, 15, 1, 20_000);
    tracker.giveBack(taken);
    expect(tracker.take()).toEqual([[0, 15]]);
  });
});

it("shows times as people read them", () => {
  expect([0, 65, 3600, 3725].map(clock)).toEqual(["0:00", "1:05", "1:00:00", "1:02:05"]);
});
it("keeps the signed part of the video address", () => {
  expect(playerAddress("https://player.mediadelivery.net/embed/1/a?token=t&expires=9")).toBe("https://player.mediadelivery.net/embed/1/a?token=t&expires=9&autoplay=false&showSpeed=false&rememberPosition=false");
});
it("checks a review", () => {
  const ok = (rating: string, body: string) => reviewForm.safeParse({ rating, body }).success;
  expect([ok("5", ""), ok("1", "Clear and short"), ok("", ""), ok("6", ""), ok("2.5", ""), ok("5", "Short")]).toEqual([true, true, false, false, false, false]);
});
it("reads player messages with and without a value", () => {
  const reads = (message: object) => messageSchema.safeParse(message).success;
  expect([reads({ context: "player.js", event: "play" }), reads({ context: "player.js", event: "timeupdate", value: { seconds: 1 } }), reads({ context: "other", event: "play" }), reads({ context: "player.js" })]).toEqual([true, true, false, false]);
});
