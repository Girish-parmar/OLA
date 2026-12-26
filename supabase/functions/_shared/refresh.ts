/** Hex HMAC-SHA256 that proves a refresh request came from us. */
export async function signRefresh(secret: string, timestamp: number): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`refresh:${timestamp}`));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Tells the website that public course data changed. Call it after the change is saved.
 * Returns false when the site did not confirm. The change then shows within about 5 minutes.
 */
export async function refreshCatalogue(siteUrl: string, secret: string): Promise<boolean> {
  const timestamp = Math.floor(Date.now() / 1000);
  try {
    const response = await fetch(new URL("/api/revalidate", siteUrl), {
      method: "POST",
      headers: { "x-refresh-timestamp": String(timestamp), "x-refresh-signature": await signRefresh(secret, timestamp) },
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
