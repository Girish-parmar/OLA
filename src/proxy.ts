import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { siteRules } from "@/features/traffic/services/site-rules";
import { env } from "@/lib/env";
import { findRoute, safeNext, withNext } from "@/lib/routes";

/** Decides what a visit gets: another address, the maintenance page, sign-in, or the page itself. */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const found = findRoute(pathname);
  const { flags, redirects } = await siteRules();
  const moved = found?.fixed ? undefined : redirects[pathname];
  if (moved) return NextResponse.redirect(new URL(moved.to + search, request.url), moved.code);

  const { cookies, visitor, database } = await refreshSession(request);
  const keepCookies = (response: NextResponse) => {
    for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
    return response;
  };

  const closed = flags.maintenance && !found?.route.duringMaintenance && !(await worksHere(database, visitor));
  if (!closed && visitor === "signed-out" && (found?.route.signedIn || found?.route.rights)) {
    return keepCookies(NextResponse.redirect(new URL(withNext("/sign-in", safeNext(pathname + search)), request.url), 307));
  }

  // Every page has its own content policy. Only scripts carrying this visit's nonce can run.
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
    `connect-src 'self' ${new URL(env.supabaseUrl).origin} https://video.bunnycdn.com https://api.razorpay.com https://lumberjack.razorpay.com`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // The video player, the payment window, and the CAPTCHA when it is switched on.
    `frame-src https://player.mediadelivery.net https://api.razorpay.com https://checkout.razorpay.com${env.captchaSiteKey ? " https://challenges.cloudflare.com" : ""}`,
  ].join("; ");

  // Next.js reads the nonce from the request header and adds it to its own scripts.
  const headers = new Headers(request.headers);
  headers.set("x-page", pathname + search);
  // The page keeps its own copy of the switches, which can be seconds older. This tells it what was decided here.
  headers.set("x-site-closed", closed ? "yes" : "no");
  headers.set("Content-Security-Policy", policy);
  const response = closed
    ? NextResponse.rewrite(new URL("/maintenance", request.url), { request: { headers }, status: 503, headers: { "Retry-After": "600" } })
    : NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return keepCookies(response);
}

/** The people who can see the switches keep working during maintenance. */
async function worksHere(database: Database | null, visitor: Visitor) {
  if (!database || visitor !== "signed-in") return false;
  const { data } = await database.rpc("my_permissions");
  return Array.isArray(data) && (data.includes("flag.view") || data.includes("flag.edit"));
}

type Database = ReturnType<typeof createServerClient>;
/** Unknown when sign-in could not be reached. The page then decides. */
type Visitor = "signed-in" | "signed-out" | "unknown";
type Changed = { name: string; value: string; options: Record<string, unknown> }[];

/** Renews an expiring session before the page reads it. Visitors without one cost nothing. */
async function refreshSession(request: NextRequest): Promise<{ cookies: Changed; visitor: Visitor; database: Database | null }> {
  const changed: Changed = [];
  let visitor: Visitor = "signed-out";
  if (!request.cookies.getAll().some(({ name }) => name.includes("-auth-token"))) return { cookies: changed, visitor, database: null };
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
    const { data, error } = await database.auth.getUser();
    visitor = data.user ? "signed-in" : isAuthRetryableFetchError(error) ? "unknown" : "signed-out";
    // Records the visit. A session that was ended or timed out is signed out here.
    if (data.user && (await database.rpc("touch_session")).status === 401) {
      visitor = "signed-out";
      await database.auth.signOut({ scope: "local" });
    }
  } catch {
    // The page still loads. Rights are checked again by the database.
    visitor = "unknown";
  }
  return { cookies: changed, visitor, database };
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};
