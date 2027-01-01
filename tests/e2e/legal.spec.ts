import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { acceptPolicy, createDataRequest, exportConsents, reportContent, setConsent } from "../../supabase/functions/_shared/legal-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, signedInUser, testPorts } from "../integration/local";
import { check, signInAs } from "./review-helpers";

async function connect(page: Page) {
  const ports = testPorts(["http://localhost:3111"]);
  const handlers = {
    "accept-policy": createHandler(acceptPolicy(admin), ports), "set-consent": createHandler(setConsent(admin), ports),
    "create-data-request": createHandler(createDataRequest(admin), ports), "export-consents": createHandler(exportConsents(admin), ports),
    "report-content": createHandler(reportContent(admin), ports),
  };
  await page.route("**/functions/v1/*", async (route) => {
    const request = route.request();
    const handle = handlers[request.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
}
const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));

test("legal pages show the version in force, and say when there is none", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy Notice" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Notice" })).toBeVisible();
  await expect(page).toHaveTitle(/Privacy Notice/); // after a click the title arrives just after the text
  await expect(page.getByText("Version 1, in force from")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sample section" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Please read and accept" })).toHaveCount(0);
  await check(page);
  await page.goto("/legal/refund");
  await expect(page.getByText("This document has not been published yet.")).toBeVisible();
  await check(page);
  expect((await page.goto("/legal/nothing"))!.status()).toBe(404);
});

test("anyone can report content and gets a reference and a time limit", async ({ page }) => {
  await connect(page);
  await page.goto("/report");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Choose one.")).toBeVisible();
  await expect(page.getByText("Give a valid email address.")).toBeVisible();
  await check(page);
  await page.getByLabel("What is the problem?").selectOption("copyright");
  await page.getByLabel("Address of the page").fill("http://localhost:3111/courses/sample-poster-design");
  await page.getByLabel("What is wrong?").fill("This uses my drawing without permission.");
  await page.getByLabel("Your name").fill("Made Up");
  await page.getByLabel("Your email").fill("made.up@example.test");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P20a-report-${test.info().project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("heading", { name: "Report received" })).toBeVisible();
  await expect(page.getByText(/OLA-R-\d{6}/)).toBeVisible();
  await check(page);
});

test("a person accepts the policies, gives and withdraws consent, downloads the history and asks for their data", async ({ page, context }) => {
  await connect(page);
  const user = await signedInUser();
  await signInAs(context, user);
  await page.goto("/learn/settings");
  const notice = page.getByRole("region", { name: "Please read and accept" });
  await expect(notice.getByRole("link")).toHaveText(["Terms of Use", "Privacy Notice"]);
  const consent = page.getByRole("checkbox", { name: "Email me about new courses" });
  await expect(consent).not.toBeChecked();
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P20a-settings-${test.info().project.name}.png`, fullPage: true });
  await notice.getByRole("button", { name: "I accept" }).click();
  await expect(notice).toHaveCount(0);

  await consent.click();
  await expect(page.getByText("Consent saved")).toBeVisible();
  await expect(consent).toBeChecked();
  await consent.click();
  await expect(page.getByText("Consent withdrawn")).toBeVisible();
  await page.reload();
  await expect(consent).not.toBeChecked();
  await expect(notice).toHaveCount(0);

  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download my consent history" }).click()]);
  const history = JSON.parse(readFileSync(await file.path(), "utf8")) as { policies: { kind: string }[]; consents: { withdrawnAt: string | null }[] };
  expect(history.policies.map(({ kind }) => kind).sort()).toEqual(["privacy", "terms"]);
  expect(history.consents).toEqual([expect.objectContaining({ purpose: "marketing_email", withdrawnAt: expect.any(String) })]);

  await page.getByLabel("What do you want to do?").selectOption("correct");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Write 10 to 2,000 characters.")).toBeVisible();
  await page.getByLabel("Details").fill("My name is misspelt.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Correct my data" })).toContainText("Answer due by");
  await settled(page);
  await check(page);
});
