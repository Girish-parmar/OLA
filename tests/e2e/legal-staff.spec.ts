import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { createDataRequest, exportConsents, reportContent } from "../../supabase/functions/_shared/legal-actions.ts";
import { decideDataRequest, decideReport, publishPolicy, saveIncident, savePolicy } from "../../supabase/functions/_shared/legal-staff-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, signedInUser, testPorts } from "../integration/local";
import { localIndia } from "../../src/features/legal/schemas/staff";
import { check, signInAs } from "./review-helpers";

const ports = testPorts(["http://localhost:3111"]);
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0).reverse()) await step(); });

async function connect(page: Page) {
  const handlers = {
    "save-policy": createHandler(savePolicy(admin), ports), "publish-policy": createHandler(publishPolicy(admin), ports), "decide-report": createHandler(decideReport(admin), ports),
    "decide-data-request": createHandler(decideDataRequest(admin), ports), "save-incident": createHandler(saveIncident(admin), ports), "export-consents": createHandler(exportConsents(admin), ports),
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
/** A "saved" message stays while the pointer rests on it, and can cover a button. A person would move away, so the test does too. */
async function messagesGone(page: Page) {
  await page.mouse.move(0, 0);
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
}
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P20a-staff-${name}-${test.info().project.name}.png`, fullPage: true });
};

test("a learner cannot open the legal page", async ({ page, context }) => {
  await signInAs(context, await signedInUser());
  await page.goto("/admin/legal");
  await expect(page.getByRole("heading", { name: "You can't open this page" })).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
});

test("the super admin sees the lists but cannot decide", async ({ page, context }) => {
  const owner = await person("super_admin");
  clean.push(owner.removeRole);
  await signInAs(context, owner);
  await page.goto("/admin/legal");
  await expect(page.getByRole("tab")).toHaveText(["Reports", "Reviews", "Data requests", "Documents", "Incidents"]);
  await page.getByRole("tab", { name: "Incidents" }).click();
  await expect(page.getByLabel("Show")).toBeVisible();
  await expect(page.getByRole("button", { name: "Log an incident" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Courses to review" })).toHaveCount(0);
  await page.goto("/admin/courses");
  await expect(page.getByRole("heading", { name: "You can't open this page" })).toBeVisible();
});

test("an admin handles a report and a data request", async ({ page, context }) => {
  test.slow();
  const [boss, learner] = await Promise.all([person("admin"), signedInUser()]);
  clean.push(boss.removeRole);
  const name = `Made Up ${randomUUID().slice(0, 8)}`;
  const send = (action: Parameters<typeof createHandler>[0], token: string | null, input: object) =>
    createHandler(action, ports)(new Request("http://local.test", { method: "POST", headers: { origin: "http://localhost:3111", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ v: 1, ...input }) }));
  const sent = await (await send(reportContent(admin) as Parameters<typeof createHandler>[0], null, {
    category: "intimate_imagery", url: "http://localhost:3111/courses/sample-poster-design", details: "A made-up report for a test.", name, email: "made@example.test",
  })).json() as { data: { reference: string } };
  expect((await admin.from("profiles").update({ full_name: name }).eq("user_id", learner.id)).error).toBeNull();
  expect((await send(createDataRequest(admin) as Parameters<typeof createHandler>[0], learner.token, { kind: "correct", details: "My name is misspelt." })).status).toBe(200);

  await connect(page);
  await signInAs(context, boss);
  await page.goto("/admin/legal");
  const report = page.getByRole("listitem").filter({ hasText: sent.data.reference });
  await expect(report).toContainText("Due");
  await expect(report.getByRole("link", { name: "Open the course" })).toHaveAttribute("href", "/admin/courses/00000000-0000-4000-8000-0000000000e1");
  await checkSettled(page);
  await report.getByRole("button", { name: "Mark as removed" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Mark as removed" }).click();
  await expect(dialog.getByText("Give a reason of 10 to 500 characters.")).toBeVisible();
  await checkSettled(page);
  await dialog.getByLabel("Reason").fill("It was shown without consent.");
  await dialog.getByRole("button", { name: "Mark as removed" }).click();
  await expect(dialog).toHaveCount(0); // an open dialog hides the list behind it
  await expect(report).toHaveCount(0);
  await page.getByLabel("Show").selectOption("closed");
  await expect(report).toContainText("Removed");
  await report.getByText("Steps taken").click();
  await expect(report.getByText(`${boss.name}: Removed. It was shown without consent.`)).toBeVisible();
  await checkSettled(page);

  await page.getByRole("tab", { name: "Data requests" }).click();
  const request = page.getByRole("listitem").filter({ hasText: name });
  await expect(request).toContainText("My name is misspelt.");
  await request.getByRole("button", { name: "Mark as done" }).click();
  await dialog.getByLabel("Reason").fill("The name is now correct.");
  await dialog.getByRole("button", { name: "Mark as done" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(request).toHaveCount(0);
  await checkSettled(page);
  await shot(page, "requests");
});

test("an admin writes and publishes a document, and logs an incident", async ({ page, context }) => {
  test.slow();
  const boss = await person("admin");
  clean.push(boss.removeRole);
  // One document for each screen size, because these run at the same time. None of them is accepted by people.
  const kind = { "phone-light": "community", "phone-dark": "copyright", desktop: "cookies" }[test.info().project.name]!;
  await connect(page);
  await signInAs(context, boss);
  await page.goto("/admin/legal");
  await page.getByRole("tab", { name: "Documents" }).click();
  await page.getByLabel("Document", { exact: true }).selectOption(kind);
  await page.getByRole("button", { name: /^(Write a new version|Edit the draft)$/ }).click();
  const text = page.getByRole("textbox", { name: "Text" });
  await text.fill("Too short");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Write 20 to 1,00,000 characters.")).toBeVisible();
  await checkSettled(page);
  const body = `Made-up text for a test, ${randomUUID()}.`;
  await text.fill(body);
  await page.getByRole("button", { name: "Save draft" }).click();
  const newest = page.getByRole("listitem").first();
  await expect(newest).toContainText("Draft");
  await newest.getByRole("button", { name: "Publish" }).click();
  await checkSettled(page);
  await page.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(newest).toContainText("In force");
  await expect(newest.getByRole("button", { name: "Publish" })).toHaveCount(0);
  const live = await admin.rpc("current_policies");
  expect((live.data as { kind: string; body: string }[]).find((policy) => policy.kind === kind)?.body).toBe(body);

  await page.getByRole("tab", { name: "Incidents" }).click();
  await page.getByRole("button", { name: "Log an incident" }).click();
  await page.getByRole("button", { name: "Save incident" }).click();
  await expect(page.getByText("Use 2 to 120 characters.")).toBeVisible();
  await expect(page.getByText("Give a time that is not in the future.")).toBeVisible();
  await checkSettled(page);
  const title = `Lost laptop ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("What happened, in a few words").fill(title);
  await page.getByLabel("When it was found (India time)").fill(localIndia(new Date(Date.now() - 7 * 3_600_000).toISOString()));
  await page.getByLabel("Details").fill("A made-up incident for a test.");
  await page.getByRole("button", { name: "Save incident" }).click();
  const incident = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(incident).toContainText("Late");
  await shot(page, "incidents");
  await messagesGone(page);
  await incident.getByRole("button", { name: "Update" }).click();
  await page.getByRole("checkbox", { name: "Reported to CERT-In" }).check();
  await page.getByLabel("Add a note").fill("Reported by email.");
  await page.getByRole("button", { name: "Save incident" }).click();
  await expect(incident).toContainText("Reported by email.");
  await expect(incident).not.toContainText("Late");
  await checkSettled(page);
});
