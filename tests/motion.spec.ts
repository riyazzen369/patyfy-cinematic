import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key3";

async function scrollToMakeProgress(page: import("@playwright/test").Page, progress: number) {
  await page.evaluate((p) => {
    const st = (window as unknown as { __makeST?: { start: number; end: number } }).__makeST;
    const lenis = (window as unknown as { __lenis?: { scrollTo: (y: number, o?: { immediate?: boolean }) => void } }).__lenis;
    if (!st) throw new Error("missing __makeST");
    const y = st.start + (st.end - st.start) * p;
    if (lenis) lenis.scrollTo(y, { immediate: true });
    else window.scrollTo(0, y);
  }, progress);
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  await page.waitForTimeout(550);
}

async function scrollToShowProgress(page: import("@playwright/test").Page, progress: number) {
  await page.evaluate((p) => {
    const st = (window as unknown as { __showST?: { start: number; end: number } }).__showST;
    const lenis = (window as unknown as { __lenis?: { scrollTo: (y: number, o?: { immediate?: boolean }) => void } }).__lenis;
    if (!st) throw new Error("missing __showST");
    const y = st.start + (st.end - st.start) * p;
    if (lenis) lenis.scrollTo(y, { immediate: true });
    else window.scrollTo(0, y);
  }, progress);
  await page.waitForTimeout(550);
}

test("hero logo and film sequence scrub at 390x844", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "motion check is for the 390x844 phone frame");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(400);

  const midY = await page.evaluate(() => {
    const hero = document.querySelector("[data-hero]") as HTMLElement;
    const start = hero.getBoundingClientRect().top + window.scrollY;
    return Math.round(start + (hero.offsetHeight - window.innerHeight) * 0.5);
  });
  await page.evaluate((target) => {
    const lenis = (window as unknown as { __lenis?: { scrollTo: (y: number, o?: { immediate?: boolean }) => void } }).__lenis;
    if (lenis) lenis.scrollTo(target, { immediate: true });
    else window.scrollTo(0, target);
  }, midY);
  await page.waitForTimeout(500);
  const mid = await page.locator("[data-hero-logo]").evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(mid).toBeGreaterThan(0.85);

  await scrollToMakeProgress(page, 0.4 / 7);
  const hold = await page.getByRole("heading", { name: /the hold/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(hold).toBeGreaterThan(0.7);

  await scrollToMakeProgress(page, 2.4 / 7);
  const smash = await page.getByRole("heading", { name: /the smash/i }).evaluate((el) =>
    Number(getComputedStyle(el.parentElement!).opacity),
  );
  expect(smash).toBeGreaterThan(0.7);
});

test("390x844 film scroll fps / long tasks", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(800); // let some film frames land
  const perf = await page.evaluate(async () => {
    const st = (window as unknown as { __makeST?: { start: number; end: number } }).__makeST;
    const lenis = (window as unknown as { __lenis?: { scrollTo: (y: number, o?: { immediate?: boolean }) => void } }).__lenis;
    if (!st || !lenis) return { fps: 0, longTasks: -1, frames: 0, elapsed: 0 };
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
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const from = st.start;
      const to = st.end;
      const step = (now: number) => {
        frames += 1;
        const u = Math.min(1, (now - start) / duration);
        const eased = u * u * (3 - 2 * u);
        lenis.scrollTo(from + (to - from) * eased, { immediate: true });
        if (u < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    const elapsed = performance.now() - t0;
    observer?.disconnect();
    return { fps: frames / (elapsed / 1000), longTasks, frames, elapsed };
  });
  mkdirSync(KEY, { recursive: true });
  writeFileSync(`${KEY}/perf.json`, JSON.stringify(perf, null, 2));
  expect(perf.fps).toBeGreaterThan(40);
});

test("key cinematic stills", async ({ page }, info) => {
  mkdirSync(KEY, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(700);

  if (info.project.name === "mobile") {
    await scrollToMakeProgress(page, 0.4 / 7);
    await page.screenshot({ path: `${KEY}/01-mobile-hold.png`, animations: "allow" });

    await scrollToMakeProgress(page, 2.45 / 7);
    await page.screenshot({ path: `${KEY}/02-mobile-smash.png`, animations: "allow" });

    await scrollToShowProgress(page, 0.08);
    await page.screenshot({ path: `${KEY}/03-mobile-lineup-smash.png`, animations: "allow" });
  }

  if (info.project.name === "tablet") {
    await scrollToMakeProgress(page, 4.4 / 7);
    await page.screenshot({ path: `${KEY}/04-tablet-melt.png`, animations: "allow" });
  }

  if (info.project.name === "desktop") {
    await scrollToMakeProgress(page, 6.35 / 7);
    await page.screenshot({ path: `${KEY}/05-desktop-plate.png`, animations: "allow" });
  }
});
