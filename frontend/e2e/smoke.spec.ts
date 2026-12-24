import { expect, test } from "@playwright/test";

test("home page is public and links to login", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(page.locator('a[href="/login"]').first()).toBeVisible();
});

test("login page shows the sign-in form without credentials", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("Connexion", { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Mot de passe")).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrer" })).toBeVisible();
});
