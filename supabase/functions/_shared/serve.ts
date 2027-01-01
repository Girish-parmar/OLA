import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { type Mailer, resend } from "./email.ts";
import type { Links } from "./email-delivery.ts";
import { type PaymentProvider, razorpay } from "./payments.ts";
import { type ActionConfig, createHandler } from "./pipeline.ts";
import { refreshCatalogue } from "./refresh.ts";
import { supabasePorts } from "./supabase-ports.ts";
import { bunny, type VideoHost } from "./video.ts";

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

type Handle = (request: Request) => Promise<Response>;

/** Starts one Edge Function. Everything testable lives in the action, not here. */
export function serve<Schema extends z.ZodType>(action: (admin: SupabaseClient) => ActionConfig<Schema>, wrap = (handle: Handle) => handle): void {
  const admin = createClient(required("SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const origins = required("ALLOWED_ORIGINS").split(",").map((origin) => origin.trim()).filter(Boolean);
  Deno.serve(wrap(createHandler(action(admin), supabasePorts(admin, origins))));
}

/** Null until all three video keys are set, so the actions say so instead of failing. */
export function videoFromEnv(): VideoHost | null {
  const libraryId = Deno.env.get("VIDEO_LIBRARY_ID");
  const apiKey = Deno.env.get("VIDEO_API_KEY");
  const tokenKey = Deno.env.get("VIDEO_TOKEN_KEY");
  const statsKey = Deno.env.get("VIDEO_STATS_API_KEY");
  const pullZoneId = Deno.env.get("VIDEO_PULL_ZONE_ID");
  const statistics = statsKey && pullZoneId ? { apiKey: statsKey, pullZoneId } : undefined;
  return libraryId && apiKey && tokenKey ? bunny({ libraryId, apiKey, tokenKey, statistics }) : null;
}

/** Tells the website to rebuild its public course pages. */
export function refreshFromEnv(): () => Promise<boolean> {
  const site = Deno.env.get("SITE_URL");
  const secret = Deno.env.get("REVALIDATE_SECRET");
  return async () => (site && secret ? refreshCatalogue(site, secret) : false);
}

/** Null until every email setting is there, so no email is taken that cannot be sent. */
export function emailFromEnv(): { mailer: Mailer; links: Links } | null {
  const [apiKey, from, siteUrl, unsubscribeSecret, supabaseUrl] = ["EMAIL_API_KEY", "EMAIL_FROM", "SITE_URL", "UNSUBSCRIBE_SECRET", "SUPABASE_URL"].map((name) => Deno.env.get(name) ?? "");
  if (!apiKey || !from || !siteUrl || !supabaseUrl || (unsubscribeSecret ?? "").length < 32) return null;
  return { mailer: resend({ apiKey, from }), links: { siteUrl, unsubscribeSecret: unsubscribeSecret!, unsubscribeUrl: `${supabaseUrl}/functions/v1/unsubscribe` } };
}

/** Null until both keys are set. Real-money keys are refused everywhere except production. */
export function paymentsFromEnv(): PaymentProvider | null {
  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) return null;
  if (!keyId.startsWith("rzp_test_") && Deno.env.get("APP_ENV") !== "production") throw new Error("Only test payment keys may be used here");
  return razorpay({ keyId, keySecret });
}
