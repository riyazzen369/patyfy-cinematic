import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key2";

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
  await page.waitForTimeout(450);
}

test("hero logo and making sequence scrub at 390x844", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "motion check is for the 390x844 phone frame");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });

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
  await page.waitForTimeout(450);
  const mid = await page.locator("[data-hero-logo]").evaluate((el) => {
    const s = getComputedStyle(el);
    const m = s.transform.match(/matrix\(([^)]+)\)/);
    const scale = m ? Number(m[1].split(",")[0]) : 1;
    return { opacity: Number(s.opacity), scale };
  });
  expect(mid.opacity).toBeGreaterThan(0.85);
  expect(mid.scale).toBeGreaterThan(0.92);

  // Mid hold (beat 0)
  await scrollToMakeProgress(page, 0.4 / 7);
  const first = await page.locator("[data-shot]").nth(0).evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(first).toBeGreaterThan(0.85);

  // Mid smash (beat 2)
  await scrollToMakeProgress(page, 2.4 / 7);
  const shots = await page.locator("[data-shot]").evaluateAll((els) =>
    els.map((el) => Number(getComputedStyle(el).opacity)),
  );
  expect(shots[2]).toBeGreaterThan(0.7);
  expect(shots[0]).toBeLessThan(0.3);
  const smashCopy = await page
    .getByRole("heading", { name: /the smash/i })
    .evaluate((el) => Number(getComputedStyle(el.parentElement!).opacity));
  expect(smashCopy).toBeGreaterThan(0.7);
});

test("key cinematic stills", async ({ page }, info) => {
  mkdirSync(KEY, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(300);

  if (info.project.name === "mobile") {
    await scrollToMakeProgress(page, 0.4 / 7);
    await page.screenshot({ path: `${KEY}/01-mobile-hold.png`, animations: "allow" });

    await scrollToMakeProgress(page, 2.4 / 7);
    await page.screenshot({ path: `${KEY}/02-mobile-smash.png`, animations: "allow" });

    await scrollToMakeProgress(page, 6.35 / 7);
    await page.screenshot({ path: `${KEY}/03-mobile-plate.png`, animations: "allow" });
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
