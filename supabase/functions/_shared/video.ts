/** The video host, behind one small interface so it can be swapped. */
export type VideoHost = {
  create(title: string): Promise<string>;
  state(videoId: string): Promise<{ status: "uploading" | "processing" | "ready" | "failed"; durationS: number | null }>;
  /** What a browser needs to upload straight to the host, resumably (TUS). Holds no API key. */
  uploadTarget(videoId: string, expires: number): Promise<{ endpoint: string; headers: Record<string, string> }>;
  playbackUrl(videoId: string, expires: number): Promise<string>;
  /** Bytes delivered between two times, or null when the statistics key is not set. */
  delivered(from: Date, to: Date): Promise<number | null>;
};

/** `statistics` is a separate, account-level key, limited as far as Bunny allows. It may be left out. */
type BunnyKeys = { libraryId: string; apiKey: string; tokenKey: string; statistics?: { apiKey: string; pullZoneId: string } };

// Bunny's VideoModelStatus numbers. Check them against a real library before launch.
const READY = [4, 8];
const FAILED = [5, 6];

async function hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function bunny({ libraryId, apiKey, tokenKey, statistics }: BunnyKeys, request: typeof fetch = fetch): VideoHost {
  async function call(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    const response = await request(`https://video.bunnycdn.com/library/${encodeURIComponent(libraryId)}${path}`, {
      ...init,
      headers: { AccessKey: apiKey, Accept: "application/json", "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Video host answered ${response.status}`);
    return await response.json() as Record<string, unknown>;
  }
  return {
    async delivered(from, to) {
      if (!statistics) return null;
      const query = new URLSearchParams({ pullZone: statistics.pullZoneId, dateFrom: from.toISOString(), dateTo: to.toISOString(), loadBandwidthUsed: "true" });
      const response = await request(`https://api.bunny.net/statistics?${query}`, {
        headers: { AccessKey: statistics.apiKey, Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Video host statistics answered ${response.status}`);
      const { TotalBandwidthUsed: bytes } = await response.json() as { TotalBandwidthUsed?: unknown };
      if (typeof bytes !== "number" || bytes < 0) throw new Error("Video host sent no bandwidth figure");
      return bytes;
    },
    async create(title) {
      const { guid } = await call("/videos", { method: "POST", body: JSON.stringify({ title }) });
      if (typeof guid !== "string" || !guid) throw new Error("Video host sent no video ID");
      return guid;
    },
    async state(videoId) {
      const { status, length } = await call(`/videos/${encodeURIComponent(videoId)}`);
      const code = Number(status);
      return {
        status: READY.includes(code) ? "ready" : FAILED.includes(code) ? "failed" : code === 0 ? "uploading" : "processing",
        durationS: typeof length === "number" && length > 0 ? Math.round(length) : null,
      };
    },
    async uploadTarget(videoId, expires) {
      return {
        endpoint: "https://video.bunnycdn.com/tusupload",
        headers: {
          AuthorizationSignature: await hex(`${libraryId}${apiKey}${expires}${videoId}`),
          AuthorizationExpire: String(expires), LibraryId: libraryId, VideoId: videoId,
        },
      };
    },
    async playbackUrl(videoId, expires) {
      const token = await hex(`${tokenKey}${videoId}${expires}`);
      return `https://player.mediadelivery.net/embed/${encodeURIComponent(libraryId)}/${encodeURIComponent(videoId)}?token=${token}&expires=${expires}`;
    },
  };
}
