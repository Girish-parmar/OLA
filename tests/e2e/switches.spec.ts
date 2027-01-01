import { expect, type Page, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { setFlag } from "../../supabase/functions/_shared/flag-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { createTicket } from "../../supabase/functions/_shared/ticket-actions.ts";
import { admin, person, signedInUser, testPorts, totpCode, visitor } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const ORIGIN = "http://localhost:3111";
test.describe.configure({ mode: "serial" });
test.setTimeout(90_000);

type Boss = Awaited<ReturnType<typeof person>>;
let boss: Boss;
test.beforeAll(async () => { boss = await person("super_admin"); });
test.afterAll(async () => {
  // If a test stopped half-way, the site is opened again.
  const { data } = await admin.from("feature_flags").select("key, enabled");
  for (const { key, enabled } of data ?? []) {
    const normal = key !== "maintenance";
    if (enabled === normal) continue;
    const again = visitor();
    const signedIn = await again.auth.signInWithPassword({ email: boss.email, password: boss.password });
    await again.auth.mfa.challengeAndVerify({ factorId: boss.factorId!, code: totpCode(boss.secret!) });
    const { session_id: session } = JSON.parse(atob(signedIn.data.session!.access_token.split(".")[1]!.replaceAll("-", "+").replaceAll("_", "/"))) as { session_id: string };
    const put = await admin.rpc("set_flag", { p_user: boss.id, p_session: session, p_key: key, p_enabled: normal, p_reason: "Put back after a test", p_ip: null, p_request_id: null });
    expect(put.error).toBeNull();
  }
  await boss.removeRole();
});

async function connect(page: Page) {
  const handle = createHandler(setFlag(admin), testPorts([ORIGIN]));
  await page.route("**/functions/v1/set-flag", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
}
async function flip(page: Page, name: string, reason: string) {
  await page.getByRole("button", { name }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason").fill(reason);
  await dialog.getByLabel("6-digit code").fill(totpCode(boss.secret!));
  await dialog.getByRole("button", { name }).click();
  await expect(dialog).toHaveCount(0);
}
const shot = (page: Page, name: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/P23a-${name}.png`, fullPage: true }) : null);

test("maintenance mode closes the site for visitors and learners, and staff open it again", async ({ page, context, browser, request }) => {
  await connect(page);
  await signInAs(context, boss);
  await page.goto("/super/switches");
  await shot(page, "switches");
  // A learner was just here, so the page's own copy of the switches still says "open" when the site closes.
  const outside = await browser.newContext({ baseURL: ORIGIN, viewport: { width: 360, height: 740 } });
  const learner = await signedInUser();
  await signInAs(outside, learner);
  const other = await outside.newPage();
  await other.goto("/learn/support");
  await expect(other.getByRole("button", { name: "I accept" })).toBeVisible();
  await flip(page, "Turn on maintenance mode", "Moving the database");
  await expect(page.getByText("The site is closed.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn off maintenance mode" })).toBeVisible();

  // Each web server keeps the switches for 10 seconds.
  await expect.poll(async () => (await request.get("/courses")).status(), { timeout: 20_000 }).toBe(503);
  const closed = await request.get("/courses/sample-poster-design");
  expect(closed.status()).toBe(503);
  expect(closed.headers()["retry-after"]).toBe("600");
  expect(closed.headers()["content-security-policy"]).toContain("nonce-");
  expect(await closed.text()).not.toContain("Poster design");
  for (const path of ["/sign-in", "/reset", "/unsubscribe"]) expect((await request.get(path)).status(), path).toBe(200);

  await other.goto("/learn/support");
  await expect(other.getByRole("heading", { name: "We're updating the academy" })).toBeVisible();
  await expect(other.getByRole("button", { name: "I accept" })).toHaveCount(0);
  await check(other);
  await shot(other, "maintenance");

  const ticket = createHandler(createTicket(admin), testPorts([ORIGIN]));
  const answer = await ticket(new Request("http://local.test", {
    method: "POST", headers: { authorization: `Bearer ${learner.token}` }, body: JSON.stringify({ v: 1, category: "other", body: "A question while the site is closed", files: [] }),
  }));
  expect([answer.status, (await answer.json() as { error: { code: string } }).error.code]).toEqual([503, "FEATURE_DISABLED"]);

  await page.goto("/courses");
  await expect(page.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
  await page.goto("/super/switches");
  await flip(page, "Turn off maintenance mode", "The database has moved");
  await expect(page.getByText("The site is open to everyone.")).toBeVisible();
  await expect.poll(async () => (await request.get("/courses")).status(), { timeout: 20_000 }).toBe(200);
  await outside.close();

  const log = await admin.from("audit_logs").select("after").eq("actor_id", boss.id).eq("action", "flag.changed").order("created_at");
  expect(log.data!.map(({ after }) => (after as { reason: string }).reason)).toEqual(["Moving the database", "The database has moved"]);
});

test("closing new accounts closes the page and the database behind it", async ({ page, context, browser, request }) => {
  await connect(page);
  await signInAs(context, await bossAgain());
  await page.goto("/super/switches");
  await flip(page, "Close new accounts", "Too many false accounts");
  await expect(page.getByText("Nobody can create an account.")).toBeVisible();

  const outside = await browser.newContext({ baseURL: ORIGIN, viewport: { width: 360, height: 740 } });
  const other = await outside.newPage();
  await expect.poll(async () => (await request.get("/sign-up")).text(), { timeout: 20_000 }).toContain("New accounts are closed for now");
  await other.goto("/sign-up");
  await expect(other.getByRole("heading", { name: "New accounts are closed for now" })).toBeVisible();
  await expect(other.getByLabel("Password")).toHaveCount(0);
  await check(other);
  await outside.close();
  // Straight to Supabase, past our page.
  const email = `${randomUUID()}@example.test`;
  const direct = await visitor().auth.signUp({ email, password: randomUUID(), options: { data: { dob: "1990-01-01" } } });
  expect(direct.error).not.toBeNull();
  expect(direct.data.user).toBeNull();

  await flip(page, "Open new accounts", "The false accounts are gone");
  await expect(page.getByText("People can create an account.")).toBeVisible();
  await expect.poll(async () => (await request.get("/sign-up")).text(), { timeout: 20_000 }).not.toContain("New accounts are closed for now");
});

/** The first test used up the old session's refresh token. */
async function bossAgain() {
  const client = visitor();
  await client.auth.signInWithPassword({ email: boss.email, password: boss.password });
  await client.auth.mfa.challengeAndVerify({ factorId: boss.factorId!, code: totpCode(boss.secret!) });
  return { session: (await client.auth.getSession()).data.session! };
}
