import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

const status = JSON.parse(
  execFileSync("pnpm", ["-s", "supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
) as { API_URL: string; PUBLISHABLE_KEY: string };

const testMatch = ["public.spec.ts", "staff.spec.ts", "identity.spec.ts", "two-step.spec.ts", "devices.spec.ts", "security.spec.ts", "player.spec.ts", "upload.spec.ts", "builder.spec.ts", "review.spec.ts", "legal.spec.ts", "legal-staff.spec.ts", "messages.spec.ts", "inbox.spec.ts", "support.spec.ts", "traffic.spec.ts", "redirects.spec.ts", "payments.spec.ts", "learning.spec.ts", "certificates.spec.ts", "learner.spec.ts", "creator.spec.ts"];
const PORT = 3111;
// Made up for each run and shared with the refresh test.
process.env.E2E_REVALIDATE_SECRET ??= randomBytes(32).toString("hex");

const phone = { width: 360, height: 740 };

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: true,
  fullyParallel: true,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "phone-light", testMatch, use: { viewport: phone, colorScheme: "light" } },
    { name: "phone-dark", testMatch, use: { viewport: phone, colorScheme: "dark" } },
    { name: "desktop", testMatch, use: { viewport: { width: 1280, height: 800 } } },
    // Changes a course, so it runs alone after the others.
    { name: "refresh", testMatch: "refresh.spec.ts", dependencies: ["phone-light", "phone-dark", "desktop"] },
    // Makes a new course public, so it comes last.
    { name: "publish", testMatch: "publish.spec.ts", use: { viewport: phone }, dependencies: ["refresh"] },
    // Closes the whole site for a moment, so it runs after everything else.
    { name: "switches", testMatch: "switches.spec.ts", use: { viewport: phone }, dependencies: ["publish"] },
  ],
  webServer: {
    // Saved course data outlives a database reset and would name lessons that no longer exist.
    command: `node -e "fs.rmSync('.next/cache/fetch-cache',{recursive:true,force:true})" && pnpm build && pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
      DESIGN_PREVIEW: "1",
      REVALIDATE_SECRET: process.env.E2E_REVALIDATE_SECRET,
    },
  },
});
