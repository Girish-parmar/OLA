import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = ["/", "/courses", "/courses?q=nothing-matches", "/courses/sample-poster-design", "/about", "/contact", "/maintenance", "/no-such-page", "/design-system"];

for (const path of PAGES) {
  test(`${path} fits the screen and passes the accessibility scan`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(content).toBeLessThanOrEqual(screen!);
    const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
    expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test("missing, malformed and draft courses answer 404", async ({ request }) => {
  for (const path of ["/no-such-page", "/courses/no-such-course", "/courses/BAD%20slug", "/courses/sample-colour-basics"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test("search and filters work and stay in the address", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Search courses").fill("poster");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/courses\?q=poster/);
  await expect(page.getByRole("heading", { name: "1 course" })).toBeVisible();
  await page.getByLabel("Price").selectOption("free");
  await page.getByRole("button", { name: "Show courses" }).click();
  await expect(page).toHaveURL(/price=free/);
  await expect(page.getByRole("heading", { name: "No courses match" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Price")).toHaveValue("free");
  await page.getByRole("link", { name: "Clear filters" }).last().click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(page.getByLabel("Price")).toHaveValue("");
  await page.getByRole("link", { name: "Sample: Poster design" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sample: Poster design");
  await expect(page.getByRole("button", { name: "Buy course" })).toBeInViewport();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("filters still work and the course is readable", async ({ page }) => {
    await page.goto("/courses");
    await page.getByLabel("Price").selectOption("paid");
    await page.getByRole("button", { name: "Show courses" }).click();
    await expect(page).toHaveURL(/price=paid/);
    await expect(page.getByRole("link", { name: "Sample: Poster design" })).toBeVisible();
    await page.goto("/courses/sample-poster-design");
    await expect(page.getByText("Welcome")).toBeVisible();
  });
});

test("the course page tells search engines what it is", async ({ page }) => {
  await page.goto("/courses/sample-poster-design");
  await expect(page).toHaveTitle("Sample: Poster design | Online Learning Academy");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/courses\/sample-poster-design$/);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Sample: Poster design");
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(data).toMatchObject({ "@type": "Course", offers: { price: "999.00", priceCurrency: "INR" } });
});

test("the keyboard reaches content, dialog and tabs", async ({ page }) => {
  await page.goto("/design-system");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#content")).toBeFocused();

  const open = page.getByRole("button", { name: "Open dialog" });
  await open.press("Enter");
  await expect(page.getByRole("dialog", { name: "Dialog title" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();

  await page.getByRole("tab", { name: "First" }).press("ArrowRight");
  await expect(page.getByText("Second panel")).toBeVisible();

  await page.getByRole("button", { name: "Show toast" }).press("Enter");
  await expect(page.getByText("Saved")).toBeVisible();
});

test("the table sorts and announces it", async ({ page }) => {
  await page.goto("/design-system");
  const header = page.getByRole("columnheader", { name: "Price" });
  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await page.getByRole("button", { name: "Price" }).click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  await expect(page.getByRole("cell").first()).toHaveText("Sample A");
});

test("the uploader checks files, reports failure and tries again", async ({ page }) => {
  await page.goto("/design-system");
  const input = page.getByLabel(/Lesson document/);
  await input.setInputFiles({ name: "a.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("x") });
  await expect(page.getByText("This file type is not allowed. Use PDF.")).toBeVisible();
  await input.setInputFiles({ name: "big.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(1024 * 1024 + 1) });
  await expect(page.getByText("This file is too large. The limit is 1 MB.")).toBeVisible();
  await input.setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") });
  await expect(page.getByText("notes.pdf did not upload.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("notes.pdf uploaded")).toBeVisible();
});

test("the home page lists a course once, even when it is both featured and new", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sample: Poster design" })).toHaveCount(1);
});
