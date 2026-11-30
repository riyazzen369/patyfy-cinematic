import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key5";

type FilmAPI = {
  play: (from?: number) => void;
  skip: () => void;
  replay: () => void;
  seekTime: (t: number) => void;
  seekFrame: (f: number) => void;
  duration: number;
  time: number;
  playing: boolean;
  ended: boolean;
};

type LineupAPI = {
  go: (i: number, immediate?: boolean) => void;
  index: number;
  count: number;
  busy: boolean;
};

async function seekFilm(page: import("@playwright/test").Page, time: number) {
  await page.evaluate((t) => {
    const api = (window as unknown as { __film: FilmAPI }).__film;
    const go = (window as unknown as { __goChapter: (n: string, o?: { immediate?: boolean }) => void }).__goChapter;
    go("film", { immediate: true });
    api.seekTime(t);
  }, time);
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  await page.waitForTimeout(280);
}

async function openLineup(page: import("@playwright/test").Page, index: number, immediate = false) {
  await page.evaluate(
    ({ i, imm }) => {
      (window as unknown as { __lineup: LineupAPI }).__lineup.go(i, imm);
    },
    { i: index, imm: immediate },
  );
  if (!immediate) await page.waitForTimeout(2200);
  else await page.waitForTimeout(200);
}

test("hero shows tap-or-swipe instruction; logo stays; film still hits hold and smash", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "motion check is for the 390x844 phone frame");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(500);

  await expect(page.getByText(/tap or swipe to cook/i)).toBeVisible();
  const logoOpacity = await page.locator("[data-hero-logo]").evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(logoOpacity).toBeGreaterThan(0.85);
  const chapter = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(chapter).toBe("hero");

  await seekFilm(page, 2.1);
  const hold = await page.getByRole("heading", { name: /^the hold$/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(hold).toBeGreaterThan(0.7);

  await seekFilm(page, 12.0);
  const smash = await page.getByRole("heading", { name: /^the smash$/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(smash).toBeGreaterThan(0.7);
});

test("390x844 film autoplay fps / long tasks", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(800);
  const perf = await page.evaluate(async () => {
    const api = (window as unknown as { __film: FilmAPI }).__film;
    const go = (window as unknown as { __goChapter: (n: string, o?: { immediate?: boolean }) => void }).__goChapter;
    if (!api || !go) return { fps: 0, longTasks: -1, frames: 0, elapsed: 0 };
    go("film", { immediate: true });
    api.seekTime(10.2); // start of smash
    let longTasks = 0;
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) if (e.duration > 50) longTasks += 1;
      });
      observer.observe({ type: "longtask", buffered: true } as PerformanceObserverInit);
    } catch {
      /* longtask may be unavailable */
    }
    let frames = 0;
    const t0 = performance.now();
    const duration = 2600;
    api.play(10.2);
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const step = (now: number) => {
        frames += 1;
        if (now - start < duration) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    const elapsed = performance.now() - t0;
    observer?.disconnect();
    return { fps: frames / (elapsed / 1000), longTasks, frames, elapsed, duration: api.duration };
  });
  mkdirSync(KEY, { recursive: true });
  writeFileSync(`${KEY}/perf.json`, JSON.stringify(perf, null, 2));
  expect(perf.fps).toBeGreaterThan(40);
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
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${KEY}/02-mobile-intro.png`, animations: "allow" });

    await openLineup(page, 1, false); // fries
    await page.screenshot({ path: `${KEY}/03-mobile-fries.png`, animations: "allow" });

    await openLineup(page, 3, false); // churros poster
    await page.screenshot({ path: `${KEY}/04-mobile-churros.png`, animations: "allow" });

    await openLineup(page, 4, false); // milo
    await page.screenshot({ path: `${KEY}/05-mobile-milo.png`, animations: "allow" });

    await openLineup(page, 5, false); // iced milo
    await page.screenshot({ path: `${KEY}/06-mobile-iced-milo.png`, animations: "allow" });

    copyFileSync(
      "/workspace/patyfy/ref/menu/compare/iced-milo-before-after.png",
      `${KEY}/07-watermark-iced-milo-before-after.png`,
    );
  }

  if (info.project.name === "tablet") {
    await seekFilm(page, 21.5);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${KEY}/08-tablet-melt.png`, animations: "allow" });
  }
});
