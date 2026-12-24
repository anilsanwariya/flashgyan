import { expect, test } from "@playwright/test";

// TASK-025: with the RAS Bandhu hand-over on, the moved pages go to rasbandhu.com and their
// cards and sitemap entries go; with it off (the default) nothing changes.
const handover = (on: boolean) => fetch(`http://127.0.0.1:54321/__handover?on=${on ? 1 : 0}`);

test.afterEach(async () => {
  await handover(false);
});

test("with the hand-over on, SAATHI and answer writing move to RAS Bandhu", async ({
  page,
  request,
}) => {
  await handover(true);
  // RAS Bandhu itself isn't part of the test.
  await page.route("https://rasbandhu.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>RAS Bandhu</title><h1>RAS Bandhu</h1>",
    }),
  );

  // Pages rendered on the server answer with a redirect...
  for (const path of ["/answer-writing?plan=daily", "/checking"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toBe(`https://rasbandhu.com${path}`);
  }
  // ...and pages rendered in the browser redirect there.
  for (const path of ["/saathi", "/account"]) {
    await page.goto(path);
    await expect(page).toHaveURL(`https://rasbandhu.com${path}`);
  }

  await page.goto("/");
  await expect(page.getByRole("button", { name: /Current Affairs/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /RAS Mains Answer Writing/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^SAATHI/ })).toHaveCount(0);

  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("<loc>https://www.flashgyan.com/flashcards</loc>");
  expect(xml).not.toContain("/answer-writing</loc>");
  expect(xml).not.toContain("/saathi</loc>");
});

test("with the hand-over off, the pages stay on FlashGyan", async ({ page }) => {
  await page.goto("/saathi");
  await expect(page).toHaveURL(/127\.0\.0\.1:8080\/saathi/);
  await page.goto("/");
  await expect(page.getByRole("button", { name: /RAS Mains Answer Writing/ })).toBeVisible();
});
