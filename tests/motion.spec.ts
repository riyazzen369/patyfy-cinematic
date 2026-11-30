import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key7";

type LineupAPI = {
  go: (i: number, immediate?: boolean) => void;
  index: number;
  count: number;
  busy: boolean;
};

type DeckAPI = {
  go: (slide: number, immediate?: boolean) => void;
  index: number;
  count: number;
  busy: boolean;
  still: number;
};

async function goMake(page: import("@playwright/test").Page, still: number, immediate = true) {
  await page.evaluate(
    ({ i, imm }) => {
      const go = (window as unknown as { __goChapter: (n: string, o?: { product?: number; immediate?: boolean }) => void }).__goChapter;
      go("make", { product: i, immediate: imm });
    },
    { i: still, imm: immediate },
  );
  await page.waitForTimeout(immediate ? 250 : 1800);
}

async function openLineup(page: import("@playwright/test").Page, index: number, immediate = false) {
  await page.evaluate(
    ({ i, imm }) => {
      (window as unknown as { __lineup: LineupAPI }).__lineup.go(i, imm);
    },
    { i: index, imm: immediate },
  );
  await page.waitForTimeout(immediate ? 200 : 2200);
}

test("hero shows swipe-to-cook; logo stays; stills only advance on demand", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "motion check is for the 390x844 phone frame");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(500);

  await expect(page.getByText(/swipe to cook/i)).toBeVisible();
  const logoOpacity = await page.locator("[data-hero-logo]").evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(logoOpacity).toBeGreaterThan(0.85);
  const chapter = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(chapter).toBe("hero");

  // Nothing auto-advances: after a pause we are still on the hero
  await page.waitForTimeout(1200);
  const stillHero = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(stillHero).toBe("hero");

  await goMake(page, 0, true);
  const hold = await page.getByRole("heading", { name: /^the hold$/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(hold).toBeGreaterThan(0.7);
  await expect(page.getByText("01 / 07")).toBeVisible();

  // Staying on hold — no autoplay to smash
  await page.waitForTimeout(900);
  const still = await page.evaluate(() => (window as unknown as { __deck: DeckAPI }).__deck.still);
  expect(still).toBe(0);

  await goMake(page, 2, true);
  const smash = await page.getByRole("heading", { name: /^the smash$/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(smash).toBeGreaterThan(0.7);
});

test("lineup has six items and no Halal", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  const count = await page.evaluate(() => (window as unknown as { __lineup: LineupAPI }).__lineup.count);
  expect(count).toBe(6);
  await openLineup(page, 0, true);
  await expect(page.getByText("01 / 06")).toBeVisible();
  await expect(page.getByText(/^halal$/i)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /nashville/i })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: /^churros$/i })).toHaveCount(1);
});

test("key cinematic stills", async ({ page }, info) => {
  mkdirSync(KEY, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(900);

  if (info.project.name === "mobile") {
    await page.screenshot({ path: `${KEY}/01-mobile-hero.png`, animations: "allow" });

    await page.evaluate(() => {
      (window as unknown as { __intro: { play: (imm?: boolean) => void } }).__intro.play(true);
    });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${KEY}/02-mobile-intro.png`, animations: "allow" });
  }

  if (info.project.name === "tablet") {
    await goMake(page, 4, true); // melt — visual check, not a key7 still
    await expect(page.getByRole("heading", { name: /^the melt$/i })).toBeVisible();
  }
});
