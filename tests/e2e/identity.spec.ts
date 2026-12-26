import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { signIn } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, testPorts, visitor } from "../integration/local";

const ORIGIN = "http://localhost:3111";

/** Edge Functions do not run in the local stack here, so the real handler answers from this process. */
test.beforeEach(async ({ page }) => {
  const handle = createHandler(signIn(admin, visitor), testPorts([ORIGIN]));
  await page.route("**/functions/v1/sign-in", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
});

async function check(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

/** Reads the link from the local mail box, as the person would from their email. */
async function emailLink(page: Page, to: string, subject: string): Promise<string> {
  let link = "";
  await expect.poll(async () => {
    const found = await (await page.request.get(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${to} subject:"${subject}"`)}`)).json() as { messages: { ID: string }[] };
    if (!found.messages[0]) return "";
    const mail = await (await page.request.get(`http://127.0.0.1:54324/api/v1/message/${found.messages[0].ID}`)).json() as { HTML: string };
    link = /href="([^"]+)"/.exec(mail.HTML)?.[1]?.replaceAll("&amp;", "&") ?? "";
    return link;
  }).toContain("/confirm?token_hash=");
  return link;
}

async function fill(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
}

test("sign up, confirm, sign out, sign in, and reset the password", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  const email = `${crypto.randomUUID()}@example.test`;

  await page.goto("/sign-up");
  await check(page);
  await fill(page, email, "first-password-1");
  await page.getByLabel("Date of birth").fill("2020-01-01");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("You must be 18 or older to create an account")).toBeVisible();
  await page.getByLabel("Date of birth").fill("1990-01-01");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  await page.goto(await emailLink(page, email, "Confirm your email"));
  await check(page);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  await page.getByRole("link", { name: "Sign in" }).click();
  await check(page);
  await fill(page, email, "not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("The email or password is wrong.")).toBeVisible();
  await fill(page, email, "first-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();

  await page.goto("/reset");
  await check(page);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(await emailLink(page, email, "Set a new password"));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("New password").fill("second-password-2");
  await check(page);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("heading", { name: "Password changed" })).toBeVisible();
  expect((await visitor().auth.signInWithPassword({ email, password: "second-password-2" })).error).toBeNull();
  expect(problems).toEqual([]);
});

test("a used or made-up link says so", async ({ page }) => {
  await page.goto(`/confirm?type=email&token_hash=${"a".repeat(56)}`);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByText("This link has expired or was already used. Ask for a new one.")).toBeVisible();
  expect((await page.request.get("/confirm?type=email")).status()).toBe(404);
});
