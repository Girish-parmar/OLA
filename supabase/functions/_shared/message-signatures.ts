async function keyFor(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
/** Compared by the crypto library, which takes the same time for every wrong answer. */
async function matches(secret: string, text: string, signature: string): Promise<boolean> {
  if (secret.length < 32 || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => Number.parseInt(pair, 16));
  return await crypto.subtle.verify("HMAC", await keyFor(secret), bytes, new TextEncoder().encode(text));
}

/** True for a call to this action that the database signed within the last 5 minutes. */
export async function isSenderCall(secret: string, headers: Headers, nowSeconds: number, action = "send-emails"): Promise<boolean> {
  const time = headers.get("x-sender-timestamp") ?? "";
  const age = nowSeconds - Number(time);
  if (!/^\d{10}$/.test(time) || age > 300 || age < -60) return false;
  return await matches(secret, `${action}:${time}`, headers.get("x-sender-signature") ?? "");
}

// The link must work for as long as the email exists, so it has no end date. All it can do is withdraw one consent.
const text = (userId: string) => `unsubscribe:marketing_email:${userId}`;
export async function unsubscribeToken(secret: string, userId: string): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await keyFor(secret), new TextEncoder().encode(text(userId)));
  return `${userId}.${Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
/** The person the link was made for, or null. */
export async function unsubscriber(secret: string, token: string): Promise<string | null> {
  const [userId = "", signature = ""] = token.split(".");
  return await matches(secret, text(userId), signature) ? userId : null;
}
