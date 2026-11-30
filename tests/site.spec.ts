import { test, expect } from "@playwright/test";

test("key sections render and the page does not overflow horizontally", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".hero__logo")).toBeVisible();
  await page.evaluate(() => {
    const go = (window as unknown as { __goChapter?: (n: string, o?: { immediate?: boolean; product?: number }) => void }).__goChapter;
    if (go) go("make", { product: 0, immediate: true });
  });
  await expect(page.getByRole("heading", { name: /the hold/i })).toBeVisible();
  await page.evaluate(() => {
    const go = (window as unknown as { __goChapter?: (n: string) => void }).__goChapter;
    if (go) go("rest");
    else document.querySelector<HTMLElement>("#visit")?.scrollIntoView();
  });
  await page.locator("#visit").evaluate((el) => el.scrollIntoView());
  await expect(page.getByRole("heading", { name: /thillai nagar/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /google maps/i })).toBeVisible();
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
});

test("prefers-reduced-motion still shows the logo, hold, plate and visit details", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect(page.locator(".hero__logo")).toBeVisible();
  await expect(page.getByRole("heading", { name: /the hold/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /double smash/i }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /nashville/i })).toBeVisible();
  await expect(page.getByText(/^halal$/i)).toHaveCount(0);
  await page.locator("#visit").scrollIntoViewIfNeeded();
  await expect(page.getByText(/pure milo\. pure magic/i)).toBeVisible();
});
