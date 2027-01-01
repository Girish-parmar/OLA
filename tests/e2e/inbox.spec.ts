import { expect, type Page, test } from "@playwright/test";
import { setConsent } from "../../supabase/functions/_shared/legal-actions.ts";
import { markRead, saveTemplate, sendTest, unsubscribe } from "../../supabase/functions/_shared/message-actions.ts";
import { unsubscribeToken } from "../../supabase/functions/_shared/message-signatures.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, signedInUser, testPorts } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const secret = "s".repeat(32);
const ports = testPorts(["http://localhost:3111"]);
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0).reverse()) await step(); });

async function connect(page: Page) {
  const handlers = {
    "mark-read": createHandler(markRead(admin), ports), "save-template": createHandler(saveTemplate(admin), ports),
    "send-test": createHandler(sendTest(admin), ports), unsubscribe: createHandler(unsubscribe(admin, secret), ports),
  };
  await page.route("**/functions/v1/*", async (route) => {
    const request = route.request();
    const handle = handlers[request.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
}
async function checkSettled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  await check(page);
}
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P17a-${name}-${test.info().project.name}.png`, fullPage: true });
};

test("an admin edits a template, sends a test, and reads it in their messages", async ({ page, context }) => {
  test.slow();
  const boss = await person("admin");
  clean.push(boss.removeRole);
  // One template for each screen size, because these run at the same time.
  const event = { "phone-light": "course_approved", "phone-dark": "course_changes", desktop: "data_request_decided" }[test.info().project.name]!;
  const { data: old } = await boss.client.from("templates").select("id, title, body, variables").eq("event", event).eq("channel", "in_app").single();
  clean.push(async () => {
    const { data, error } = await boss.client.from("templates").select("updated_at").eq("id", old!.id).single();
    expect(error).toBeNull();
    expect((await admin.rpc("save_template", { p_user: boss.id, p_template: old!.id, p_title: old!.title, p_body: old!.body, p_seen: data!.updated_at, p_ip: null, p_request_id: null })).error).toBeNull();
  });
  await connect(page);
  await signInAs(context, boss);
  await page.goto("/admin/messages");
  await expect(page.getByRole("link", { name: "Messages" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: `Edit: ${old!.title}, In the app` }).click();
  await page.getByLabel("Text").fill("About {wrong}");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Only use the variables listed here.")).toBeVisible();
  const name = (old!.variables as string[])[0]!;
  await page.getByLabel("Text").fill(`Changed for a test: {${name}}.`);
  await expect(page.getByRole("region", { name: "Preview" })).toContainText(`Changed for a test: [${name}].`);
  await checkSettled(page);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`Changed for a test: {${name}}.`)).toBeVisible();
  await page.getByRole("button", { name: `Send a test to me: ${old!.title}, In the app` }).click();
  await expect(page.getByText("Test sent. Open your messages to see it.")).toBeVisible();
  await page.getByRole("button", { name: `Send a test to me: ${old!.title}, By email` }).click();
  await expect(page.getByText("Test email on its way to you")).toBeVisible();
  await page.getByRole("tab", { name: "Sent emails" }).click();
  const row = page.getByRole("listitem").filter({ hasText: `Test: ${old!.title}` }).first();
  await expect(row).toContainText(`${boss.email[0]}***@example.test`);
  await expect(page.getByText(boss.email)).toHaveCount(0);
  await checkSettled(page);
  await shot(page, "outbox");

  await page.goto("/");
  const bell = page.getByRole("banner").getByRole("link", { name: /Messages/ });
  await expect(bell).toContainText("unread");
  const signOut = await page.getByRole("button", { name: "Sign out" }).boundingBox();
  expect(signOut!.height).toBeLessThan(46); // one line, MISTAKES #17
  await check(page);
  await bell.click();
  const message = page.getByRole("listitem").filter({ hasText: `Test: ${old!.title}` });
  await expect(message).toContainText(`Changed for a test: [${name}].`);
  await expect(message).toContainText("New");
  await expect(page).toHaveTitle(/Messages/);
  await checkSettled(page);
  await shot(page, "inbox");
  await message.getByRole("button", { name: "Mark as read" }).click();
  await expect(message.getByText("New")).toHaveCount(0);
  await expect(message.getByRole("link", { name: "Open" })).toBeVisible();
});

test("messages are private, and an empty list says so", async ({ page, context }) => {
  await page.goto("/learn/notifications");
  await expect(page.getByRole("heading", { name: "You're signed out" })).toBeVisible();
  await signInAs(context, await signedInUser());
  await page.goto("/learn/notifications");
  await expect(page.getByText("No messages yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
  await check(page);
  await page.goto("/admin/messages");
  await expect(page.getByRole("heading", { name: "You can't open this page" })).toBeVisible();
});

test("an unsubscribe link stops marketing only when the button is pressed", async ({ page }) => {
  const user = await signedInUser();
  const agree = createHandler(setConsent(admin), ports);
  expect((await agree(new Request("http://local.test", { method: "POST", headers: { authorization: `Bearer ${user.token}` }, body: JSON.stringify({ v: 1, purpose: "marketing_email", granted: true }) }))).status).toBe(200);
  const open = async () => (await user.client.from("consents").select("id").is("withdrawn_at", null)).data!.length;
  await connect(page);
  await page.goto("/unsubscribe?token=broken");
  await page.getByRole("button", { name: "Stop these emails" }).click();
  await expect(page.getByText("This link is not complete.", { exact: false })).toBeVisible();
  await page.goto(`/unsubscribe?token=${await unsubscribeToken(secret, user.id)}`);
  await expect(page.getByRole("heading", { name: "Stop emails about courses and offers" })).toBeVisible();
  expect(await open()).toBe(1);
  await check(page);
  await page.getByRole("button", { name: "Stop these emails" }).click();
  await expect(page.getByRole("heading", { name: "You won't get these emails any more" })).toBeVisible();
  expect(await open()).toBe(0);
  await check(page);
});
