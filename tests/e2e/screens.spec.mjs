/* Every screen without an id in its address opens, shows a heading and logs no
   errors. The list is read from app/, so new pages are covered too. */
import { readdirSync } from "node:fs";
import { expect, signInAdmin, signInBusiness, test } from "./fixtures.mjs";

function pagesUnder(folder, prefix = "") {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "page.js" || entry.name === "page.jsx") return [prefix || "/"];
    if (!entry.isDirectory() || entry.name.startsWith("[") || entry.name === "api") return [];
    const segment = entry.name.startsWith("(") ? "" : `/${entry.name}`;
    return pagesUnder(`${folder}/${entry.name}`, prefix + segment);
  });
}

async function openEach(page, paths) {
  const broken = [];
  for (const path of paths) {
    const response = await page.goto(path, { waitUntil: "networkidle" });
    if (response.status() >= 400) broken.push(`${path}: ${response.status()}`);
    const text = await page.locator("body").innerText();
    if (/Application error|Something went wrong|This page could not be found/i.test(text)) broken.push(`${path}: error screen`);
    await expect.soft(page.getByRole("heading").first(), `${path} shows a heading`).toBeVisible();
  }
  expect(broken).toEqual([]);
}

const all = pagesUnder("app").filter((path) => path !== "/t");
const area = (name) => all.filter((path) => path === `/${name}` || path.startsWith(`/${name}/`));
const signedOutOnly = (path) => !/\/(login|register)$/.test(path);
const publicPaths = all.filter((path) => !/^\/(business|platform|partner)(\/|$)/.test(path));

test("public pages", async ({ page }) => {
  test.setTimeout(240_000);
  await openEach(page, publicPaths);
});

test("sign-in pages", async ({ page }) => {
  await openEach(page, ["/business/login", "/platform/login", "/partner/login", "/partner/register"]);
});

for (const [kind, account] of [
  ["café", "sunrisecafe"],
  ["bakery", "royalbakery"],
  ["shop", "modernmart"],
  ["hotel", "grandstay"],
]) {
  test(`${kind} storefront`, async ({ page }) => {
    const sections = ["", "/order", "/shop", "/services", "/booking", "/membership", "/cart", "/account", "/wishlist"];
    const broken = [];
    for (const section of sections) {
      const path = `/t/${account}${section}`;
      const response = await page.goto(path, { waitUntil: "networkidle" });
      /* A store without a section answers 404; only server errors are wrong. */
      if (response.status() >= 500) broken.push(`${path}: ${response.status()}`);
      if (section === "") expect(response.status(), path).toBe(200);
    }
    expect(broken).toEqual([]);
  });
}

test("business dashboard", async ({ page }) => {
  test.setTimeout(180_000);
  await signInBusiness(page);
  await openEach(page, area("business").filter(signedOutOnly));
});

test("platform admin", async ({ page }) => {
  test.setTimeout(180_000);
  await signInAdmin(page);
  await openEach(page, area("platform").filter(signedOutOnly));
});
