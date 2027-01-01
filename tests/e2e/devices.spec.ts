import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { revokeSession } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, signedInUser, testPorts, visitor } from "../integration/local";

const ORIGIN = "http://localhost:3111";

test.beforeEach(async ({ page }) => {
  const handle = createHandler(revokeSession(admin), testPorts([ORIGIN]));
  await page.route("**/functions/v1/revoke-session", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
});

test("a person signs out another device, then this one, and an ended session shows as signed out", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  const user = await signedInUser();

  // Sign this browser in through a confirmation-style session, without the Edge Function.
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  await page.goto(`/confirm?type=email&token_hash=${link.data.properties!.hashed_token}`);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Learning", exact: true })).toBeVisible();
  await page.goto("/learn/settings");

  await expect(page.getByRole("heading", { name: "Your devices" })).toBeVisible();
  await expect(page.locator("main li")).toHaveCount(2);
  await expect(page.getByText("This device")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P7-devices.png`, fullPage: true });

  await page.locator("main li button").click();
  await expect(page.locator("main li")).toHaveCount(1);
  expect((await user.client.rpc("my_devices")).status).toBe(401);

  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.goto("/learn/settings");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Flearn%2Fsettings$/);

  // Signed out from somewhere else: the next page clears this browser.
  const again = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  await page.goto(`/confirm?type=email&token_hash=${again.data.properties!.hashed_token}`);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Learning", exact: true })).toBeVisible();
  const elsewhere = visitor();
  await elsewhere.auth.signInWithPassword({ email: user.email, password: user.password });
  await elsewhere.auth.signOut({ scope: "others" });
  await page.goto("/learn/settings");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Flearn%2Fsettings$/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  expect(problems).toEqual([]);
});
