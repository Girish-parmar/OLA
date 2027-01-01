import { expect, type Page, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { ROUTES } from "../../src/lib/routes";
import { signIn } from "../../supabase/functions/_shared/identity-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, signedInUser, testPorts, totpCode, visitor } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const ORIGIN = "http://localhost:3111";
const clean: (() => Promise<void>)[] = [];
test.afterAll(() => Promise.all(clean.splice(0).map((remove) => remove())));

const pages = Object.entries(ROUTES).map(([path, route]) => ({ path: path.replace(/\[[^\]]+\]/g, randomUUID()), staff: "rights" in route, signedIn: "signedIn" in route }));
const staffPages = pages.filter(({ staff }) => staff);

test("signed out, every private page leads to sign-in and remembers the page", async ({ request }) => {
  const restricted = pages.filter(({ staff, signedIn }) => staff || signedIn);
  expect(restricted.length).toBeGreaterThan(10);
  for (const { path } of restricted) {
    const answer = await request.get(path, { maxRedirects: 0 });
    expect(answer.status(), path).toBe(307);
    const to = new URL(answer.headers().location!, ORIGIN);
    expect([to.origin, to.pathname, to.searchParams.get("next")], path).toEqual([ORIGIN, "/sign-in", path === "/two-step" ? null : path]);
  }
});

test("typing a staff address as a learner shows that it is not for them", async ({ page, context }) => {
  await signInAs(context, await signedInUser());
  for (const { path } of staffPages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "You can't open this page" }), path).toBeVisible();
    await expect(page.getByRole("navigation"), path).toHaveCount(0);
  }
  await check(page);
});

async function connectSignIn(page: Page) {
  const handle = createHandler(signIn(admin, visitor), testPorts([ORIGIN]));
  await page.route("**/functions/v1/sign-in", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
}
async function fillIn(page: Page, one: { email: string; password: string }) {
  await page.getByLabel("Email").fill(one.email);
  await page.getByLabel("Password").fill(one.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("after sign-in and the code, staff land on the page they asked for", async ({ page }) => {
  await connectSignIn(page);
  const boss = await person("super_admin");
  clean.push(boss.removeRole);
  await page.goto("/super/switches");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsuper%2Fswitches$/);
  await fillIn(page, boss);
  await expect(page).toHaveURL(/\/two-step\?next=%2Fsuper%2Fswitches$/);
  await page.getByLabel("6-digit code").fill(totpCode(boss.secret!));
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(page).toHaveURL(/\/super\/switches$/);
  await expect(page.getByRole("heading", { name: "Maintenance mode" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Switches" })).toHaveAttribute("aria-current", "page");
  await check(page);
});

test("a link cannot send people to another website after sign-in", async ({ page }) => {
  await connectSignIn(page);
  await page.goto("/sign-in?next=//evil.example/steal");
  await fillIn(page, await signedInUser());
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(page.url()).toBe(`${ORIGIN}/`);
});

test("a switch is not changed without a reason and the right code", async ({ page, context }) => {
  const boss = await person("super_admin");
  clean.push(boss.removeRole);
  await signInAs(context, boss);
  const sent: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/functions/v1/")) sent.push(request.url()); });
  await page.goto("/super/switches");
  await page.getByRole("button", { name: "Turn on maintenance mode" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("The site is closed.")).toBeVisible();
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P23a-dialog-${test.info().project.name}.png` });
  await dialog.getByRole("button", { name: "Turn on maintenance mode" }).click();
  await expect(dialog.getByText("Give a reason of at least 10 characters")).toBeVisible();
  await expect(dialog.getByText("Enter the 6 digits")).toBeVisible();
  await dialog.getByLabel("Reason").fill("Trying with a wrong code");
  await dialog.getByLabel("6-digit code").fill("000000");
  await dialog.getByRole("button", { name: "Turn on maintenance mode" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("That code is wrong or has expired.");
  expect(sent).toEqual([]);
});

test("a moved page leads to its new address and keeps the query", async ({ request, page }) => {
  const answer = await request.get("/courses/sample-old-poster-course?from=mail", { maxRedirects: 0 });
  expect(answer.status()).toBe(301);
  expect(new URL(answer.headers().location!, ORIGIN).href).toBe(`${ORIGIN}/courses/sample-poster-design?from=mail`);
  await page.goto("/courses/sample-old-poster-course");
  await expect(page.getByRole("heading", { level: 1, name: "Sample: Poster design" })).toBeVisible();
  expect((await request.get("/courses/no-such-course")).status()).toBe(404);
});

test("only public pages may be listed by search engines", async ({ request }) => {
  for (const path of ["/", "/courses", "/about", "/contact", "/report", "/grievance"]) expect(await (await request.get(path)).text(), path).not.toContain('name="robots"');
  for (const path of ["/sign-in", "/sign-up", "/reset", "/maintenance", "/unsubscribe"]) expect(await (await request.get(path)).text(), path).toContain('name="robots" content="noindex');
});
