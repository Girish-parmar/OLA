import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { deleteRedirect, saveRedirect } from "../../supabase/functions/_shared/redirect-actions.ts";
import { admin, person, testPorts } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const ORIGIN = "http://localhost:3111";
const clean: (() => Promise<void>)[] = [];
test.afterAll(() => Promise.all(clean.splice(0).map((remove) => remove())));

test("a missing page is reported, sent to a new address, and put back", async ({ page, context, request, browser }) => {
  test.setTimeout(75_000);
  const old = `/courses/gone-${randomUUID()}`;
  const visitor = await browser.newContext({ baseURL: ORIGIN });
  const outside = await visitor.newPage();
  const noted = outside.waitForResponse((answer) => answer.url().includes("/rpc/note_broken_link"));
  await outside.goto(`${old}?email=private`);
  await expect(outside.getByRole("heading", { level: 1 })).toBeVisible();
  const sent = (await noted).request();
  expect(sent.postDataJSON()).toEqual({ p_path: old });

  const handlers = { "save-redirect": createHandler(saveRedirect(admin), testPorts([ORIGIN])), "delete-redirect": createHandler(deleteRedirect(admin), testPorts([ORIGIN])) };
  await page.route("**/functions/v1/*", async (route) => {
    const sentBy = route.request();
    const handle = handlers[sentBy.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handle(new Request(sentBy.url(), { method: "POST", headers: await sentBy.allHeaders(), body: sentBy.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  const staff = await person("admin");
  clean.push(staff.removeRole);
  await signInAs(context, staff);
  await page.goto("/admin/settings");
  await expect(page.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 3, name: old })).toBeVisible();
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/CR11-${test.info().project.name}.png`, fullPage: true });

  await page.getByRole("button", { name: `Send to another page: ${old}` }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Old address")).toHaveValue(old);
  await dialog.getByLabel("New address").fill("https://evil.example");
  await dialog.getByLabel("Reason").fill("This course has a new name");
  await dialog.getByRole("button", { name: "Add a moved page" }).click();
  await expect(dialog.getByText("Start with one /")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/CR11-dialog-${test.info().project.name}.png` });
  await dialog.getByLabel("New address").fill("/courses/sample-poster-design");
  await dialog.getByRole("button", { name: "Add a moved page" }).click();
  await expect(dialog).toHaveCount(0);
  const remove = page.getByRole("button", { name: `Remove the move from ${old}` });
  await expect(remove).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: old })).toHaveCount(0);

  const status = async () => (await request.get(old, { maxRedirects: 0 })).status();
  await expect.poll(status, { timeout: 20_000 }).toBe(302);
  await outside.goto(old);
  await expect(outside).toHaveURL(/\/courses\/sample-poster-design$/);

  await remove.click();
  await page.getByRole("dialog").getByLabel("Reason").fill("The old page is coming back");
  await page.getByRole("dialog").getByRole("button", { name: "Remove this moved page" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(remove).toHaveCount(0);
  await expect.poll(status, { timeout: 20_000 }).toBe(404);
  await visitor.close();
});

test("pages that exist are never reported as missing", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => { if (request.url().includes("note_broken_link")) calls.push(request.url()); });
  for (const path of ["/", "/courses", "/courses/sample-poster-design"]) { await page.goto(path); await page.waitForLoadState("networkidle"); }
  expect(calls).toEqual([]);
});
