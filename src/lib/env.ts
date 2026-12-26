import { z } from "zod";

// Next.js replaces these at build time, so each name must be written out in full.
export const env = z.object({
  siteUrl: z.url(),
  supabaseUrl: z.url(),
  supabaseKey: z.string().min(1),
  /** Empty until the owner adds the Turnstile site key. The check is then not shown. */
  captchaSiteKey: z.string().default(""),
}).parse({
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  captchaSiteKey: process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY,
});
