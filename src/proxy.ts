import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";

/** Gives every page its own content policy. Only scripts carrying this visit's nonce can run. */
export async function proxy(request: NextRequest) {
  const cookies = await refreshSession(request);
  const nonce = btoa(crypto.randomUUID());
  const development = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Thumbnails come from our own file storage, through links that last 5 minutes.
    `img-src 'self' data: blob: ${new URL(env.supabaseUrl).origin}`,
    "font-src 'self'",
    // Video files go straight from the browser to the video host.
    `connect-src 'self' ${new URL(env.supabaseUrl).origin} https://video.bunnycdn.com`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // The video player, and the CAPTCHA when it is switched on.
    `frame-src https://player.mediadelivery.net${env.captchaSiteKey ? " https://challenges.cloudflare.com" : ""}`,
  ].join("; ");

  // Next.js reads the nonce from the request header and adds it to its own scripts.
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
  return response;
}

/** Renews an expiring session before the page reads it. Visitors without one cost nothing. */
async function refreshSession(request: NextRequest) {
  const changed: { name: string; value: string; options: Record<string, unknown> }[] = [];
  if (!request.cookies.getAll().some(({ name }) => name.includes("-auth-token"))) return changed;
  const database = createServerClient(env.supabaseUrl, env.supabaseKey, {
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8_000) }) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const cookie of list) {
          request.cookies.set(cookie.name, cookie.value);
          changed.push(cookie);
        }
      },
    },
  });
  try {
    const { data } = await database.auth.getUser();
    // Records the visit. A session that was ended or timed out is signed out here.
    if (data.user && (await database.rpc("touch_session")).status === 401) await database.auth.signOut({ scope: "local" });
  } catch {
    // The page still loads. Rights are checked again by the database.
  }
  return changed;
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};
