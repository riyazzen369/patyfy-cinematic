import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key6";

const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 15; A024) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

type FilmAPI = {
  playing: boolean;
  ended: boolean;
  frame: number;
  ready: boolean;
  timeScale: (n: number) => void;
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

test.beforeEach(async ({}, info) => {
  test.skip(info.project.name !== "android", "real-touch checks are the android project");
});

test("a tap on the hero starts the photoreal film, frames reach the end, lineup appears", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(KEY, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await expect(page.getByText(/tap or swipe to cook/i)).toBeVisible();
  await page.waitForTimeout(500);

  const box = await page.locator("[data-hero]").boundingBox();
  expect(box).toBeTruthy();
  const x = box!.x + box!.width / 2;
  const y = box!.y + box!.height * 0.55;
  await page.touchscreen.tap(x, y);

  // After the ~3s smoky intro the film must start on its own
  await page.waitForFunction(
    () => {
      const film = (window as unknown as { __film?: FilmAPI }).__film;
      return !!film && (film.playing || film.frame > 2);
    },
    { timeout: 12_000 },
  );

  // Mid-hold
  await page.waitForFunction(
    () => ((window as unknown as { __film: FilmAPI }).__film.frame || 0) >= 6,
    { timeout: 20_000 },
  );
  await page.screenshot({ path: `${KEY}/01-touch-hold.png`, animations: "allow" });

  // Smash
  await page.evaluate(() => (window as unknown as { __film: FilmAPI }).__film.timeScale(8));
  await page.waitForFunction(
    () => ((window as unknown as { __film: FilmAPI }).__film.frame || 0) >= 46,
    { timeout: 20_000 },
  );
  await page.evaluate(() => (window as unknown as { __film: FilmAPI }).__film.timeScale(1));
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${KEY}/02-touch-smash.png`, animations: "allow" });

  // Melt
  await page.evaluate(() => (window as unknown as { __film: FilmAPI }).__film.timeScale(8));
  await page.waitForFunction(
    () => ((window as unknown as { __film: FilmAPI }).__film.frame || 0) >= 92,
    { timeout: 20_000 },
  );
  await page.evaluate(() => (window as unknown as { __film: FilmAPI }).__film.timeScale(1));
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${KEY}/03-touch-melt.png`, animations: "allow" });

  // Run to the end
  await page.evaluate(() => (window as unknown as { __film: FilmAPI }).__film.timeScale(10));
  await page.waitForFunction(
    () => {
      const film = (window as unknown as { __film: FilmAPI }).__film;
      return film.ended || film.frame >= 158;
    },
    { timeout: 25_000 },
  );
  const endFrame = await page.evaluate(() => (window as unknown as { __film: FilmAPI }).__film.frame);
  expect(endFrame).toBeGreaterThanOrEqual(157);

  // Lineup appears automatically after the plate
  await page.waitForFunction(
    () => (window as unknown as { __chapter: () => string }).__chapter() === "lineup",
    { timeout: 8_000 },
  );
  await page.waitForTimeout(800);
  await expect(page.getByRole("heading", { name: /double smash/i }).first()).toBeVisible();
  await page.screenshot({ path: `${KEY}/04-touch-lineup.png`, animations: "allow" });
});

test("a real swipe on the hero also starts the film", async ({ page }) => {
  test.setTimeout(40_000);
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(400);
  const box = await page.locator("[data-hero]").boundingBox();
  expect(box).toBeTruthy();
  const x = box!.x + box!.width / 2;
  await swipe(page, x, box!.y + box!.height * 0.72, box!.y + box!.height * 0.28);

  await page.waitForFunction(
    () => {
      const film = (window as unknown as { __film?: FilmAPI }).__film;
      const ch = (window as unknown as { __chapter?: () => string }).__chapter?.();
      return ch === "mood" || ch === "film" || !!(film && (film.playing || film.frame > 0));
    },
    { timeout: 8_000 },
  );
  await page.waitForFunction(
    () => {
      const film = (window as unknown as { __film?: FilmAPI }).__film;
      return !!film && (film.playing || film.frame > 2);
    },
    { timeout: 12_000 },
  );
});

test("android context is a touch mobile device", async ({ page }) => {
  const meta = await page.evaluate(() => ({
    maxTouch: navigator.maxTouchPoints,
    ua: navigator.userAgent,
    dpr: window.devicePixelRatio,
  }));
  expect(meta.maxTouch).toBeGreaterThan(0);
  expect(meta.ua).toContain("Android");
  expect(meta.dpr).toBeGreaterThanOrEqual(2);
  expect(ANDROID_UA).toContain("Android");
});
