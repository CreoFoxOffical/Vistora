import { readFileSync, unlinkSync } from "node:fs";
import type { Page } from "@playwright/test";

async function verify(page: Page) {
  await page.getByText("Verify email", { exact: true }).click();
  await expect(page.getByLabel("Verification code")).toBeVisible();
  const file = ".data/mail-" + process.env.VISTORA_RUN + ".json";
  const code = JSON.parse(readFileSync(file, "utf8")).text.match(/[0-9]{6}/)[0];
  unlinkSync(file);
  await page.getByLabel("Verification code").fill("000000");
  await page.getByText("Confirm code").click();
  await expect(page.getByText(/Invalid or expired code/)).toBeVisible();
  await page.getByLabel("Verification code").fill(code);
  await page.getByText("Confirm code").click();
  await expect(page.getByText("Email verified")).toBeVisible();
}
import { execFileSync } from "node:child_process";
import { test, expect } from "@playwright/test";
test.use({ channel: "msedge" });
test("verified Plus benefits survive refresh and end on cancellation",async ({page})=>{
  await page.goto("/");
  const account=page.getByRole("button",{name:"Account",exact:true});
  await account.click();
  await page.getByText("Create account").click();
  await page.getByLabel("Email",{exact:true}).fill(crypto.randomUUID()+"@example.com");
  await page.getByLabel("Password",{exact:true}).fill("sample-password");
  await page.getByText("Register",{exact:true}).click();
  await page.getByText("Join Plus",{exact:true}).click();
  await expect(page.getByText(/verify your email to manage/)).toBeVisible();
  await verify(page);
  await page.getByText("Join Plus",{exact:true}).click();
  await expect(page.getByText("Leave Plus")).toBeVisible();
  await page.reload();
  await account.click();
  await page.getByText("Leave Plus").click();
  await expect(page.getByText("Join Plus",{exact:true})).toBeVisible();
});
test("guest shopping", async ({ page, browser }) => {
  await page.goto("/");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator("article .card").first().click();
  const estimate = page.getByLabel("Delivery PIN code", { exact: true });
  await estimate.fill("000000");
  await expect(
    page.getByText("Enter a valid six-digit PIN code."),
  ).toBeVisible();
  await estimate.fill("912345");
  await expect(page.getByText(/Standard.*6-9 days/)).toBeVisible();
  await estimate.fill("123456");
  await expect(page.getByText(/Express.*1-2 days.*129/)).toBeVisible();
  await page.getByText("Add to bag").click();
  await page.getByText("Guest checkout").click();
  await expect(page.locator('input[name="PIN"]')).toHaveValue("123456");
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
  const pin = page.locator('input[name="PIN"]');
  await pin.fill("000000");
  await expect(page.getByText("Place demo order")).toBeDisabled();
  await pin.fill("912345");
  await expect(page.getByText("6-9 days")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(1);
  await pin.fill("123456");
  await page.getByRole("radio", { name: /Express/ }).check();
  const total = await page.getByRole("heading", { name: /Total/ }).innerText();
  await page.getByText("Place demo order").click();
  await expect(page.getByText(/Express delivery.*129/)).toBeVisible();
  await expect(
    page.getByText(total.replace("Total ", ""), { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Demo order #/).first()).toBeVisible();
  const popup = page.waitForEvent("popup");
  await page.getByText("View receipt").first().click();
  const receipt = await popup;
  await expect(receipt.getByText("Express delivery")).toBeVisible();
  await expect(
    receipt.getByText(total.replace("Total ", ""), { exact: true }),
  ).toBeVisible();
  await receipt.emulateMedia({ media: "print" });
  await expect(receipt.getByText("Print or save PDF")).toBeHidden();
  const stranger = await browser.newPage();
  const response = await stranger.goto(receipt.url());
  expect(response?.status()).toBe(404);
  await stranger.close();
  await receipt.close();
  await page.reload();
  await page.getByLabel("Account").click();
  const email = crypto.randomUUID() + "@example.com";
  await page.getByText("Create account").click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("sample-password");
  await page.getByText("Register", { exact: true }).click();

  await expect(page.getByText(email)).toBeVisible();
  const other = await browser.newPage();
  await other.goto("/");
  await other.getByLabel("Account", { exact: true }).click();
  await other.getByText("My orders").click();
  await expect(other.getByText("No orders yet.")).toBeVisible();
  await other.getByLabel("Close", { exact: true }).click();
  await other.getByLabel("Account", { exact: true }).click();
  await other.getByLabel("Email", { exact: true }).fill(email);
  await other.getByLabel("Password", { exact: true }).fill("sample-password");
  await other.getByText("Sign in", { exact: true }).click();
  await expect(other.getByText(email)).toBeVisible();
  await other.getByText("My orders").click();
  await expect(other.getByText(/Demo order #/)).toHaveCount(1);
  const signedPopup = other.waitForEvent("popup");
  await other.getByText("View receipt").click();
  const signedReceipt = await signedPopup;
  await expect(signedReceipt.getByText("Order receipt")).toBeVisible();
  await expect(signedReceipt.locator("dl")).toContainText(
    total.replace("Total ", ""),
  );
  await signedReceipt.close();
  await other.getByText("Cancel order", { exact: true }).click();
  await other.getByText("Keep order").click();
  await other.getByText("Cancel order", { exact: true }).click();
  await other.getByText("Confirm cancellation").click();
  await expect(other.getByText(/Cancelled on/)).toBeVisible();
  await page.reload();
  await page.getByLabel("Account").click();
  await page.getByText("My orders").click();
  await expect(page.getByText(/Cancelled on/)).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByLabel("Account", { exact: true }).click();
  await page.getByText("Active sessions", { exact: true }).click();
  await page.getByText("Sign out other sessions").click();
  await expect(page.getByText("Other sessions signed out.")).toBeVisible();
  await other.reload();
  await other.getByLabel("Account", { exact: true }).click();
  await expect(other.getByText("Create account")).toBeVisible();
  await page.reload();
  await page.getByLabel("Account", { exact: true }).click();
  await expect(page.getByText(email)).toBeVisible();
  await other.close();
});
test("guided discovery, price queries and photo zoom", async ({ page }) => {
  await page.goto("/");
  const search = page.getByLabel("Search products", { exact: true });
  await search.fill("show me headphnes under ₹5,000");
  await expect(page.locator("article .card")).toHaveCount(1);
  await expect(page.locator("article .card")).toContainText("Headphones");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(search).toHaveValue(/Headphones/);
  await page.locator("article .card").click();
  await page.getByRole("button", { name: "Zoom product image" }).click();
  await expect(page.getByRole("button", { name: "Reset image zoom" })).toBeVisible();
  await page.getByLabel("Close", {exact:true}).click();
  await page.getByLabel("Clear search").click();
  await search.click();
  await expect(page.getByRole("option",{name:/Headphones/})).toBeVisible();
  await page.getByText("Clear recent searches").click();
  await search.fill("under 5000");
  await page.getByLabel("Sort products").selectOption("Highest price");
  await expect(page.locator("article .card").first()).toContainText("Headphones");
  await page.getByLabel("Filter by type").selectOption({label:"Lighting"});
  await expect(page.locator("article .card")).toHaveCount(1);
  await expect(page.locator("article .card")).toContainText("Ceramic Table Lamp");
  await page.getByLabel("Choose search photo").setInputFiles("public/0.webp");
  await expect(page.getByRole("heading", { name: "Similar photos" })).toBeVisible();
  await expect(page.locator("article .card").first().locator("img")).toHaveAttribute("src","/0.webp");
  await search.fill("shoes");
  await expect(page.locator("article .card")).toContainText(/Sneakers/);
});

test("desktop discovery and wishlist", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Search products").fill("bedside ceramic");
  await expect(page.locator("article .card")).toContainText(
    "Ceramic Table Lamp",
  );
  await page.getByLabel("Search products").fill("lamp");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByLabel("Save Ceramic Table Lamp").click();
  await page.reload();
  await page.getByLabel("Wishlist").click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByText("Move to bag").click();
  await expect(page.getByRole("dialog")).toContainText("Ceramic Table Lamp");
  await expect(page.locator("article")).toHaveCount(0);
  await page.getByText("Save for later").click();
  await expect(page.getByText("Your bag is empty.")).toBeVisible();
});
test("account bag survives sign out", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Save Ceramic Table Lamp").click();
  await page.locator("article .card").first().click();
  await page.getByText("Add to bag").click();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  const email = crypto.randomUUID() + "@example.com";
  await page.getByText("Create account").click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("sample-password");
  await page.getByText("Register", { exact: true }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Edit profile").click();
  await page.getByLabel("Full name").fill("Demo Customer");
  await page.getByLabel("Mobile number").fill("9123456789");
  await page.getByText("Save profile").click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByLabel("Search products").fill("Electronics");
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Maximum price").fill("3499");
  await page.getByLabel("Minimum rating").selectOption("4");
  await page.getByLabel("In stock only").check();
  await page.getByLabel("Sort products").selectOption("Lowest price");
  await page.getByText("Save search", { exact: true }).click();
  await expect(page.getByText("Search saved.")).toBeVisible();
  await page.getByText("Save search", { exact: true }).click();
  await expect(page.getByText("Search already saved.")).toBeVisible();
  await page.reload();
  await page.locator("article .card").nth(1).click();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Sign out").click();
  await expect(page.getByText("Sign in", { exact: true })).toBeVisible();
  await expect(page.getByText("Saved searches", { exact: true })).toHaveCount(
    0,
  );
  await page.getByText("Recently viewed", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("Smart Watch");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("sample-password");
  await page.getByText("Sign in", { exact: true }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Saved searches", { exact: true }).click();
  await page
    .getByRole("dialog")
    .getByText("Electronics", { exact: true })
    .click();
  await expect(page.getByLabel("Search products")).toHaveValue("Electronics");
  await expect(page.getByLabel("Sort products")).toHaveValue("Lowest price");
  await expect(page.getByLabel("Maximum price")).toHaveValue("3499");
  await expect(page.getByLabel("Minimum rating")).toHaveValue("4");
  await expect(page.getByLabel("In stock only")).toBeChecked();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Saved searches", { exact: true }).click();
  await page.getByLabel("Delete search Electronics").click();
  await expect(page.getByText("No saved searches yet.")).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Recently viewed", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("Everyday Sneakers");
  await page.getByLabel("Wishlist", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByText("Move to bag").click();
  await expect(page.getByRole("dialog")).toContainText("Smart Watch");
  await page.reload();
  await page.getByLabel("Wishlist", { exact: true }).click();
  await expect(page.getByText("Your wishlist is empty.")).toBeVisible();
  await page.getByLabel("Shopping bag", { exact: true }).click();
  await expect(page.getByText("Checkout", { exact: true })).toBeVisible();

  await page.getByText("Checkout", { exact: true }).click();
  await expect(page.locator('input[name="Name"]')).toHaveValue("Demo Customer");
  await expect(page.locator('input[name="Phone"]')).toHaveValue("9123456789");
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

  await page.getByText("Save this address to my account").check();
  await page.getByText("Place demo order").click();
  await expect(page.getByText(/Demo order #/).first()).toBeVisible();
  await page.reload();
  await page.locator("article .card").first().click();
  await page.getByText("Add to bag").click();
  await page.getByText("Checkout", { exact: true }).click();
  await page.locator('input[name="PIN"]').fill("912345");
  await page.getByLabel("Saved addresses").selectOption({ index: 1 });
  await expect(page.locator('input[name="PIN"]')).toHaveValue("123456");
  await expect(page.getByRole("radio", { name: /Express/ })).toBeVisible();
  await expect(page.locator('input[name="Street"]')).toHaveValue("Demo street");
  await expect(page.locator('input[name="Name"]')).toHaveValue("Guest");
  await expect(page.locator('input[name="Phone"]')).toHaveValue("9876543210");
  await page.getByText("Set as default").click();
  await expect(
    page.getByText("Default address", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByLabel("Shopping bag", { exact: true }).click();
  await page.getByText("Checkout", { exact: true }).click();
  await expect(page.locator('input[name="Street"]')).toHaveValue("Demo street");
  await expect(page.locator('input[name="PIN"]')).toHaveValue("123456");
  await page.getByLabel("Saved addresses").selectOption({ index: 0 });
  await expect(page.locator('input[name="Name"]')).toHaveValue("Demo Customer");
  await page.getByLabel("Saved addresses").selectOption({ index: 1 });
  await page.getByText("Remove saved address").click();
  await expect(page.getByLabel("Saved addresses")).toHaveCount(0);
});
test("seller offer reaches buyers", async ({ page, browser }) => {
  test.setTimeout(120000);
  await page.goto("/");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Create account").click();
  await page.getByLabel("Email", { exact: true }).fill("seller@example.com");
  await page.getByLabel("Password", { exact: true }).fill("sample-password");
  await page.getByText("Register", { exact: true }).click();
  await expect(page.getByText("Verify email", { exact: true })).toBeVisible();
  await expect(page.getByText("Seller center")).toHaveCount(0);
  await verify(page);
  await page.getByText("Seller center").click();
  const item = page.locator("form").filter({ hasText: "Smart Watch" });
  await item.locator('[name="price"]').fill("2121");
  await item.locator('[name="stock"]').fill("0");
  await item.getByText("Save offer").click();
  await expect(page.getByText("Smart Watch updated.")).toBeVisible();
  const buyer = await browser.newPage();
  await buyer.goto("/");
  await expect(buyer.locator("article").first()).toContainText("Sold out");
  await buyer.getByLabel("Save Smart Watch").click();
  await buyer.locator("article .card").first().click();
  await expect(buyer.getByText("Add to bag")).toBeDisabled();
  await buyer.getByLabel("Close", { exact: true }).click();
  await buyer.getByLabel("Wishlist", { exact: true }).click();
  await expect(
    buyer.getByRole("button", { name: "Out of stock", exact: true }),
  ).toBeDisabled();
  await item.locator('[name="stock"]').fill("3");
  await item.getByText("Save offer").click();
  await expect(item.getByText("Save offer")).toBeEnabled();
  await buyer.reload();
  await buyer.getByLabel("Wishlist", { exact: true }).click();
  await expect(buyer.getByText("Back in stock")).toBeVisible();
  await buyer.getByLabel("Dismiss stock alert for Smart Watch").click();
  await expect(buyer.getByText("Back in stock")).toHaveCount(0);
  await buyer.reload();
  await item.locator('[name="price"]').fill("1999");
  await item.getByText("Save offer").click();
  await expect(page.getByText("Smart Watch updated.")).toBeVisible();
  await buyer.reload();
  await buyer.getByLabel("Wishlist", { exact: true }).click();
  await expect(buyer.getByText(/Price dropped by.*122/)).toBeVisible();
  await expect(buyer.getByText("Back in stock")).toHaveCount(0);
  await buyer.getByLabel("Dismiss price drop for Smart Watch").click();
  await buyer.reload();
  await buyer.getByLabel("Wishlist", { exact: true }).click();
  await expect(buyer.locator("article")).toHaveCount(1);
  await expect(buyer.getByText(/Price dropped by/)).toHaveCount(0);
  await item.locator('[name="price"]').fill("2121");
  await item.getByText("Save offer").click();
  await expect(item.getByText("Save offer")).toBeEnabled();
  await buyer.reload();
  await expect(buyer.locator("article").first()).toContainText("2,121");
  await buyer.locator("article .card").first().click();
  await expect(buyer.getByText("3 available")).toBeVisible();
  await buyer.getByText("Add to bag").click();
  await buyer.getByText("Guest checkout").click();
  for (const [name, value] of Object.entries({
    Name: "Guest",
    Street: "Demo street",
    Phone: "9876543210",
    PIN: "123456",
    City: "Demo city",
    State: "Demo state",
  })) {
    await buyer.locator('input[name="' + name + '"]').fill(value);
  }

  await buyer.getByText("Place demo order").click();
  await expect(buyer.getByText(/Demo order #/).first()).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Seller center").click();
  await expect(item.locator('[name="stock"]')).toHaveValue("2");
  await page.getByRole("button", { name: "Stock", exact: true }).click();
  await expect(page.getByText(/Low stock.*2 available/)).toBeVisible();
  await page.getByLabel("Alert at or below").fill("2");
  await page.getByText("Update inventory").click();
  await expect(page.getByText(/inventory updated/)).toBeVisible();
  await page.getByText("Sales orders").click();
  await page.getByText("Mark packed").click();
  const pickupUrl = "/api/shipping/pickups";
  const pickupHeaders = { Authorization: "Bearer local-pickup-connector-only-0000000001" };
  const pendingPickups = async () => {
    const response = await page.request.get(pickupUrl, { headers: pickupHeaders });
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    return (await response.json()).jobs;
  };
  const confirm = async (job: { revision: number; reference: string }, waybill = "") => {
    const response = await page.request.post(pickupUrl, {
      headers: pickupHeaders,
      data: {
        revision: job.revision,
        reference: job.reference,
        carrier: waybill ? "Local courier" : "",
        waybill,
      },
    });
    return response.status();
  };
  expect((await page.request.get(pickupUrl)).status()).toBe(401);
  await page.getByText("Schedule courier pickup").click();
  await page.getByLabel("Package weight in grams").fill("400");
  await page.getByText("Request pickup").click();
  await expect(page.getByText(/Courier status: Awaiting confirmation/)).toBeVisible();
  const cancelledRef = await page.getByLabel("Tracking reference").inputValue();
  await expect(page.getByText("Mark shipped")).toBeDisabled();
  const [firstBooking] = await pendingPickups();
  expect(firstBooking).toMatchObject({
    reference: cancelledRef, action: "book", weightGrams: 400,
    destination: { pin: "123456" },
  });
  await buyer.getByText("Cancel order", { exact: true }).click();
  await buyer.getByText("Confirm cancellation").click();
  await expect(buyer.getByText(/Cancelled on/)).toBeVisible();
  const [cancellation] = await pendingPickups();
  expect(cancellation).toEqual({
    reference: cancelledRef, action: "cancel", revision: expect.any(Number),
  });
  expect(await confirm(firstBooking, "OLD-1")).toBe(409);
  expect(await confirm(cancellation)).toBe(200);
  expect(await pendingPickups()).toEqual([]);
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Seller center").click();
  await expect(item.locator('[name="stock"]')).toHaveValue("3");
  await page.getByText("Sales orders").click();
  await expect(
    page.locator("section p").filter({ hasText: /Cancelled/ }),
  ).toBeVisible();
  await page.getByText("Shipment history", { exact: true }).click();
  await expect(page.getByText(/Pickup cancelled for/)).toContainText(cancelledRef);
  await expect(page.getByText("Manage pickup")).toHaveCount(0);
  await buyer.reload();
  await expect(buyer.locator("article").first()).toContainText("2,121");
  await buyer.locator("article .card").first().click();
  await expect(buyer.getByText("3 available")).toBeVisible();
  await buyer.getByText("Add to bag").click();
  await buyer.getByText("Guest checkout").click();
  for (const [name, value] of Object.entries({
    Name: "Guest",
    Street: "Demo street",
    Phone: "9876543210",
    PIN: "123456",
    City: "Demo city",
    State: "Demo state",
  })) {
    await buyer.locator('input[name="' + name + '"]').fill(value);
  }

  await buyer.getByLabel("Send as a gift").check();
  await buyer.getByLabel("Gift message").fill("Happy birthday, Mira!");
  await buyer.getByLabel("Request gift wrapping").check();
  await buyer.getByText("Place demo order").click();
  await expect(buyer.getByText(/Demo order #/).first()).toBeVisible();

  await page.getByText("Refresh orders").click();
  await page.getByRole("button", { name: /^Updates/ }).click();
  await expect(page.getByRole("button", { name: "Updates (3)" })).toBeVisible();
  await expect(page.getByText(/Order cancelled #/)).toBeVisible();
  await page.getByText("View sale", { exact: true }).first().click();
  await expect(page.getByText("1 of 2 orders")).toBeVisible();
  await page.getByText("Clear sales filters").click();
  const pickPopup = page.waitForEvent("popup");
  await page.getByText("Print pick list").click();
  const picks = await pickPopup;
  await expect(
    picks
      .getByRole("row")
      .filter({ hasText: "Smart Watch" })
      .getByRole("cell")
      .last(),
  ).toHaveText("1");
  await expect(picks.locator("main")).not.toContainText("Demo street");
  const slipPopup = page.waitForEvent("popup");
  await page.getByText("View packing slip").click();
  const slip = await slipPopup;
  await expect(slip.getByText(/Smart Watch/)).toBeVisible();
  await expect(slip.locator("address")).toContainText("Demo street");
  await expect(slip.locator("address")).toContainText("123456");
  await expect(slip.getByText("Happy birthday, Mira!")).toBeVisible();
  await expect(slip.getByText(/Wrapping requested/)).toBeVisible();
  const labelPopup = page.waitForEvent("popup");
  await page.getByText("View shipping label").click();
  const labelPage = await labelPopup;
  await expect(labelPage.locator("address")).toContainText("Demo street");
  await expect(labelPage.locator("address")).toContainText("123456");
  await expect(labelPage.locator("main")).not.toContainText("Happy birthday, Mira!");
  await expect(labelPage.locator("main")).not.toContainText("Smart Watch");
  await labelPage.emulateMedia({ media: "print" });
  await expect(labelPage.getByText("Print or save PDF")).toBeHidden();
  const slipUrl = slip.url();
  await slip.close();
  const visitor = await browser.newPage();
  expect((await visitor.goto(slipUrl))?.status()).toBe(404);
  expect((await visitor.goto(labelPage.url()))?.status()).toBe(404);
  await visitor.close();
  await page.getByText("Mark packed").click();
  await expect(page.getByLabel("Tracking reference")).toBeVisible();
  await picks.reload();
  await expect(
    picks.getByText("No orders waiting to be packed."),
  ).toBeVisible();
  await picks.close();
  await expect(page.getByLabel("Tracking reference")).toBeVisible();
  await buyer.getByText("Refresh tracking").click();
  await buyer.getByText("Track delivery").click();
  await expect(buyer.locator('li[aria-current="step"]')).toContainText(
    "Packed",
  );
  await expect(buyer.locator("details time")).toHaveCount(2);
  await page.getByText("Schedule courier pickup").click();
  await page.getByLabel("Package weight in grams").fill("400");
  await page.getByText("Request pickup").click();
  await expect(page.getByText(/Courier status: Awaiting confirmation/)).toBeVisible();
  const original = await page.getByLabel("Tracking reference").inputValue();
  const [initialRequest] = await pendingPickups();
  expect(initialRequest.reference).toBe(original);
  await page.getByText("Manage pickup").click();
  const windowSelect = page.locator('select[name="slot"]');
  await windowSelect.selectOption({ index: 3 });
  const revised = await windowSelect.inputValue();
  await page.getByText("Reschedule pickup", { exact: true }).click();
  await expect(page.getByText("Pickup " + revised, { exact: false })).toBeVisible();
  await expect(page.getByLabel("Tracking reference")).toHaveValue(original);
  const [changedRequest] = await pendingPickups();
  expect(changedRequest.slot).toBe(revised);
  expect(changedRequest.revision).toBeGreaterThan(initialRequest.revision);
  expect(await confirm(initialRequest, "LATE-1")).toBe(409);
  expect(await confirm(changedRequest, "AWB-1234")).toBe(200);
  await page.getByText("Cancel pickup", { exact: true }).click();
  await expect(page.getByLabel("Tracking reference")).toHaveValue("");
  const [retired] = await pendingPickups();
  expect(retired.action).toBe("cancel");
  expect(await confirm(retired)).toBe(200);
  const history = page.locator("section").filter({ hasText: original }).locator("details").filter({
    has: page.getByText("Shipment history", { exact: true }),
  });
  await history.locator("summary").click();
  await expect(history.locator("li")).toHaveCount(4);
  await buyer.getByText("Refresh tracking").click();
  await expect(buyer.getByText(/Pickup cancelled.*waiting for/)).toBeVisible();
  const timeline = buyer.getByRole("region", { name: "Shipment history" });
  await expect(timeline).toContainText(original);
  await expect(timeline).toContainText(revised);
  await expect(history.locator("li").nth(1)).toContainText(revised);
  await expect(history.locator("li").last()).toContainText(
    new RegExp("Pickup cancelled.*" + original),
  );
  await page.getByText("Schedule courier pickup").click();
  await page.getByLabel("Package weight in grams").fill("400");
  await page.getByText("Request pickup").click();
  await expect(page.getByText(/Courier status: Awaiting confirmation/)).toBeVisible();
  const tracking = await page.getByLabel("Tracking reference").inputValue();
  const [job] = await pendingPickups();
  expect(job.reference).toBe(tracking);
  expect(await confirm(job, "AWB-4242")).toBe(200);
  expect(await confirm(job, "AWB-4242")).toBe(200);
  expect(await confirm(job, "DUPLICATE")).toBe(409);
  expect(await pendingPickups()).toEqual([]);
  await page.getByText("Refresh orders").click();
  await expect(page.getByText(/Local courier.*Waybill AWB-4242/)).toBeVisible();
  expect(tracking).not.toBe(original);
  await expect(history.locator("li")).toHaveCount(6);
  await expect(history.locator("li").nth(4)).toContainText(tracking);
  await history.locator("summary").click();
  await buyer.getByText("Refresh tracking").click();
  await expect(buyer.getByText("Current reference: " + tracking)).toBeVisible();
  await expect(buyer.getByText("Waybill AWB-4242")).toBeVisible();
  await expect(buyer.getByText(/Pickup cancelled.*waiting for/)).toHaveCount(0);
  expect(tracking).toMatch(/^VS-/);

  await page.getByText("Mark shipped").click();
  await expect(page.getByText("Mark delivered")).toBeVisible();
  const salesSearch = page.getByLabel("Search sales orders");
  const stageFilter = page.getByLabel("Fulfillment stage");
  await salesSearch.fill(tracking.toLowerCase());
  await stageFilter.selectOption("Shipped");
  await expect(page.getByText("1 of 2 orders")).toBeVisible();
  const ref = await page.getByRole("heading", { name: /Order #/ }).innerText();
  await salesSearch.fill(ref.slice(ref.indexOf("#")));
  await expect(page.getByText("Tracking " + tracking)).toBeVisible();
  await stageFilter.selectOption("Cancelled");
  await expect(page.getByText("No matching sales orders.")).toBeVisible();
  await salesSearch.fill("smart watch");
  await expect(page.getByText("1 of 2 orders")).toBeVisible();
  await page.getByText("Clear sales filters").click();
  await expect(page.getByText("2 of 2 orders")).toBeVisible();

  await buyer.getByText("Cancel order", { exact: true }).click();
  await buyer.getByText("Confirm cancellation").click();
  await expect(
    buyer.locator("p").filter({ hasText: new RegExp("Shipped.*" + tracking) }),
  ).toBeVisible();
  await expect(buyer.getByText("Cancel order", { exact: true })).toHaveCount(0);
  const shipped = await page.context().newPage();
  await labelPage.reload();
  await expect(labelPage.getByText("Tracking " + tracking)).toBeVisible();
  await shipped.goto(slipUrl);
  await expect(shipped.getByText(tracking)).toBeVisible();
  const trackingEvent = {
    eventId: crypto.randomUUID(),
    reference: tracking,
    status: "Out for delivery",
  };
  const carrierHeaders = {
    Authorization: "Bearer demo-local-carrier-events-test-only-001",
  };
  const endpoint = "/api/shipping/events";
  const cancelledScan = await page.request.post(endpoint, {
    headers: carrierHeaders,
    data: { ...trackingEvent, eventId: crypto.randomUUID(), reference: cancelledRef },
  });
  expect(cancelledScan.status()).toBe(404);
  expect(
    (await page.request.post(endpoint, { data: trackingEvent })).status(),
  ).toBe(401);
  expect(
    (
      await page.request.post(endpoint, {
        data: trackingEvent,
        headers: carrierHeaders,
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.post(endpoint, {
        data: trackingEvent,
        headers: carrierHeaders,
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.post(endpoint, {
        data: { ...trackingEvent, status: "Delivered" },
        headers: carrierHeaders,
      })
    ).status(),
  ).toBe(409);
  await page.getByText("Refresh orders").click();
  await page.getByText("Record failed attempt").click();
  await expect(page.getByText("Mark delivered")).toBeDisabled();
  await page.getByText("Schedule redelivery").click();
  await expect(page.getByText("Mark delivered")).toBeEnabled();
  await page.getByText("Mark delivered").click();
  await expect(page.getByText("View packing slip")).toHaveCount(0);
  expect((await shipped.reload())?.status()).toBe(404);
  expect((await labelPage.reload())?.status()).toBe(404);
  await labelPage.close();
  await shipped.close();
  await expect(
    page.locator("section p").filter({ hasText: /Delivered/ }),
  ).toBeVisible();
  await buyer.reload();
  await buyer.getByLabel("Account", { exact: true }).click();
  await buyer.getByText("My orders").click();
  await expect(
    buyer
      .locator("p")
      .filter({ hasText: new RegExp("Delivered.*" + tracking) }),
  ).toBeVisible();
  await buyer.getByText("Track delivery").click();
  await expect(buyer.locator('li[aria-current="step"]')).toContainText(
    "Delivered",
  );
  await expect(buyer.locator('ol[aria-label="Delivery stages"] time')).toHaveCount(4);
  await buyer.getByText("Write a review").click();
  await buyer.locator("select[name=rating]").selectOption("4");
  await buyer
    .getByLabel("Public review")
    .fill("Comfortable watch with a clear dial");
  await buyer.getByText("Publish review").click();
  await expect(buyer.getByText("Review published")).toBeVisible();
  const reader = await browser.newPage();
  await reader.goto("/");
  await expect(reader.locator("article").first()).toContainText("4 (1)");
  await reader.locator("article .card").first().click();
  await expect(reader.getByText(/Verified purchase/)).toBeVisible();
  await expect(
    reader.getByText("Comfortable watch with a clear dial"),
  ).toBeVisible();
  await page.getByText("Reviews", { exact: true }).click();
  await expect(
    page.getByText("Comfortable watch with a clear dial"),
  ).toBeVisible();
  await page
    .getByLabel("Public response")
    .fill("Thank you for reviewing the watch.");
  await page.getByText("Publish response").click();
  await expect(page.getByText("Response published.")).toBeVisible();
  await expect(page.getByText("Publish response")).toHaveCount(0);
  await reader.reload();
  await expect(
    reader.getByText("Thank you for reviewing the watch."),
  ).toBeVisible();
  await expect(reader.getByText("seller@example.com")).toHaveCount(0);
  await reader.getByLabel("Star rating").selectOption("5");
  await expect(reader.getByText("No reviews with this rating.")).toBeVisible();
  await reader.getByLabel("Star rating").selectOption("4");
  await reader.getByLabel("Sort reviews").selectOption("Highest first");
  await expect(
    reader.getByText("Thank you for reviewing the watch."),
  ).toBeVisible();

  await page.getByText("Sales orders").click();
  await reader.close();
  await buyer.getByText("Request return").click();
  await buyer.getByLabel("Reason for return").fill("Damaged strap");
  await buyer.getByText("Submit return").click();
  await expect(buyer.getByText("Return: Requested")).toBeVisible();
  await page.getByText("Refresh orders").click();
  await expect(page.getByText("Damaged strap")).toBeVisible();
  await page.getByRole("button", { name: /^Updates/ }).click();
  await expect(page.getByText(/Return requested #/)).toBeVisible();
  await page.getByText("View sale", { exact: true }).first().click();
  await page.getByText("Approve return").click();
  await expect(buyer.getByText("View return slip")).toHaveCount(0);
  await buyer.getByText("Refresh tracking").click();
  const returnPopup = buyer.waitForEvent("popup");
  await buyer.getByText("View return slip").click();
  const slipPage = await returnPopup;
  await expect(slipPage.getByText(/Smart Watch/)).toBeVisible();
  await expect(slipPage.getByText("Damaged strap")).toBeVisible();
  const unrelated = await browser.newPage();
  expect((await unrelated.goto(slipPage.url()))?.status()).toBe(404);
  await unrelated.close();
  page.setDefaultTimeout(6000);
  await buyer.getByText("Escalate to marketplace").click();
  await buyer
    .getByLabel("Describe the issue")
    .fill("Please confirm pickup eligibility");
  await buyer.getByText("Submit dispute").click();
  await expect(buyer.getByText(/Dispute: Open/)).toBeVisible();
  await buyer.getByRole("button", { name: "Schedule return pickup" }).click();
  await expect(buyer.getByText(/Demo pickup.*RT-/)).toBeVisible();
  await page.getByText("Refresh orders").click();
  await expect(page.getByText(/Demo pickup.*RT-/)).toBeVisible();
  await page.getByText("Confirm: Collected").click();
  await page.getByText("Confirm receipt and restock").click();
  await expect(page.getByText("Return: Received")).toBeVisible();
  expect((await slipPage.reload())?.status()).toBe(404);
  await slipPage.close();
  await buyer.reload();
  await buyer.getByLabel("Account", { exact: true }).click();
  await buyer.getByText("Order updates (10 unread)").click();
  await expect(
    buyer.getByText(new RegExp("Shipped:.*" + tracking)),
  ).toBeVisible();
  await expect(buyer.getByText(/Return received:/)).toBeVisible();
  await buyer.getByText("Mark all as read").click();
  await expect(buyer.getByText("All caught up.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Order updates", { exact: true }).click();
  await expect(page.getByText("No updates yet.")).toBeVisible();
  await buyer.reload();
  await buyer.getByLabel("Account", { exact: true }).click();
  await buyer.getByText("Order updates", { exact: true }).click();
  await expect(buyer.getByText("All caught up.")).toBeVisible();
  await buyer.getByText("My orders").click();
  await expect(buyer.getByText("Return: Received")).toBeVisible();
  const support = buyer
    .locator("section")
    .filter({ hasText: "Return: Received" })
    .getByText("Get order help")
    .first();
  await support.click();
  await buyer.getByLabel("Message to support").fill("Has my strap arrived?");
  await buyer.getByText("Send message").click();
  await expect(buyer.getByText("Awaiting support")).toBeVisible();
  const outsider = await browser.newPage();
  await outsider.goto("/");
  await outsider.getByRole("button", { name: "Account", exact: true }).click();
  await outsider.getByText("My orders").click();
  await expect(outsider.getByText("No orders yet.")).toBeVisible();
  await expect(outsider.getByText("Has my strap arrived?")).toHaveCount(0);
  await outsider.close();

  const search = buyer.getByLabel("Search orders");
  const status = buyer.getByLabel("Order status", { exact: true });
  await search.fill("smart watch");
  await status.selectOption("Returns");
  await expect(buyer.getByText(/Demo order #/)).toHaveCount(1);
  const order = await buyer.getByText(/Demo order #/).innerText();
  await search.fill(order.slice(order.indexOf("#")));
  await expect(buyer.getByText("Return: Received")).toBeVisible();
  await status.selectOption("Cancelled");
  await expect(buyer.getByText("No matching orders.")).toBeVisible();
  await buyer.getByText("Clear order filters").click();
  await expect(buyer.getByText(/Demo order #/)).toHaveCount(2);
  await search.fill(tracking);
  await expect(buyer.getByText(/Demo order #/)).toHaveCount(1);
  await expect(buyer.getByText("Return: Received")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Seller center").click();
  await expect(item.locator('[name="stock"]')).toHaveValue("3");
  await page.getByRole("button", { name: "Stock", exact: true }).click();
  await expect(page.getByText(/In stock.*3 available/)).toBeVisible();
  await page.getByText("Show alerts only").click();
  await expect(page.getByText("No stock alerts.")).toBeVisible();
  await page.getByText("Show all offers").click();
  await page.getByLabel("Add units").fill("4");
  await page.getByText("Update inventory").click();
  await expect(page.getByText(/In stock.*7 available/)).toBeVisible();
  await page.getByText("Listings", { exact: true }).click();
  await expect(item.locator('[name="stock"]')).toHaveValue("7");
  await page.getByText("Add product", { exact: true }).click();
  const form = page.locator("details form");
  await form.getByLabel("Product name").fill("Trail Timer");
  await form.getByLabel("Brand", {exact:true}).fill("HillPeak");
  await form.getByLabel("Product type").fill("Timers");
  await form.getByLabel("Specifications").fill("Water resistant");
  await form.getByLabel("Warranty terms").fill("One year from purchase");
  await form.getByLabel("Description").fill("An easy to read sports timer");
  await form.getByLabel("Product photo").setInputFiles("public/0.webp");
  await form.getByLabel("Unit price").fill("1530");
  await form.getByLabel("Opening stock").fill("6");
  await form.getByText("Submit for review").click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await buyer.goto("/");
  await buyer.getByLabel("Search products").fill("Trail Timer");
  const card = buyer.locator("article .card");
  await expect(buyer.getByText("No matching products.")).toBeVisible();
  const admin = await browser.newPage();
  const restricted = await page.context().newPage();
  await restricted.goto("/admin");
  await restricted.getByText("Open queue").click();
  await expect(restricted.getByText(/Access denied/)).toBeVisible();
  await restricted.close();
  const reviewer = "moderator@example.com";
  await admin.goto("/");
  await admin.getByLabel("Account", { exact: true }).click();
  await admin.getByText("Create account").click();
  await admin.getByLabel("Email", { exact: true }).fill(reviewer);
  await admin
    .getByLabel("Password", { exact: true })
    .fill("example-review-password");
  await admin.getByText("Register", { exact: true }).click();
  await expect(admin.getByText(reviewer)).toBeVisible();
  await verify(admin);
  await admin.goto("/admin");
  await admin.getByText("Open queue").click();
  await expect(admin.getByText(/Access denied/)).toBeVisible();
  execFileSync(process.execPath, ["reviewer.mjs", "grant", reviewer], {
    env: { ...process.env, VISTORA_TEST: "1" },
  });
  await admin.goto("/");
  await admin.getByLabel("Account", { exact: true }).click();
  await admin.getByLabel("Email", { exact: true }).fill(reviewer);
  await admin
    .getByLabel("Password", { exact: true })
    .fill("example-review-password");
  await admin.getByText("Sign in", { exact: true }).click();
  await expect(admin.getByText(reviewer)).toBeVisible();
  await admin.goto("/admin");
  await admin.getByText("Open queue").click();
  const applicant = await browser.newPage();
  await applicant.goto("/");
  await applicant.getByRole("button", { name: "Account", exact: true }).click();
  await applicant.getByText("Create account").click();
  await applicant
    .getByLabel("Email", { exact: true })
    .fill("demo-shop@example.com");
  await applicant
    .getByLabel("Password", { exact: true })
    .fill("demo-shop-password");
  await applicant.getByText("Register", { exact: true }).click();
  await verify(applicant);
  await applicant.getByText("Become a seller").click();
  for (const [name, value] of Object.entries({
    shop: "Demo Traders",
    pin: "123456",
    registration: "DEMO-123",
    pickup: "Example road",
    contact: "9123456789",
  })) {
    await applicant.locator('input[name="' + name + '"]').fill(value);
  }
  await applicant.getByText("Submit application").click();
  await expect(applicant.getByText("Application: Pending")).toBeVisible();
  await admin.getByText("Marketplace operations").click();
  await admin.getByRole("button", { name: "Sellers", exact: true }).click();
  await expect(admin.getByText(/Demo Traders/)).toBeVisible();
  await admin.getByRole("button", { name: "Approved", exact: true }).click();
  await expect(admin.getByText("Changes saved.")).toBeVisible();
  await applicant.reload();
  await applicant.getByRole("button", { name: "Account", exact: true }).click();
  await expect(applicant.getByText("Seller center")).toBeVisible();
  await applicant.close();
  await admin.getByRole("button", { name: "Shipments", exact: true }).click();
  await expect(admin.getByText(new RegExp(tracking))).toBeVisible();
  await admin.getByRole("button", { name: "Disputes", exact: true }).click();
  await expect(
    admin.getByText(/Please confirm pickup eligibility/),
  ).toBeVisible();
  await admin
    .getByLabel("Decision note")
    .fill("Pickup was completed successfully.");
  await admin.getByText("Resolve", { exact: true }).click();
  await expect(
    admin.getByText(/Pickup was completed successfully/),
  ).toBeVisible();
  await admin.getByRole("button", { name: "Content", exact: true }).click();
  await admin.getByText(/Banner 1 .* Empty/).click();
  const campaign = admin.locator("form").filter({has: admin.locator('input[name="position"]')}).first();
  await campaign.getByLabel("Collection label").fill("Weekend edit");
  await campaign.getByLabel("Banner title").fill("Everyday essentials");
  await campaign.getByLabel("Banner text").fill("A selection for your weekend");
  await campaign.getByLabel("Featured product 1").selectOption("0");
  await campaign.getByLabel("Featured product 2").selectOption("1");
  await campaign.getByLabel("Publish banner").check();
  await campaign.getByText("Save banner").click();
  await expect(admin.getByText("Changes saved.")).toBeVisible();
  const banner = admin
    .locator("form")
    .filter({ has: admin.locator('input[value="announcement"]') });
  await banner.getByLabel("Heading").fill("Marketplace news");
  await banner
    .getByLabel("Page content")
    .fill("Weekend delivery slots are open");
  await banner.getByLabel("Publish").check();
  await banner.getByText("Save content").click();
  await expect(admin.getByText("Changes saved.")).toBeVisible();
  await admin
    .getByRole("button", { name: "Delivery zones", exact: true })
    .click();
  await admin.getByLabel("PIN prefix").fill("811111");
  await admin.getByLabel("Serviceable").uncheck();
  await admin.getByText("Save delivery rule").click();
  await expect(admin.getByText(/PIN 811111/)).toBeVisible();
  await admin.getByLabel("PIN prefix").fill("811112");
  await admin.getByLabel("Serviceable").check();
  await admin.getByLabel("Express fee").fill("179");
  await admin.getByText("Save delivery rule").click();
  await expect(admin.getByText(/PIN 811112/)).toBeVisible();
  await admin.getByRole("button", { name: "Warehouse", exact: true }).click();
  await expect(admin.getByText("Store inventory")).toBeVisible();
  const warehouse = admin
    .locator("section")
    .filter({ hasText: "Ceramic Table Lamp" })
    .filter({ hasText: "Store stock" })
    .last();
  await warehouse.getByLabel("Store stock").fill("57");
  await warehouse.getByText("Save warehouse stock").click();
  await expect(admin.getByText("Changes saved.")).toBeVisible();
  await admin.getByRole("button", { name: "Commissions", exact: true }).click();
  await admin.getByLabel("Basis points").first().fill("100");
  await admin.getByText("Save commission").first().click();
  await expect(admin.getByText("Changes saved.")).toBeVisible();
  const home = await browser.newPage();
  await home.goto("/");
  await expect(home.getByText("Weekend delivery slots are open")).toBeVisible();
  await expect(home.locator("h1")).toHaveText("Everyday essentials");
  await home.getByRole("button", {name:"Explore collection"}).click();
  await expect(home.locator("article .card")).toHaveCount(2);
  await home.locator("article .card").first().click();
  await home.getByLabel("Delivery PIN code", { exact: true }).fill("811111");
  await expect(home.getByText(/Delivery unavailable/)).toBeVisible();
  await home.getByLabel("Delivery PIN code", { exact: true }).fill("811112");
  await expect(home.getByText(/Express.*179/)).toBeVisible();
  await home.getByText("Add to bag").click();
  await home.getByText("Guest checkout").click();
  await expect(home.getByRole("radio", { name: /Express/ })).toBeVisible();
  await home.locator('input[name="PIN"]').fill("811111");
  await expect(home.getByText("Place demo order")).toBeDisabled();
  await home.close();
  await admin.getByText("Marketplace operations").click();

  await admin.getByText("Customer support").click();
  await expect(admin.getByText("Has my strap arrived?")).toBeVisible();
  await admin.getByText("Conversation").click();
  await admin
    .getByLabel("Support reply")
    .fill("We received your strap yesterday.");
  await admin.getByLabel("Resolve this request").check();
  await admin.getByText("Send reply").click();
  await expect(admin.getByText("Resolved", { exact: true })).toBeVisible();
  await buyer.getByRole("button", { name: "Account", exact: true }).click();
  await buyer.getByText("My orders").click();
  await buyer.getByText("Get order help").first().click();
  await expect(
    buyer.getByText("We received your strap yesterday."),
  ).toBeVisible();
  await buyer
    .getByLabel("Message to support")
    .fill("Can I get an acknowledgement?");
  await buyer.getByText("Reopen request").click();
  await expect(buyer.getByText("Awaiting support")).toBeVisible();
  await buyer.getByLabel("Close", { exact: true }).click();
  await admin.getByText("Customer support").click();

  await admin
    .getByLabel("Feedback for seller")
    .fill("Specify the display type");
  await admin.getByText("Request changes").click();
  await expect(admin.getByText("Feedback sent.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Seller center").click();
  await expect(page.getByText("Specify the display type")).toBeVisible();
  await page.getByText("Revise listing").click();
  await form
    .getByLabel("Description")
    .fill("An easy to read sports timer with a digital display");
  await form.getByLabel("Product photo").setInputFiles("public/0.webp");
  await form.getByText("Submit for review").click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await admin.getByText("Refresh queue").click();
  await expect(admin.getByText(/with a digital display/)).toBeVisible();
  await admin.getByText("Approve listing").click();
  await expect(admin.getByText("Listing published.")).toBeVisible();
  await admin.getByText("Recent decisions").click();
  await expect(admin.getByText(/moderator@example.com/)).toHaveCount(2);
  for (const variant of ["Blue", "Red"]) {
    if (!(await form.isVisible()))
      await page.getByText("Add product", { exact: true }).click();
    await form.getByLabel("Product name").fill("Pocket Timer");
    await form.getByLabel("Variant (optional)").fill(variant);
    await form.getByLabel("Description").fill("Pocket sized timer");
    await form.getByLabel("Product photo").setInputFiles("public/0.webp");
    await form
      .getByLabel("Unit price")
      .fill(variant === "Blue" ? "510" : "620");
    await form.getByLabel("Opening stock").fill("3");
    await form.getByText("Submit for review").click();
    await expect(
      page.getByText(new RegExp("Pocket Timer.*" + variant)),
    ).toBeVisible();
    await admin.getByText("Refresh queue").click();
    await expect(
      admin.getByRole("heading", {
        name: new RegExp("Pocket Timer.*" + variant),
      }),
    ).toBeVisible();
    await admin.getByText("Approve listing").click();
    await expect(admin.getByText("Approve listing")).toHaveCount(0);
  }
  await buyer.reload();
  await buyer.getByLabel("Search products").fill("Blue Pocket");
  await buyer.locator("article .card").click();
  await buyer.getByLabel("Choose option").selectOption({ index: 1 });
  await expect(buyer.getByRole("dialog").locator("h3").first()).toContainText(
    /Red.*620/,
  );
  await buyer.keyboard.press("Escape");
  execFileSync(process.execPath, ["reviewer.mjs", "revoke", reviewer], {
    env: { ...process.env, VISTORA_TEST: "1" },
  });
  await admin.getByText("Refresh queue").click();
  await expect(admin.getByText(/Access denied/)).toBeVisible();
  await admin.close();
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Seller center").click();
  await page.getByText("Coupons", { exact: true }).click();
  await page
    .getByLabel("Eligible product")
    .selectOption({ label: "Trail Timer" });
  await page.getByLabel("Coupon code").fill("TRAIL10");
  await page.getByLabel("Discount percent").fill("10");
  await page.getByLabel("Expiry date").fill("2099-01-01");
  await page.getByText("Create coupon").click();
  await expect(page.getByText("Coupon created.")).toBeVisible();

  await page.getByLabel("Coupon code").fill("PAUSE20");
  await page.getByLabel("Discount percent").fill("20");
  await page.getByLabel("Expiry date").fill("2099-01-01");
  await page
    .getByLabel("Eligible product")
    .selectOption({ label: "Trail Timer" });
  await page.getByText("Create coupon").click();
  await expect(page.getByText(/PAUSE20/)).toBeVisible();
  await buyer.reload();
  await buyer.getByLabel("Search products").fill("HillPeak water resistant");
  await expect(card).toHaveCount(1);
  await buyer.getByLabel("Search products").fill("Trail Timer");
  await expect(card).toHaveCount(1);
  await expect(card.locator("img")).toHaveJSProperty("complete", true);
  await expect
    .poll(() =>
      card
        .locator("img")
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await card.click();
  await expect(buyer).toHaveURL(/product=\d+/);
  await buyer.reload();
  await expect(
    buyer.getByRole("dialog", { name: "Product details" }),
  ).toBeVisible();
  await expect(buyer.getByText("An easy to read sports timer")).toBeVisible();
  await buyer.getByText("Add to bag").click();
  await buyer.getByText("Checkout with PAUSE20").click();
  await expect(buyer.getByText(/PAUSE20 saved.*306/)).toBeVisible();
  await buyer.getByText("Remove coupon").click();

  for (const [name, value] of Object.entries({
    Name: "Guest",
    Street: "Demo street",
    Phone: "9876543210",
    PIN: "123456",
    City: "Demo city",
    State: "Demo state",
  })) {
    await buyer.locator('input[name="' + name + '"]').fill(value);
  }

  await buyer.getByLabel("Coupon code").fill("WRONG");
  await buyer.getByText("Apply code").click();
  await expect(buyer.getByText(/Code expired/)).toBeVisible();
  await buyer.getByLabel("Coupon code").fill("PAUSE20");
  await buyer.getByText("Apply code").click();
  await expect(buyer.getByText(/PAUSE20 saved/)).toBeVisible();
  await page.getByText("Disable code").first().click();
  await expect(page.getByText("Coupon disabled.")).toBeVisible();
  await buyer.getByText("Place demo order").click();
  await expect(buyer.getByText(/Coupon unavailable/)).toBeVisible();
  await buyer.getByText("Remove coupon").click();
  await buyer.getByLabel("Coupon code").fill("trail10");
  await buyer.getByText("Apply code").click();
  await expect(buyer.getByText(/TRAIL10 saved.*153/)).toBeVisible();
  await expect(buyer.getByText(/Total.*1,377/)).toBeVisible();
  await buyer.getByText("Place demo order").click();
  await expect(buyer.getByText(/Trail Timer.*Confirmed/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Seller center").click();
  await expect(
    page
      .locator("form")
      .filter({ hasText: "Trail Timer" })
      .locator('[name="stock"]'),
  ).toHaveValue("5");
  await page.getByText("Sales orders").click();
  const activeSlip = await page
    .getByText("View packing slip")
    .getAttribute("href");
  expect(activeSlip).toBeTruthy();
  await page.getByText("Statement", { exact: true }).click();
  await expect(page.getByText("Estimated marketplace fees")).toBeVisible();
  await expect(page.getByRole("definition").nth(1)).toContainText("1,363");
  await expect(page.getByRole("definition").nth(2)).toContainText("14");
  await page.getByText("Reports", { exact: true }).click();
  await expect(page.getByTestId("net-sales")).toContainText("1,377");
  const download = page.waitForEvent("download");
  await page.getByText("Download sales CSV").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("sales-30-days.csv");
  const report = readFileSync(await file.path(), "utf8");
  expect(report).toContain('"Trail Timer",1,1377,Sale,1377');
  expect(report).toContain("Received return,0");
  expect(report).toContain("Cancelled,0");
  expect(report).not.toContain("example.com");

  await expect(page.getByText(/2 orders .* 1 cancelled/)).toBeVisible();
  await expect(page.getByText("Received returns").locator("..")).toContainText(
    "2,121",
  );
  await page.getByLabel("Order period").selectOption("0");
  await expect(
    page.getByRole("row").filter({ hasText: "Trail Timer" }),
  ).toContainText("1,377");
  const popup = buyer.waitForEvent("popup");
  await buyer.getByText("View receipt").first().click();
  const receipt = await popup;
  await expect(receipt.getByText("Coupon TRAIL10")).toBeVisible();
  await expect(receipt.locator("dl")).toContainText("1,530");
  await expect(receipt.locator("dl")).toContainText("1,377");
  await receipt.close();
  await buyer.getByText("Buy again", { exact: true }).first().click();
  await expect(buyer.getByText(/Previously.*1,377/)).toBeVisible();
  await expect(buyer.getByText(/Items subtotal.*1,530/)).toBeVisible();
  await buyer.getByText("Add available items").click();
  await expect(
    buyer.getByRole("dialog", { name: "Shopping bag" }),
  ).toContainText("Trail Timer");
  const shopper = await browser.newPage();
  await shopper.goto("/");
  await shopper.getByRole("button", { name: "Account", exact: true }).click();
  await shopper.getByText("Create account").click();
  await shopper
    .getByLabel("Email", { exact: true })
    .fill("question@example.com");
  await shopper.getByLabel("Password", { exact: true }).fill("sample-password");
  await shopper.getByText("Register", { exact: true }).click();
  await verify(shopper);
  await shopper.getByLabel("Close", { exact: true }).click();
  await shopper.getByLabel("Search products").fill("Trail Timer");
  await shopper.locator("article .card").click();
  await shopper.getByLabel("Ask a question").fill("Can I replace the battery?");
  await shopper.getByText("Post question").click();
  await expect(shopper.getByText("Awaiting seller reply")).toBeVisible();
  const second = await browser.newPage();
  await second.goto("/");
  await second.getByRole("button", { name: "Account", exact: true }).click();
  await second.getByText("Create account").click();
  await second.getByLabel("Email", { exact: true }).fill("second@example.com");
  await second.getByLabel("Password", { exact: true }).fill("sample-password");
  await second.getByText("Register", { exact: true }).click();
  await verify(second);
  await second.getByText("Seller center").click();
  await second.getByText("Questions", { exact: true }).click();
  await expect(second.getByText("No questions yet.")).toBeVisible();
  await expect(second.getByText("Publish answer")).toHaveCount(0);
  await second.getByText("Reviews", { exact: true }).click();
  await expect(second.getByText("No customer reviews yet.")).toBeVisible();
  await second.getByRole("button", { name: "Updates", exact: true }).click();
  await expect(second.getByText("No sales updates yet.")).toBeVisible();
  await second.getByText("Reports", { exact: true }).click();
  const empty = second.waitForEvent("download");
  await second.getByText("Download sales CSV").click();
  const otherSales = readFileSync(await (await empty).path(), "utf8");
  expect(otherSales.trim().split("\n")).toHaveLength(1);
  expect((await second.goto(slipUrl))?.status()).toBe(404);
  expect((await second.goto(activeSlip!))?.status()).toBe(404);
  expect(
    (
      await second.goto(activeSlip!.replace("packing-slip", "shipping-label"))
    )?.status(),
  ).toBe(404);
  await second.goto("/pick-list");
  await expect(
    second.getByText("No orders waiting to be packed."),
  ).toBeVisible();
  await second.close();

  await page.getByText("Questions", { exact: true }).click();
  await expect(page.getByText("Can I replace the battery?")).toBeVisible();
  await page
    .getByLabel("Seller answer")
    .fill("Yes, the case opens at the back.");
  await page.getByText("Publish answer").click();
  await expect(page.getByText("Answer published.")).toBeVisible();
  await buyer.goto(shopper.url());
  await expect(
    buyer.getByText("Yes, the case opens at the back."),
  ).toBeVisible();
  await expect(buyer.getByText("question@example.com")).toHaveCount(0);
  await shopper.close();
  await buyer.close();
});

test("recover a verified account and revoke previous sessions", async ({
  page,
  browser,
}) => {
  const email = "reset@example.com";
  await page.goto("/");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Create account").click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("first-password");
  await page.getByText("Register", { exact: true }).click();
  await verify(page);
  const other = await browser.newPage();
  await other.goto("/");
  await other.getByLabel("Account", { exact: true }).click();
  await other.getByText("Forgot password?").click();
  await other.getByLabel("Email", { exact: true }).fill(email);
  await other.getByText("Send reset code").click();
  await expect(other.getByLabel("Reset code", { exact: true })).toBeVisible();
  const path = ".data/mail-" + process.env.VISTORA_RUN + ".json";
  await expect
    .poll(() => {
      try {
        return readFileSync(path, "utf8");
      } catch {
        return "";
      }
    })
    .toContain("Password reset code");
  const code = JSON.parse(readFileSync(path, "utf8")).text.match(
    /[a-f0-9]{32}/,
  )[0];
  unlinkSync(path);
  await other.getByLabel("Reset code", { exact: true }).fill(code);
  await other.getByLabel("New password").fill("second-password");
  await other.getByText("Update password").click();
  await expect(other.getByText(/Password updated/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(page.getByText("Sign in", { exact: true })).toBeVisible();
  await other.getByText("Back to sign in").click();
  await other.getByLabel("Email", { exact: true }).fill(email);
  await other.getByLabel("Password", { exact: true }).fill("first-password");
  await other.getByText("Sign in", { exact: true }).click();
  await expect(other.getByText("Incorrect email or password.")).toBeVisible();
  await other.getByLabel("Password", { exact: true }).fill("second-password");
  await other.getByText("Sign in", { exact: true }).click();
  await expect(other.getByText(email)).toBeVisible();
  await other.close();
});

test("compare across searches on desktop and mobile", async ({ page }) => {
  await page.goto("/");
  await page.locator("article .compare-toggle").first().click();
  await expect(page.getByText("Compare now")).toBeDisabled();
  await page.getByLabel("Search products").fill("lamp");
  await page.locator("article .compare-toggle").click();
  await page.getByLabel("Search products").fill("");
  await page.locator("article .compare-toggle").nth(1).click();
  await expect(page.locator("article .compare-toggle").nth(3)).toBeDisabled();
  await page.getByText("Compare now").click();
  await expect(page.locator(".compare-grid th")).toHaveCount(3);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator(".compare-grid th button").last().click();
  await expect(page.locator(".compare-grid th")).toHaveCount(2);
  await page.getByLabel("Delivery PIN").fill("123456");
  await expect(page.locator(".compare-grid").getByText(/Express/)).toHaveCount(
    2,
  );
  await page.locator(".compare-grid").getByText("Add to bag").first().click();
  await expect(
    page.getByRole("dialog", { name: "Shopping bag" }),
  ).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await page
    .getByRole("region", { name: "Selected products" })
    .getByText("Clear")
    .click();
  await expect(page.getByText("Compare now")).toHaveCount(0);
});

test("combine product filters and preserve comparison", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Search products").fill("Electronics");
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Minimum price").fill("2000");
  await page.getByLabel("Maximum price").fill("1999");
  await expect(
    page.getByText("Minimum price exceeds maximum price."),
  ).toBeVisible();
  await page.getByLabel("Maximum price").fill("4999");
  await page.getByLabel("Minimum rating").selectOption("4");
  await page.getByLabel("In stock only").check();
  await page.getByLabel("Sort products").selectOption("Lowest price");
  await expect(page.locator("article").first()).toContainText("Smart Watch");
  await page.locator("article .compare-toggle").first().click();
  await page.setViewportSize({ width: 375, height: 800 });
  await page.getByLabel("Maximum price").fill("2000");
  await expect(
    page.getByText("No products match these filters."),
  ).toBeVisible();
  await page.getByText("Clear filters").click();
  await expect(page.getByLabel("Search products")).toHaveValue("Electronics");
  await expect(
    page.locator("article").filter({ hasText: "Smart Watch" }),
  ).toContainText("Selected");
});

test("share a product and navigate browser history", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByLabel("Search products").fill("lamp");
  await page.locator("article .card").click();
  await expect(page).toHaveURL(/product=2$/);
  await page.getByText("Copy product link").click();
  await expect(page.getByText("Link copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    page.url(),
  );
  await page.goBack();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByLabel("Search products")).toHaveValue("lamp");
  await page.goForward();
  await expect(page.getByRole("dialog")).toContainText("Ceramic Table Lamp");
  await page.getByLabel("Close", { exact: true }).click();
  await expect(page).not.toHaveURL(/product=/);
  await page.goto("/?product=999999");
  await expect(
    page.getByRole("dialog", { name: "Product unavailable" }),
  ).toBeVisible();
});

test("recent views are unique, ordered and removable", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Account", exact: true }),
  ).toBeEnabled();
  for (const n of [0, 1, 0]) {
    await page.locator("article .card").nth(n).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  await page.reload();
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByText("Recently viewed", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(2);
  await expect(page.locator("article").first()).toContainText("Smart Watch");
  await page.getByLabel("Remove Smart Watch from history").click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByText("Clear viewing history").click();
  await expect(page.getByText("No recently viewed products.")).toBeVisible();
});
