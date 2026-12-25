import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("guest shopping", async ({ page }) => {
  await page.goto("/");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator("article").first().getByRole("button").last().click();
  await page.getByText("Add to bag").click();
  await page.getByText("Guest checkout").click();
  for (const [name, value] of Object.entries({
    Name: "Guest",
    Street: "Demo street",
    Phone: "9876543210",
    PIN: "123456",
    City: "Demo city",
    State: "Demo state",
  })) {
    await page.locator('input[name="' + name + '"]').fill(value);
  }
  await page.getByText("Place demo order").click();
  await expect(page.getByText(/Demo order #/).first()).toBeVisible();
  await page.reload();
  await page.getByLabel("Account").click();
  await page.getByText("My orders").click();
  await expect(page.getByText(/Demo order #/).first()).toBeVisible();
});
test("desktop discovery and wishlist", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Search products").fill("lamp");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByLabel("Save Ceramic Table Lamp").click();
  await page.reload();
  await page.getByLabel("Wishlist").click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.locator("article .card").click();
  await page.getByText("Add to bag").click();
  await page.getByText("Save for later").click();
  await expect(page.getByText("Your bag is empty.")).toBeVisible();
});
