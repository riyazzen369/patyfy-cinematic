import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key4";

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

async function film(page: import("@playwright/test").Page) {
  return page.evaluateHandle(() => (window as unknown as { __film: FilmAPI }).__film);
}

async function seekFilm(page: import("@playwright/test").Page, time: number) {
  await page.evaluate((t) => {
    const api = (window as unknown as { __film: FilmAPI; __goChapter: (n: string, o?: { immediate?: boolean }) => void }).__film;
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
      const lineup = (window as unknown as { __lineup: LineupAPI }).__lineup;
      lineup.go(i, imm);
    },
    { i: index, imm: immediate },
  );
  if (!immediate) await page.waitForTimeout(2200);
  else await page.waitForTimeout(200);
}

test("hero stays put; one-swipe film lands on hold and smash", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "motion check is for the 390x844 phone frame");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(500);

  const logoOpacity = await page.locator("[data-hero-logo]").evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(logoOpacity).toBeGreaterThan(0.85);
  const chapter = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  expect(chapter).toBe("hero");

  // Mid-hold is ~1.5s into the 3s first beat
  await seekFilm(page, 1.5);
  const hold = await page.getByRole("heading", { name: /^the hold$/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(hold).toBeGreaterThan(0.7);

  // Smash hold starts after 3+0.85+2.4+0.85 = 7.1s; mid-smash ~8.5s
  await seekFilm(page, 8.5);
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
    api.seekTime(7.2); // start of smash, smoke is heaviest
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
    api.play(7.2);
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

    await seekFilm(page, 1.5);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${KEY}/02-mobile-hold.png`, animations: "allow" });

    await seekFilm(page, 8.5);
    await page.waitForTimeout(450); // let smash burst + sparks bloom
    await page.screenshot({ path: `${KEY}/03-mobile-smash.png`, animations: "allow" });

    await page.evaluate(() => (window as unknown as { __film: FilmAPI }).__film.skip());
    await openLineup(page, 0, false);
    await page.screenshot({ path: `${KEY}/04-mobile-lineup-smash.png`, animations: "allow" });
  }

  if (info.project.name === "tablet") {
    // Melt hold starts at 3+0.85+2.4+0.85+2.8+0.85+2.4+0.85 = 14.0s; mid-melt ~15.2s
    await seekFilm(page, 15.2);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${KEY}/05-tablet-melt.png`, animations: "allow" });
  }
});
