import { test, expect } from "@playwright/test";
import { mkdirSync, copyFileSync } from "node:fs";

const KEY8 = "/workspace/outputs/patyfy/key8";

async function swipe(page: import("@playwright/test").Page, x: number, y1: number, y2: number) {
  const client = await page.context().newCDPSession(page);
  const point = (y: number) => ({ id: 0, x, y, radiusX: 2.5, radiusY: 2.5, force: 1 });
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(y1)] });
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const y = y1 + ((y2 - y1) * i) / steps;
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(y)] });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("android touch scroll moves the make continuously and stops when the finger stops", async ({ page }, info) => {
  test.skip(info.project.name !== "android", "real-touch checks are the android project");
  test.setTimeout(60_000);
  mkdirSync(KEY8, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await expect(page.getByText(/slide down to cook/i)).toBeVisible();
  await page.waitForTimeout(400);

  const y0 = await page.evaluate(() => window.scrollY);
  const box = page.viewportSize()!;
  const x = box.width / 2;
  await swipe(page, x, box.height * 0.72, box.height * 0.28);
  await page.waitForTimeout(700);
  const y1 = await page.evaluate(() => window.scrollY);
  expect(y1).toBeGreaterThan(y0 + 40);

  await page.evaluate(() => {
    (window as unknown as { __seekMake: (p: number) => void }).__seekMake(0.08);
  });
  await page.waitForTimeout(250);
  const before = await page.evaluate(() => (window as unknown as { __makeST: { progress: number } }).__makeST.progress);
  expect(before).toBeGreaterThan(0.02);

  const makeBox = await page.locator("[data-make] .make__pin").boundingBox();
  expect(makeBox).toBeTruthy();
  await swipe(page, makeBox!.x + makeBox!.width / 2, makeBox!.y + makeBox!.height * 0.78, makeBox!.y + makeBox!.height * 0.28);
  await page.waitForTimeout(900);
  const afterSwipe = await page.evaluate(() => (window as unknown as { __makeST: { progress: number } }).__makeST.progress);
  expect(afterSwipe).toBeGreaterThan(before + 0.01);

  await page.waitForTimeout(400);
  const settled = await page.evaluate(() => (window as unknown as { __makeST: { progress: number } }).__makeST.progress);
  await page.waitForTimeout(900);
  const stillSettled = await page.evaluate(() => (window as unknown as { __makeST: { progress: number } }).__makeST.progress);
  expect(Math.abs(stillSettled - settled)).toBeLessThan(0.02);

  // Mid-transition: two coverage stills overlapping
  const mid = (4 + 0.26) / 14;
  await page.evaluate((p) => {
    (window as unknown as { __seekMake: (p: number) => void }).__seekMake(p);
  }, mid);
  await page.waitForFunction(() => {
    const shots = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-shot]"));
    const midOp = shots.map((s) => Number(getComputedStyle(s).opacity)).filter((o) => o > 0.12 && o < 0.95);
    return midOp.length >= 2;
  }, { timeout: 5_000 });
  const overlap = await page.evaluate(() => {
    const shots = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-shot]"));
    return shots.map((s) => Number(getComputedStyle(s).opacity)).filter((o) => o > 0.12 && o < 0.95).length;
  });
  expect(overlap).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: `${KEY8}/01-mid-transition.png`, animations: "allow" });
});

test("key8: Nashville and Churros bounce-drop; watermark compare; hero cue", async ({ page }, info) => {
  test.skip(info.project.name !== "android", "real-touch checks are the android project");
  test.setTimeout(50_000);
  mkdirSync(KEY8, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${KEY8}/05-hero-slide-down.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __lineup: { go: (i: number, imm?: boolean) => void } }).__lineup.go(2, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /nashville chicken/i })).toBeVisible();
  await expect(page.locator('img[alt*="Nashville" i], img[alt*="bucket" i]')).toBeVisible();
  await page.screenshot({ path: `${KEY8}/02-nashville-settled.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __lineup: { go: (i: number, imm?: boolean) => void } }).__lineup.go(3, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /^churros$/i })).toBeVisible();
  await expect(page.locator('img[alt*="churros" i]')).toBeVisible();
  await page.screenshot({ path: `${KEY8}/03-churros-settled.png`, animations: "allow" });

  copyFileSync(
    "/workspace/patyfy/ref/menu/v2/compare/nashville-chicken-before-after.png",
    `${KEY8}/04-nashville-watermark-before-after.png`,
  );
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

test("lineup has six items, last is Iced Milo, no Halal", async ({ page }, info) => {
  test.skip(info.project.name !== "android");
  test.setTimeout(40_000);
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.evaluate(() => {
    (window as unknown as { __lineup: { go: (i: number, imm?: boolean) => void; count: number } }).__lineup.go(5, true);
  });
  await page.waitForTimeout(400);
  const count = await page.evaluate(() => (window as unknown as { __lineup: { count: number } }).__lineup.count);
  expect(count).toBe(6);
  await expect(page.getByText("06 / 06")).toBeVisible();
  await expect(page.getByRole("heading", { name: /iced/i })).toBeVisible();
  await expect(page.getByText(/^halal$/i)).toHaveCount(0);
});
