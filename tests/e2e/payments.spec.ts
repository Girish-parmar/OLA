import { expect, type Page, test } from "@playwright/test";
import { createOrder, decideRefund, requestRefund, verifyPayment } from "../../supabase/functions/_shared/payment-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, testPorts } from "../integration/local";
import { acceptPolicies, fakeRazorpay } from "../integration/payment-fixtures";
import { check, signInAs } from "./review-helpers";

const ports = testPorts(["http://localhost:3111"]);
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0)) await step(); });

/** The real handlers answer. Only Razorpay and its window are stand-ins. */
async function connect(page: Page, razorpay: ReturnType<typeof fakeRazorpay>) {
  const handlers = {
    "create-order": createHandler(createOrder(admin, razorpay), ports), "verify-payment": createHandler(verifyPayment(admin, razorpay), ports),
    "request-refund": createHandler(requestRefund(admin), ports), "decide-refund": createHandler(decideRefund(admin, razorpay), ports),
  };
  await page.route("**/functions/v1/*", async (route) => {
    const request = route.request();
    const handle = handlers[request.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
}
async function connectWindow(page: Page, razorpay: ReturnType<typeof fakeRazorpay>, answers: ("close" | "pay")[]) {
  await page.exposeFunction("standIn", (orderId: string) => {
    if (answers.shift() !== "pay") return null;
    const { id, signature } = razorpay.shop.pay(orderId);
    return { razorpay_payment_id: id, razorpay_order_id: orderId, razorpay_signature: signature };
  });
  await page.route("https://checkout.razorpay.com/v1/checkout.js", (route) => route.fulfill({ contentType: "text/javascript", body: `
    window.Razorpay = class { constructor(options) { this.options = options; } async open() {
      const answer = await window.standIn(this.options.order_id); answer ? this.options.handler(answer) : this.options.modal.ondismiss(); } };` }));
}
async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  await check(page);
}
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P13a-${name}-${test.info().project.name}.png`, fullPage: true });
};

test("a learner buys a course, gets the invoice and a refund", async ({ page, context, browser }) => {
  test.setTimeout(120_000);
  const razorpay = fakeRazorpay();
  const buyer = await person("user");
  await acceptPolicies(buyer.id);
  await signInAs(context, buyer);
  await connect(page, razorpay);
  await connectWindow(page, razorpay, ["close", "pay"]);

  await page.goto("/courses/sample-poster-design");
  await expect(page.getByText("Refund within 30 days if you have watched 30% or less.")).toBeVisible();
  await page.getByRole("button", { name: "Buy course" }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole("link", { name: "Go to checkout" })).toBeVisible();
  await settled(page);
  await shot(page, "cart");
  await page.getByRole("link", { name: "Go to checkout" }).click();

  const pay = page.getByRole("button", { name: "Pay ₹999" });
  await pay.click();
  await expect(page.getByText("Write 2 to 100 characters.")).toBeVisible();
  await expect(page.getByText("Choose your state.")).toBeVisible();
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("State or union territory").selectOption("Karnataka");
  await page.getByText("Buying for a business?").click();
  await page.getByLabel("GSTIN").fill("27AAPFU0939F1ZV");
  await pay.click();
  await expect(page.getByText("This GSTIN belongs to another state.")).toBeVisible();
  await settled(page);
  await shot(page, "checkout");
  await page.getByLabel("GSTIN").fill("");
  await pay.click();
  await expect(page.getByText("You closed the payment window.")).toBeVisible();
  await pay.click();

  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+\/result$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your courses are ready" })).toBeVisible();
  await settled(page);
  await shot(page, "result");
  await expect(page.getByRole("link", { name: /^Open course/ })).toHaveAttribute("href", /^\/learn\/sample-poster-design\//);
  expect(await page.evaluate(() => localStorage.getItem("ola-cart"))).toBe("[]");

  await page.getByRole("link", { name: "Orders" }).click();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: /^Invoice/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tax invoice" })).toBeVisible();
  await expect(page.getByText("IGST 18%")).toBeVisible();
  await expect(page.getByText("₹152.39")).toBeVisible();
  await settled(page);
  await shot(page, "invoice");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
  await expect(page.getByRole("banner")).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("link", { name: "Orders" }).first().click();
  await page.getByRole("button", { name: /^Ask for a refund/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Ask for a refund" }).click();
  await expect(dialog.getByText("Write 10 to 500 characters.").first()).toBeVisible();
  await dialog.getByLabel("Why would you like a refund?").fill("I chose the wrong course");
  await dialog.getByRole("button", { name: "Ask for a refund" }).click();
  await expect(page.getByText("Refund asked for. We are checking it.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ask for a refund/ })).toHaveCount(0);
  await settled(page);
  await shot(page, "orders");
  const number = (await page.getByRole("heading", { level: 2, name: "Paid" }).textContent())!.match(/OLA-O-\d+/)![0];

  const office = await browser.newContext({ baseURL: "http://localhost:3111", viewport: page.viewportSize(), colorScheme: test.info().project.use.colorScheme });
  const boss = await person("admin");
  clean.push(boss.removeRole);
  await signInAs(office, boss);
  const desk = await office.newPage();
  await connect(desk, razorpay);
  await desk.goto("/admin/refunds");
  const row = desk.getByRole("listitem").filter({ has: desk.getByRole("heading", { name: number }) });
  await expect(row).toContainText("I chose the wrong course");
  await settled(desk);
  await shot(desk, "refunds");
  await row.getByRole("button", { name: "Decide" }).click();
  await desk.getByRole("button", { name: "Save decision" }).click();
  await expect(desk.getByText("Choose a decision.")).toBeVisible();
  await settled(desk);
  await desk.getByLabel("Decision").selectOption("Approve and pay back");
  await desk.getByLabel("Reason").fill("Inside the refund rule");
  await desk.getByRole("button", { name: "Save decision" }).click();
  await expect(desk.getByRole("dialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);
  await office.close();

  await page.reload();
  await expect(page.getByRole("heading", { level: 2, name: number })).toContainText("Refunded");
  await page.getByRole("link", { name: /^Invoice/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Credit note" })).toBeVisible();
  await settled(page);
});

test("a visitor keeps the cart and is asked to sign in before paying", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByRole("heading", { name: "Your cart is empty" })).toBeVisible();
  await page.goto("/courses/sample-poster-design");
  await page.getByRole("button", { name: "Buy course" }).click();
  await page.getByRole("link", { name: "Go to checkout" }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fcheckout$/);
  await page.goto("/courses/sample-poster-design");
  await page.getByRole("link", { name: "Go to your cart" }).click();
  await page.getByRole("button", { name: /^Remove/ }).click();
  await expect(page.getByRole("heading", { name: "Your cart is empty" })).toBeVisible();
  // Old or changed data in the browser never breaks the page.
  await page.evaluate(() => localStorage.setItem("ola-cart", '["gone-course", "sample-poster-design"]'));
  await page.reload();
  await page.getByRole("button", { name: "Remove them" }).click();
  await expect(page.getByRole("link", { name: "Go to checkout" })).toBeVisible();
  await page.evaluate(() => localStorage.setItem("ola-cart", "{broken"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your cart is empty" })).toBeVisible();
});

test("a payment that is still on its way says so, and another person's order stays hidden", async ({ page, context }) => {
  const [buyer, other] = await Promise.all([person("user"), person("user")]);
  await Promise.all([acceptPolicies(buyer.id), acceptPolicies(other.id)]);
  const make = async (id: string) => {
    const { data, error } = await admin.rpc("create_order", { p_user: id, p_courses: ["00000000-0000-4000-8000-0000000000d1"], p_seen_total: 99900, p_billing: { name: "Asha Rao", state: "27" }, p_ip: null, p_request_id: null });
    expect(error).toBeNull();
    const order = (data as { orderId: string }).orderId;
    expect((await admin.rpc("attach_provider_order", { p_order: order, p_provider_id: `order_${order}` })).error).toBeNull();
    return order;
  };
  const [mine, theirs] = await Promise.all([make(buyer.id), make(other.id)]);
  await signInAs(context, buyer);
  await page.goto(`/orders/${theirs}/result`);
  await expect(page.getByRole("heading", { level: 1, name: "We could not find this order" })).toBeVisible();
  await page.goto(`/learn/orders/${theirs}`);
  await expect(page.getByRole("heading", { level: 1, name: "There is no invoice for this order" })).toBeVisible();
  await page.goto(`/orders/${mine}/result`);
  await expect(page.getByRole("heading", { level: 1, name: "We are confirming your payment" })).toBeVisible();
  await settled(page);
  // The message from Razorpay arrives while the page is open.
  expect((await admin.rpc("record_payment", { p_event: null, p_provider_order: `order_${mine}`, p_payment: `pay_${mine}`, p_captured: true, p_amount: 99900, p_currency: "INR", p_fee: null, p_error: null })).data).toBe("paid");
  await expect(page.getByRole("heading", { level: 1, name: "Your courses are ready" })).toBeVisible();
});
