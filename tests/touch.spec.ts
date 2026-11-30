import { test, expect } from "@playwright/test";
import { mkdirSync, copyFileSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key7";

type DeckAPI = {
  go: (slide: number, immediate?: boolean) => void;
  index: number;
  count: number;
  busy: boolean;
  still: number;
};

async function swipe(page: import("@playwright/test").Page, x: number, y1: number, y2: number) {
  const client = await page.context().newCDPSession(page);
  const point = (y: number) => ({ id: 0, x, y, radiusX: 2.5, radiusY: 2.5, force: 1 });
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(y1)] });
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const y = y1 + ((y2 - y1) * i) / steps;
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(y)] });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function waitIdle(page: import("@playwright/test").Page) {
  await page.waitForFunction(
    () => !(window as unknown as { __deck?: DeckAPI }).__deck?.busy,
    { timeout: 8_000 },
  );
}

test("a swipe on the hero opens the mood, a second swipe drops Hold and nothing autoplays", async ({ page }, info) => {
  test.skip(info.project.name !== "android", "real-touch checks are the android project");
  test.setTimeout(60_000);
  mkdirSync(KEY, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await expect(page.getByText(/swipe to cook/i)).toBeVisible();
  await page.waitForTimeout(500);

  const box = await page.locator("[data-hero]").boundingBox();
  expect(box).toBeTruthy();
  const x = box!.x + box!.width / 2;
  await swipe(page, x, box!.y + box!.height * 0.72, box!.y + box!.height * 0.28);

  await page.waitForFunction(
    () => (window as unknown as { __chapter?: () => string }).__chapter?.() === "mood",
    { timeout: 8_000 },
  );
  await waitIdle(page);
  // Stay on mood — no autoplay into the stills
  await page.waitForTimeout(900);
  const stillMood = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(stillMood).toBe("mood");

  const moodBox = await page.locator("[data-hero]").boundingBox();
  await swipe(page, x, moodBox!.y + moodBox!.height * 0.72, moodBox!.y + moodBox!.height * 0.28);
  await page.waitForFunction(
    () => (window as unknown as { __chapter?: () => string }).__chapter?.() === "make",
    { timeout: 8_000 },
  );
  await waitIdle(page);
  await expect(page.getByRole("heading", { name: /^the hold$/i })).toBeVisible();
  await expect(page.getByText("01 / 07")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${KEY}/03-touch-hold.png`, animations: "allow" });

  const holdStill = await page.evaluate(() => (window as unknown as { __deck: DeckAPI }).__deck.still);
  expect(holdStill).toBe(0);
  await page.waitForTimeout(1200);
  const stillHold = await page.evaluate(() => (window as unknown as { __deck: DeckAPI }).__deck.still);
  expect(stillHold).toBe(0);
});

test("taps walk the stills; swipe back works; lineup has six items and no Halal", async ({ page }, info) => {
  test.skip(info.project.name !== "android", "real-touch checks are the android project");
  test.setTimeout(60_000);
  mkdirSync(KEY, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(400);

  // Jump to Hold, then tap forward to Smash
  await page.evaluate(() => {
    (window as unknown as { __goChapter: (n: string, o?: { product?: number; immediate?: boolean }) => void }).__goChapter("make", { product: 0, immediate: true });
  });
  await page.waitForTimeout(300);
  const makeBox = await page.locator("[data-make]").boundingBox();
  expect(makeBox).toBeTruthy();
  const x = makeBox!.x + makeBox!.width / 2;
  const y = makeBox!.y + makeBox!.height * 0.55;
  await page.touchscreen.tap(x, y);
  await waitIdle(page);
  await page.waitForFunction(() => (window as unknown as { __deck: DeckAPI }).__deck.still === 1, { timeout: 8_000 });
  await page.touchscreen.tap(x, y);
  await waitIdle(page);
  await page.waitForFunction(() => (window as unknown as { __deck: DeckAPI }).__deck.still === 2, { timeout: 8_000 });
  await expect(page.getByRole("heading", { name: /^the smash$/i })).toBeVisible();
  await page.waitForTimeout(400);
  /* smash is asserted, not filed — key7 keeps four stills */

  // Swipe back should return to Drop
  await swipe(page, x, makeBox!.y + makeBox!.height * 0.28, makeBox!.y + makeBox!.height * 0.72);
  await waitIdle(page);
  const back = await page.evaluate(() => (window as unknown as { __deck: DeckAPI }).__deck.still);
  expect(back).toBe(1);

  // Lineup is 6 items, last is Iced Milo, no Halal
  await page.evaluate(() => {
    (window as unknown as { __lineup: { go: (i: number, imm?: boolean) => void; count: number } }).__lineup.go(5, true);
  });
  await page.waitForTimeout(400);
  const chapter = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(chapter).toBe("lineup");
  const count = await page.evaluate(() => (window as unknown as { __lineup: { count: number } }).__lineup.count);
  expect(count).toBe(6);
  await expect(page.getByText("06 / 06")).toBeVisible();
  await expect(page.getByRole("heading", { name: /iced/i })).toBeVisible();
  await expect(page.getByText(/^halal$/i)).toHaveCount(0);
  await page.screenshot({ path: `${KEY}/04-touch-lineup.png`, animations: "allow" });
});

test("android context is a touch mobile device", async ({ page }, info) => {
  test.skip(info.project.name !== "android");
  const meta = await page.evaluate(() => ({
    maxTouch: navigator.maxTouchPoints,
    ua: navigator.userAgent,
    dpr: window.devicePixelRatio,
  }));
  expect(meta.maxTouch).toBeGreaterThan(0);
  expect(meta.ua).toContain("Android");
  expect(meta.dpr).toBeGreaterThanOrEqual(2);
});

test("key8: Nashville and Churros cutouts settle; watermark compare is filed", async ({ page }, info) => {
  test.skip(info.project.name !== "android", "real-touch checks are the android project");
  test.setTimeout(40_000);
  const KEY8 = "/workspace/outputs/patyfy/key8";
  mkdirSync(KEY8, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    (window as unknown as { __lineup: { go: (i: number, imm?: boolean) => void } }).__lineup.go(2, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /nashville chicken/i })).toBeVisible();
  await expect(page.locator('img[alt*="Nashville" i], img[alt*="bucket" i]')).toBeVisible();
  await page.screenshot({ path: `${KEY8}/01-nashville-settled.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __lineup: { go: (i: number, imm?: boolean) => void } }).__lineup.go(3, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /^churros$/i })).toBeVisible();
  await expect(page.locator('img[alt*="churros" i]')).toBeVisible();
  await page.screenshot({ path: `${KEY8}/02-churros-settled.png`, animations: "allow" });

  copyFileSync(
    "/workspace/patyfy/ref/menu/v2/compare/nashville-chicken-before-after.png",
    `${KEY8}/03-nashville-watermark-before-after.png`,
  );
});
