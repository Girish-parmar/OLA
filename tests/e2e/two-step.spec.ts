import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { signIn } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, roleId, signedInUser, testPorts, totpCode, visitor } from "../integration/local";

const ORIGIN = "http://localhost:3111";
const SEED_SUPER = "00000000-0000-4000-8000-000000000001";
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(() => Promise.all(clean.map((remove) => remove())));

test.beforeEach(async ({ page }) => {
  const handle = createHandler(signIn(admin, visitor), testPorts([ORIGIN]));
  await page.route("**/functions/v1/sign-in", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
});

/** A super_admin who has not set up two-step yet. */
async function newBoss() {
  const user = await signedInUser();
  await admin.from("profiles").update({ full_name: "Test Boss", state: "active" }).eq("user_id", user.id);
  const change = { p_actor: SEED_SUPER, p_user: user.id, p_role: await roleId("super_admin"), p_reason: "Made for an automatic test", p_ip: null, p_request_id: null };
  expect((await admin.rpc("assign_role", { ...change, p_expires_at: null })).error).toBeNull();
  clean.push(() => admin.rpc("revoke_role", change));
  return user;
}

async function check(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

async function signInAs(page: Page, email: string, password: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("an admin sets up two-step, then signs in with a code and with a recovery code", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  const boss = await newBoss();

  await signInAs(page, boss.email, boss.password);
  await expect(page.getByRole("heading", { name: "Set up two-step sign-in" })).toBeVisible();
  // Going around the screen changes nothing: staff pages send them back.
  await page.goto("/super/roles");
  await expect(page).toHaveURL(/\/two-step$/);
  await check(page);
  await page.getByRole("button", { name: "Set up" }).click();
  await expect(page.getByRole("img", { name: "QR code for your authenticator app" })).toBeVisible();
  const secret = (await page.locator("code").first().textContent())!;
  await page.getByLabel("6-digit code").fill("12");
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("Enter the 6 digits")).toBeVisible();
  await check(page);
  await page.getByLabel("6-digit code").fill(totpCode(secret));
  await page.getByRole("button", { name: "Check code" }).click();

  await expect(page.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  await expect(page.locator("main li")).toHaveCount(10);
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P7-codes.png`, fullPage: true });
  const recovery = (await page.locator("main li").first().textContent())!;
  await page.getByRole("button", { name: "I've saved them" }).click();
  await page.goto("/super/roles");
  await expect(page.getByRole("heading", { name: "People with staff roles" })).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Sign out" }).click();
  await signInAs(page, boss.email, boss.password);
  await expect(page.getByRole("heading", { name: "Two-step sign-in" })).toBeVisible();
  await check(page);
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page.getByText("That code is wrong or has expired.")).toBeVisible();
  await page.getByRole("button", { name: "Use a recovery code instead" }).click();
  await page.getByLabel("Recovery code").fill(recovery);
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page).toHaveURL(`${ORIGIN}/`);

  await page.goto("/two-step");
  await expect(page.getByRole("heading", { name: "Two-step sign-in is on" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change authenticator app" })).toBeVisible();
  await check(page);
  expect(problems).toEqual([]);
});

test("anyone may turn two-step on and off, and signed-out visitors are told so", async ({ page }) => {
  await page.goto("/two-step");
  await expect(page.getByRole("heading", { name: "You're signed out" })).toBeVisible();
  await check(page);

  const user = await signedInUser();
  await signInAs(page, user.email, user.password);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.goto("/two-step");
  await page.getByRole("button", { name: "Set up" }).click();
  await page.getByLabel("6-digit code").fill(totpCode((await page.locator("code").first().textContent())!));
  await page.getByRole("button", { name: "Check code" }).click();
  await page.getByRole("button", { name: "I've saved them" }).click();
  await page.goto("/two-step");
  await page.getByRole("button", { name: "Turn off two-step" }).click();
  await expect(page.getByRole("heading", { name: "Set up two-step sign-in" })).toBeVisible();
  // It can be set up again: nothing from the old one is left behind.
  await page.getByRole("button", { name: "Set up" }).click();
  await expect(page.getByRole("img", { name: "QR code for your authenticator app" })).toBeVisible();
});
