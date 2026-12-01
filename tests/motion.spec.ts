import { test, expect } from "@playwright/test";

type LineupAPI = {
  go: (i: number, immediate?: boolean) => void;
  index: number;
  count: number;
  busy: boolean;
};

test("hero shows slide-down-to-cook; logo stays; the make does not autoplay on its own", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "motion check is for the 390x844 phone frame");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(400);

  await expect(page.getByText(/slide down to cook/i)).toBeVisible();
  const logoOpacity = await page.locator("[data-hero-logo]").evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(logoOpacity).toBeGreaterThan(0.85);
  const chapter = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(chapter).toBe("hero");

  await page.waitForTimeout(1200);
  const stillHero = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(stillHero).toBe("hero");
  const y0 = await page.evaluate(() => window.scrollY);
  expect(y0).toBeLessThan(24);

  await page.evaluate(() => {
    (window as unknown as { __seekMake: (p: number) => void }).__seekMake(0);
  });
  await page.waitForTimeout(200);
  const hold = await page.getByRole("heading", { name: /^the hold$/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(hold).toBeGreaterThan(0.7);

  const p0 = await page.evaluate(() => (window as unknown as { __makeST: { progress: number } }).__makeST.progress);
  await page.waitForTimeout(900);
  const p1 = await page.evaluate(() => (window as unknown as { __makeST: { progress: number } }).__makeST.progress);
  expect(Math.abs(p1 - p0)).toBeLessThan(0.02);

  await page.evaluate(() => {
    (window as unknown as { __seekMakeShot: (i: number, phase?: number) => void }).__seekMakeShot(2, 1);
  });
  await page.waitForFunction(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    return copies[2] ? Number(getComputedStyle(copies[2]).opacity) > 0.7 : false;
  }, { timeout: 5_000 });
  const smash = await page.evaluate(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    return copies[2] ? Number(getComputedStyle(copies[2]).opacity) : 0;
  });
  expect(smash).toBeGreaterThan(0.7);
});

test("lineup has six items and no Halal", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  const count = await page.evaluate(() => (window as unknown as { __lineup: LineupAPI }).__lineup.count);
  expect(count).toBe(6);
  await page.evaluate(() => {
    (window as unknown as { __lineup: LineupAPI }).__lineup.go(0, true);
  });
  await page.waitForTimeout(250);
  await expect(page.getByText("01 / 06")).toBeVisible();
  await expect(page.getByText(/^halal$/i)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /nashville/i })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: /^churros$/i })).toHaveCount(1);
});

test("native scroll is unlocked and seven master stills are in the make", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("./");
  const meta = await page.evaluate(() => {
    const html = document.documentElement;
    const shots = document.querySelectorAll("[data-make] [data-shot]").length;
    return {
      shots,
      locked: html.classList.contains("is-locked"),
      overflow: getComputedStyle(document.body).overflow,
      touchAction: getComputedStyle(document.body).touchAction,
    };
  });
  expect(meta.shots).toBe(7);
  expect(meta.locked).toBe(false);
  expect(meta.overflow).not.toBe("hidden");
  expect(meta.touchAction).not.toBe("none");
});
