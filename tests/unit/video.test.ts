import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { bunny } from "../../supabase/functions/_shared/video.ts";

const keys = { libraryId: "759", apiKey: "library-api-key", tokenKey: "token-key" };
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const answer = (body: unknown, status = 200) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));

describe("Bunny adapter", () => {
  it("signs a playback link for one video until one time", async () => {
    expect(await bunny(keys).playbackUrl("abc", 1700000000)).toBe(`https://player.mediadelivery.net/embed/759/abc?token=${sha("token-keyabc1700000000")}&expires=1700000000`);
  });

  it("signs an upload without handing out the API key", async () => {
    const target = await bunny(keys).uploadTarget("abc", 1700000000);
    expect(target.headers).toEqual({ AuthorizationSignature: sha("759library-api-key1700000000abc"), AuthorizationExpire: "1700000000", LibraryId: "759", VideoId: "abc" });
    expect(JSON.stringify(target)).not.toContain(keys.apiKey);
  });

  it("creates a video with the key in the header", async () => {
    const request = answer({ guid: "new-id" });
    expect(await bunny(keys, request).create("Welcome")).toBe("new-id");
    const [url, init] = request.mock.calls[0]!;
    expect(url).toBe("https://video.bunnycdn.com/library/759/videos");
    expect(init).toMatchObject({ method: "POST", body: '{"title":"Welcome"}', headers: { AccessKey: keys.apiKey } });
  });

  it.each([[0, "uploading"], [1, "processing"], [3, "processing"], [4, "ready"], [5, "failed"], [6, "failed"], [8, "ready"]])("reads status %i as %s", async (code, status) => {
    expect((await bunny(keys, answer({ status: code, length: 61 })).state("abc")).status).toBe(status);
  });

  it("fails loudly when the host does", async () => {
    await expect(bunny(keys, answer({}, 401)).create("x")).rejects.toThrow("Video host answered 401");
    await expect(bunny(keys, answer({})).create("x")).rejects.toThrow("no video ID");
  });
});

describe("Bunny delivery figures", () => {
  it("are not asked for without the statistics key", async () => {
    const request = answer({});
    expect(await bunny(keys, request).delivered(new Date(0), new Date(1))).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it("are read for one pull zone with the statistics key, not the library key", async () => {
    const request = answer({ TotalBandwidthUsed: 1234 });
    const host = bunny({ ...keys, statistics: { apiKey: "stats-key", pullZoneId: "99" } }, request);
    expect(await host.delivered(new Date("2026-12-01T00:00:00Z"), new Date("2026-12-26T00:00:00Z"))).toBe(1234);
    const [url, init] = request.mock.calls[0]!;
    expect(String(url)).toBe("https://api.bunny.net/statistics?pullZone=99&dateFrom=2026-12-01T00%3A00%3A00.000Z&dateTo=2026-12-26T00%3A00%3A00.000Z&loadBandwidthUsed=true");
    expect(init).toMatchObject({ headers: { AccessKey: "stats-key" } });
  });

  it("fail loudly when the answer holds no figure", async () => {
    const host = bunny({ ...keys, statistics: { apiKey: "k", pullZoneId: "1" } }, answer({}));
    await expect(host.delivered(new Date(0), new Date(1))).rejects.toThrow("no bandwidth figure");
  });
});
