import { expect, test } from "@playwright/test";
import { rateAllCards } from "./helpers";

test("homepage shows the pitch and a tagged Play Store link", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/FlashGyan/i);
  await expect(page.locator("h1")).toBeVisible();

  const play = page.getByRole("link", { name: "Get it on Google Play" });
  await expect(play).toHaveAttribute("href", /id=com\.flashgyan/);
  await expect(play).toHaveAttribute("href", /utm_medium%3Dhome_badge/);
  // The current affairs reader's card (shown unless hidden in Home settings).
  await expect(page.getByRole("button", { name: /Current Affairs/ })).toBeVisible();
  // RAS Mains answer writing's card (shown here; it starts hidden on the live site).
  await expect(page.getByRole("button", { name: /RAS Mains Answer Writing/ })).toBeVisible();
});

test("answer writing lists only plans on sale, with GST-inclusive prices", async ({ page }) => {
  await page.goto("/answer-writing");
  await expect(page.getByRole("heading", { name: "RAS Mains Answer Writing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Daily Answer Writing" })).toBeVisible();
  await expect(page.getByText("₹499").first()).toBeVisible();
  const plans = page.locator("section", {
    has: page.getByRole("heading", { name: "Plans", exact: true }),
  });
  await expect(plans.getByText("Prices include GST.")).toBeVisible();
  await expect(page.getByText("Hidden Draft Plan")).toHaveCount(0);
  // A test series is sold in its own section, never as a plan.
  await expect(plans.getByText("RAS Mains Test Series 2027")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Test series", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "RAS Mains Test Series 2027" })).toBeVisible();
  await expect(page.getByText("₹1,999").first()).toBeVisible();
  await expect(page.getByText("Test 1 · Paper I")).toBeVisible();
  // No Razorpay keys in the tests: buying waits until payments are set up.
  const waiting = page.getByRole("button", { name: "Payments open soon" });
  await expect(waiting).toHaveCount(2);
  for (const b of await waiting.all()) await expect(b).toBeDisabled();
  // Coupons are offered only once payments are open and the student is signed in.
  await expect(page.getByText("Have a coupon?")).toHaveCount(0);
});

test("homepage shows the right install prompt for the device", async ({ page }, testInfo) => {
  await page.goto("/");
  const installBar = page.getByRole("region", { name: "Get the FlashGyan app" });
  const qr = page.getByAltText("QR code for FlashGyan on Google Play");
  if (testInfo.project.name === "android-phone") {
    await expect(installBar).toBeVisible();
    await expect(qr).toHaveCount(0);
  } else {
    await expect(qr).toBeVisible();
    await expect(installBar).toHaveCount(0);
  }
});

test("5-card demo can be finished and offers the app once", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Reveal Answer" }).scrollIntoViewIfNeeded();
  await rateAllCards(page, 5);

  const popup = page.getByRole("alertdialog");
  await expect(popup).toBeVisible();
  await expect(popup.getByRole("button", { name: "Download Official App" })).toBeVisible();
  await popup.getByRole("button", { name: "Study 5 More Cards" }).click();
  await expect(popup).toBeHidden();

  // A second round the same day finishes without the popup.
  await rateAllCards(page, 5);
  await expect(page.getByText("Demo complete")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();
});
