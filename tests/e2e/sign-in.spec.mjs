import { ACCOUNTS, expect, signInAdmin, signInBusiness, test, typeCode } from "./fixtures.mjs";

const cafe = ACCOUNTS.stores.cafe;

test("business PIN: wrong PIN is refused, right PIN survives a reload, sign-out ends it", async ({ page }) => {
  await page.goto("/business/login");
  await page.getByRole("textbox", { name: "Mobile number" }).fill(cafe.phone);
  await typeCode(page, "4-digit PIN", "0000");
  const refused = page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("/api/"));
  await page.getByRole("button", { name: "Sign in with PIN" }).click();
  expect((await refused).status()).toBeGreaterThanOrEqual(400);
  await expect(page).toHaveURL(/\/business\/login/);

  await signInBusiness(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "Account" })).toBeVisible();

  /* The session is a cookie scripts cannot read. */
  const session = (await page.context().cookies()).filter((cookie) => cookie.httpOnly);
  expect(session.length).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL(/login/);
  await page.goto("/business/orders");
  await expect(page).toHaveURL(/login/);
});

test("business OTP sign-in", async ({ page }) => {
  await page.goto("/business/login");
  await page.getByRole("textbox", { name: "Mobile number" }).fill(cafe.phone);
  await page.getByRole("button", { name: "Sign in with OTP" }).click();
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByRole("textbox", { name: /digit 1|OTP/i }).first().click();
  await page.keyboard.type(ACCOUNTS.otp);
  await page.getByRole("button", { name: "Verify OTP" }).click();
  await page.waitForURL((url) => url.pathname === "/business");
});

test("platform admin PIN sign-in", async ({ page }) => {
  await signInAdmin(page);
  await page.reload();
  await expect(page).not.toHaveURL(/login/);
});

test("signed-out visitors are sent to sign in", async ({ page }) => {
  for (const path of ["/business/orders", "/platform", "/partner"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/login|register/);
  }
});

test("a business session does not open the platform APIs", async ({ page }) => {
  await signInBusiness(page);
  const response = await page.request.get("/api/platform");
  expect([401, 403]).toContain(response.status());
});
