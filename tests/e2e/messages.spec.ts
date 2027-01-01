import { expect, test } from "@playwright/test";
import { signedInUser } from "../integration/local";
import { check, signInAs } from "./review-helpers";

test("a person turns course emails off, and it stays off", async ({ page, context }) => {
  await signInAs(context, await signedInUser());
  await page.goto("/learn/settings");
  const section = page.getByRole("region", { name: "Messages" });
  const email = section.getByRole("checkbox", { name: "By email" });
  const app = section.getByRole("checkbox", { name: "In the app" });
  await expect(email).toBeChecked();
  await expect(app).toBeChecked();
  await expect(section.getByText("Security, access and legal messages are always sent", { exact: false })).toBeVisible();
  await expect(section.getByRole("checkbox")).toHaveCount(2); // no switch for security
  await check(page);
  await email.click();
  await expect(page.getByText("Saved")).toBeVisible();
  await expect(email).not.toBeChecked();
  await page.reload();
  await expect(app).toBeChecked();
  await expect(email).not.toBeChecked();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P17a-settings-${test.info().project.name}.png`, fullPage: true });
  await page.route("**/rest/v1/notification_preferences*", (route) => route.abort());
  await app.click();
  await expect(page.getByText("The problem is on our side", { exact: false })).toBeVisible({ timeout: 2_000 });
  await expect(app).toBeChecked(); // a choice that was not saved does not look saved
});
