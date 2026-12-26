import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { revokeSession } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, signedInUser, status, testPorts } from "../integration/local";
import { findSecrets } from "../secrets";

test("every answer carries the protective headers", async ({ request }) => {
  for (const path of ["/", "/sign-in", "/courses", "/sitemap.xml", "/no-such-page"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["strict-transport-security"], path).toBe("max-age=63072000; includeSubDomains");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["referrer-policy"], path).toMatch(/^(strict-origin-when-cross-origin|no-referrer)$/);
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
  const policy = (await request.get("/sign-in")).headers()["content-security-policy"]!;
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(policy).not.toContain("unsafe-eval");
  expect(policy).toContain("frame-ancestors 'none'");
});

test("an injected script does not run", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const script = document.createElement("div");
    script.innerHTML = '<img src="x" onerror="window.__injected = true">';
    document.body.append(script);
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as { __injected?: boolean }).__injected)).toBeUndefined();
});

test("nothing secret is in the files the browser can download", () => {
  const root = ".next/static";
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  expect(files.length).toBeGreaterThan(5);
  const secrets = [status.SECRET_KEY, status.SERVICE_ROLE_KEY, status.JWT_SECRET, process.env.E2E_REVALIDATE_SECRET].filter(Boolean) as string[];
  expect(secrets.length).toBeGreaterThan(2);
  const found: string[] = [];
  for (const entry of files) {
    const text = readFileSync(`${entry.parentPath}/${entry.name}`, "utf8");
    if (secrets.some((secret) => text.includes(secret))) found.push(`${entry.name}: a server key`);
    for (const name of findSecrets(text)) found.push(`${entry.name}: ${name}`);
  }
  expect(found).toEqual([]);
});

test("cookies alone cannot act, so another website cannot act for a signed-in person", async () => {
  const user = await signedInUser();
  const handle = createHandler(revokeSession(admin), testPorts(["http://localhost:3111"]));
  const send = (headers: Record<string, string>) => handle(new Request("http://local.test", { method: "POST", headers, body: JSON.stringify({ v: 1, all: true }) }));
  const cookie = `sb-127-auth-token=base64-${Buffer.from(JSON.stringify(user.session)).toString("base64")}`;
  expect((await send({ cookie })).status).toBe(401);
  expect((await send({ authorization: `Bearer ${user.token}`, origin: "https://evil.example.test" })).status).toBe(403);
  expect((await user.client.rpc("my_devices")).data).toHaveLength(1);
});
