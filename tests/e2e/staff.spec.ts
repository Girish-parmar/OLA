import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { assignRole, createRole, revokeRole, updateRole } from "../../supabase/functions/_shared/role-actions.ts";
import { getVideoUsage } from "../../supabase/functions/_shared/video-actions.ts";
import { fakeHost } from "../integration/video-fixtures";
import { admin, person, type RoleKey, testPorts, visitorKeys } from "../integration/local";

const ORIGIN = "http://localhost:3111";
const clean: (() => Promise<void>)[] = [];
test.afterAll(() => Promise.all(clean.map((remove) => remove())));

/** Puts a real session into the browser, in the cookies the app reads. P7 adds the sign-in page. */
async function signIn(context: BrowserContext, key: RoleKey) {
  const one = await person(key);
  clean.push(one.removeRole);
  const jar = new Map<string, string>();
  const client = createServerClient(visitorKeys.url, visitorKeys.key, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (list) => list.forEach(({ name, value }) => jar.set(name, value)) },
  });
  await client.auth.setSession(one.session);
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, url: ORIGIN })));
  return one;
}

/** Edge Functions do not run in the local stack here, so their real handlers answer from this process. */
async function connectActions(page: Page) {
  const ports = testPorts([ORIGIN]);
  const handlers = {
    "assign-role": createHandler(assignRole(admin), ports), "revoke-role": createHandler(revokeRole(admin), ports),
    "create-role": createHandler(createRole(admin), ports), "update-role": createHandler(updateRole(admin), ports),
    "get-video-usage": createHandler(getVideoUsage(admin, Object.assign(fakeHost(), { bytes: 3_000_000_000_000 })), ports),
  };
  await page.route("**/functions/v1/*", async (route) => {
    const request = route.request();
    const handler = handlers[request.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handler(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
}

async function check(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  // A message that is still fading in has too little contrast for a moment.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

test("signed out and without the right, the page says so and holds no names", async ({ page, context }) => {
  await page.goto("/super/roles");
  await expect(page.getByRole("heading", { name: "You're signed out" })).toBeVisible();
  await check(page);
  await signIn(context, "admin");
  for (const path of ["/super/roles", "/super/roles/rights"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "You can't open this page" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Admins and roles" })).toHaveCount(0);
    expect(await page.content()).not.toContain("example.test");
  }
  await check(page);
});

test("a super admin gives a role, sees it, and removes it", async ({ page, context }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  await connectActions(page);
  const [me, target] = await Promise.all([signIn(context, "super_admin"), person("user")]);

  await page.goto("/super/roles");
  await expect(page.getByRole("heading", { name: "People with staff roles" })).toBeVisible();
  await check(page);
  await page.getByLabel("Name, or full email").fill(me.email);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("You can't change your own role")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Give|Remove) / })).toHaveCount(0);

  await page.getByLabel("Name, or full email").fill(target.name);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: `Give a role to ${target.name}` }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Give role" }).click();
  await expect(dialog.getByText("Choose a role", { exact: true }).last()).toBeVisible();
  await expect(dialog.getByText("Give a reason of at least 10 characters")).toBeVisible();
  await dialog.getByLabel("Role").selectOption({ label: "Creator" });
  await dialog.getByText("Staff rights in this role: 1").click();
  await expect(dialog.getByText("course.create")).toBeVisible();
  await dialog.getByLabel("Last day").fill("2090-01-31");
  await dialog.getByLabel("Reason").fill("Teaches the poster course");
  await check(page);
  await dialog.getByRole("button", { name: "Give role" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`${target.name} now has the Creator role`)).toBeVisible();
  await expect(page.getByText("Ends 31 Jan 2090")).toBeVisible();
  const saved = await admin.from("user_roles").select("expires_at, reason, granted_by").eq("user_id", target.id).not("granted_by", "is", null).single();
  expect(saved.data).toEqual({ expires_at: "2090-01-31T18:29:59+00:00", reason: "Teaches the poster course", granted_by: me.id });

  await page.getByRole("button", { name: `Remove Creator from ${target.name}` }).click();
  await dialog.getByLabel("Reason").fill("No longer teaches here");
  await dialog.getByRole("button", { name: "Remove role" }).click();
  await expect(page.getByText("Ends 31 Jan 2090")).toBeHidden();
  expect(problems).toEqual([]);
});

test("the server's refusal is shown in plain words", async ({ page, context }) => {
  await connectActions(page);
  const [me, target] = await Promise.all([signIn(context, "super_admin"), person("user")]);
  await page.goto("/super/roles");
  await page.getByLabel("Name, or full email").fill(target.name);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: `Give a role to ${target.name}` }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Role").selectOption({ label: "Admin" });
  await dialog.getByLabel("Reason").fill("Joins the support team");
  // They lose their own role while the form is open.
  await me.removeRole();
  await dialog.getByRole("button", { name: "Give role" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("You do not have permission to do this.");
});

test("the rights grid shows and filters every right", async ({ page, context }) => {
  await signIn(context, "super_admin");
  await page.goto("/super/roles/rights");
  await expect(page.getByRole("row")).toHaveCount(43);
  await check(page);
  await page.getByLabel("Search rights").fill("admin.");
  // Roles made by other tests add columns, so look only for the one "Yes".
  await expect(page.getByRole("row", { name: /^admin\.assign( No)* Yes( No)*$/ })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(2);
});

test("a super admin makes a role, previews the change and saves it", async ({ page, context }) => {
  await connectActions(page);
  await signIn(context, "super_admin");
  const name = `Support ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/super/roles/rights");
  await page.getByRole("button", { name: "New role" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create role" }).click();
  await expect(dialog.getByText("Give a name of 2 to 120 characters")).toBeVisible();
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Copy rights from").selectOption({ label: "User" });
  await dialog.getByLabel("Reason").fill("New support team");
  await dialog.getByRole("button", { name: "Create role" }).click();
  await expect(dialog).toBeHidden();

  // Their own role has no boxes to tick.
  await expect(page.getByRole("checkbox", { name: /for SupAdmin$/ })).toHaveCount(0);
  await page.getByRole("checkbox", { name: `ticket.view for ${name}` }).check();
  await expect(page.getByRole("status").filter({ hasText: "1 added, 0 removed" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "ticket.view for Admin" })).toBeDisabled();
  await check(page);
  await page.getByRole("button", { name: "Review and save" }).click();
  await expect(dialog.getByText("People with this role: 0.")).toBeVisible();
  await dialog.getByLabel("Reason").fill("Support needs to read tickets");
  await dialog.getByRole("button", { name: "Save rights" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("checkbox", { name: `ticket.view for ${name}` })).toBeChecked();
  await expect(page.getByRole("status").filter({ hasText: "Unsaved" })).toHaveCount(0);
});

test("a super admin sees video usage and the warning", async ({ page, context }) => {
  await signIn(context, "super_admin");
  await connectActions(page);
  await page.goto("/super/video");
  await expect(page.getByRole("alert").filter({ hasText: "warning limit" })).toHaveText("The estimate has reached the warning limit of $66.00.");
  await expect(page.getByText("3,000 GB")).toBeVisible();
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P9-usage.png`, fullPage: true });
});
