import { expect, type Page, test } from "@playwright/test";
import { getFile } from "../../supabase/functions/_shared/file-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { createTicket, replyTicket, setTicketState } from "../../supabase/functions/_shared/ticket-actions.ts";
import { completeUpload, createUpload } from "../../supabase/functions/_shared/video-actions.ts";
import { pdf } from "../file-samples";
import { admin, person, signedInUser, testPorts } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const ports = testPorts(["http://localhost:3111"]);
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0).reverse()) await step(); });

async function connect(page: Page) {
  const handlers = {
    "create-ticket": createHandler(createTicket(admin), ports), "reply-ticket": createHandler(replyTicket(admin), ports), "set-ticket-state": createHandler(setTicketState(admin), ports),
    "create-upload": createHandler(createUpload(admin, null), ports), "complete-upload": createHandler(completeUpload(admin, null, async () => true), ports), "get-file": createHandler(getFile(admin), ports),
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
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P21a-${name}-${test.info().project.name}.png`, fullPage: true });
};

test("a visitor writes to support and gets a number", async ({ page }) => {
  await connect(page);
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send" }).click();
  for (const error of ["Choose what it is about.", "Write 20 to 5,000 characters.", "Use 2 to 120 characters.", "Give a valid email address."]) await expect(page.getByText(error, { exact: true })).toBeVisible();
  await expect(page.getByLabel("Add a file")).toHaveCount(0);
  await checkSettled(page);
  await shot(page, "help");
  await page.getByLabel("What is it about?").selectOption("other");
  await page.getByLabel("Your message").fill("Do you teach in Hindi as well?");
  await page.getByLabel("Your name").fill("Made Up");
  await page.getByLabel("Your email address").fill("made@example.test");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("heading", { name: "We have your message" })).toBeVisible();
  await expect(page.getByText(/Its number is OLA-T-\d{6}\./)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Support" })).toHaveCount(0);
  await checkSettled(page);
});

test("pages for signed-in people and staff stay closed to others", async ({ page, context }) => {
  await page.goto("/learn/support");
  await expect(page.getByRole("heading", { name: "You're signed out" })).toBeVisible();
  await signInAs(context, await signedInUser());
  await page.goto("/admin/tickets");
  await expect(page.getByRole("heading", { name: "You can't open this page" })).toBeVisible();
  await page.goto("/learn/support");
  await expect(page.getByText("You have not written to us yet.")).toBeVisible();
});

test("the complaints page names nobody until the owner does", async ({ page }) => {
  await page.goto("/grievance");
  await expect(page.getByText("We have not named our grievance officer yet.")).toBeVisible();
  await expect(page.getByText("within 24 hours and resolve it within 7 days")).toBeVisible();
  await expect(page.getByText("Without an account, write again and give the number.")).toBeVisible();
  await shot(page, "grievance");
});

test("a learner and an admin solve a ticket, and the learner opens it again", async ({ browser, page, context }) => {
  test.slow();
  const [boss, learner] = await Promise.all([person("admin"), person("user")]);
  clean.push(boss.removeRole);
  await connect(page);
  await signInAs(context, learner);
  await page.goto("/contact");
  await page.getByLabel("What is it about?").selectOption("privacy");
  await page.getByLabel("Your message").fill("Please remove my old phone number.");
  await page.getByLabel("Add a file").setInputFiles({ name: "old-number.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf()) });
  await expect(page.getByRole("button", { name: "Remove: old-number.pdf" })).toBeVisible();
  await checkSettled(page);
  await shot(page, "signed-in");
  await page.getByRole("button", { name: "Send" }).click();
  const number = (await page.getByText(/Its number is/).textContent())!.match(/OLA-T-\d+/)![0];
  await page.getByRole("link", { name: "Open Support" }).click();
  const mine = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: number }) });
  await expect(mine.getByText("Sent", { exact: true })).toBeVisible();

  const staffContext = await browser.newContext(test.info().project.use);
  clean.push(() => staffContext.close());
  const staff = await staffContext.newPage();
  await connect(staff);
  await signInAs(staffContext, boss);
  await staff.goto("http://localhost:3111/admin/tickets");
  const ticket = staff.getByRole("listitem").filter({ has: staff.getByRole("heading", { name: number }) });
  await expect(ticket.getByText("Urgent")).toBeVisible();
  await ticket.getByText("Messages and answer").click();
  await expect(ticket.getByText("Please remove my old phone number.")).toBeVisible();
  const [file] = await Promise.all([staffContext.waitForEvent("page"), ticket.getByRole("button", { name: "Open old-number.pdf" }).click()]);
  await file.close();
  await ticket.getByLabel("Who can read it?").selectOption("staff");
  await ticket.getByLabel("Message", { exact: false }).last().fill("Check the billing system too.");
  await ticket.getByRole("button", { name: "Send" }).click();
  await expect(ticket.getByText("Check the billing system too.")).toBeVisible();
  await ticket.getByRole("button", { name: `Acknowledge: ${number}` }).click();
  await ticket.getByRole("button", { name: `Take it: ${number}` }).click();
  await ticket.getByRole("button", { name: `Start work: ${number}` }).click();
  await expect(ticket.getByText(`Taken by ${boss.name}`)).toBeVisible();
  await ticket.getByRole("button", { name: `Resolve: ${number}` }).click();
  await expect(ticket.getByText("Answer the person before you resolve the ticket.")).toBeVisible();
  await ticket.getByLabel("Who can read it?").selectOption("person");
  await ticket.getByLabel("Message", { exact: false }).last().fill("The number is gone.");
  await ticket.getByRole("button", { name: "Send" }).click();
  await expect(ticket.getByText("The number is gone.")).toBeVisible();
  await checkSettled(staff);
  if (process.env.SHOTS) await ticket.screenshot({ path: `${process.env.SHOTS}/P21a-desk-${test.info().project.name}.png` });
  await ticket.getByRole("button", { name: `Resolve: ${number}` }).click();
  await expect(ticket).toHaveCount(0);

  await page.reload();
  await expect(mine.getByText("Resolved", { exact: true })).toBeVisible();
  await mine.getByText("Read and reply").click();
  await expect(mine.getByText("The number is gone.")).toBeVisible();
  await expect(mine.getByText("billing system")).toHaveCount(0);
  await checkSettled(page);
  await shot(page, "support");
  await mine.getByLabel("Your reply").fill("I still see it.");
  await mine.getByRole("button", { name: "Reply and open again" }).click();
  await expect(mine.getByText("Being worked on")).toBeVisible();
  await expect(mine.getByText("I still see it.")).toBeVisible();
});
