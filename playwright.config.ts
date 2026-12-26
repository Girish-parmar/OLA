import { execFileSync } from "node:child_process";
import { defineConfig } from "@playwright/test";

const status = JSON.parse(
  execFileSync("pnpm", ["-s", "supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
) as { API_URL: string; PUBLISHABLE_KEY: string };

const PORT = 3111;
const phone = { width: 360, height: 740 };

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: true,
  fullyParallel: true,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "phone-light", use: { viewport: phone, colorScheme: "light" } },
    { name: "phone-dark", use: { viewport: phone, colorScheme: "dark" } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `pnpm build && pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
      DESIGN_PREVIEW: "1",
    },
  },
});
