import { expect, test } from "@playwright/test";

test("SAATHI asks signed-out visitors to sign in before using AI", async ({ page }) => {
  await page.goto("/saathi");

  const signIn = page.getByRole("link", { name: "Sign in to use SAATHI", exact: true });
  await expect(signIn).toBeVisible();
  await expect(signIn).toHaveAttribute("href", "/account?next=%2Fsaathi");
  await expect(page.getByPlaceholder("Sign in to ask SAATHI…")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeDisabled();

  await page.getByRole("button", { name: "Check my answer", exact: true }).click();
  await expect(page.getByLabel("Question (10 marks)")).toBeDisabled();
  await expect(signIn).toBeVisible();
});

test("SAATHI answer and checking routes reject callers without a session", async ({ request }) => {
  for (const path of ["/api/saathi/ask", "/api/saathi/check"]) {
    const response = await request.post(path, { data: {} });
    expect(response.status()).toBe(401);
  }
});
