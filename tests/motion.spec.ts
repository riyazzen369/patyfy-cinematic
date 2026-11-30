import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const KEY = "/workspace/outputs/patyfy/key";

async function scrollImmediate(page: import("@playwright/test").Page, y: number) {
  await page.evaluate((target) => {
    const lenis = (window as unknown as { __lenis?: { scrollTo: (y: number, o?: { immediate?: boolean }) => void } }).__lenis;
    if (lenis) lenis.scrollTo(target, { immediate: true });
    else window.scrollTo(0, target);
  }, y);
  await page.evaluate(() => {
    // flush one frame so ScrollTrigger reads the new position
    return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  await page.waitForTimeout(80);
}

test("hero logo scrubs transform and opacity while scrolling at 390x844", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "motion check is for the 390x844 phone frame");
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  // Mid-hero should bring the official mark to full opacity and near scale 1
  const midY = await page.evaluate(() => Math.round(window.innerHeight * 0.75));
  await scrollImmediate(page, midY);
  const mid = await page.locator("[data-hero-logo]").evaluate((el) => {
    const s = getComputedStyle(el);
    const m = s.transform.match(/matrix\(([^)]+)\)/);
    const scale = m ? Number(m[1].split(",")[0]) : 1;
    return { opacity: Number(s.opacity), scale };
  });
  expect(mid.opacity).toBeGreaterThan(0.85);
  expect(mid.scale).toBeGreaterThan(0.92);
  expect(mid.scale).toBeLessThan(1.12);

  // Late in the hero pin, the logo should fade as the next scene approaches
  const lateY = await page.evaluate(() => Math.round(window.innerHeight * 1.9));
  await scrollImmediate(page, lateY);
  const late = await page.locator("[data-hero-logo]").evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(late).toBeLessThan(0.5);
});

test("key cinematic stills", async ({ page }, info) => {
  mkdirSync(KEY, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(250);

  if (info.project.name === "mobile") {
    const midY = await page.evaluate(() => Math.round(window.innerHeight * 0.75));
    await scrollImmediate(page, midY);
    await page.screenshot({ path: `${KEY}/01-mobile-hero.png`, animations: "allow" });

    const smashTop = await page.locator("#smash").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await scrollImmediate(page, Math.round(smashTop + 80));
    await page.screenshot({ path: `${KEY}/02-mobile-smash.png`, animations: "allow" });

    const miloTop = await page.locator("#milo").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await scrollImmediate(page, Math.round(miloTop + 40));
    await page.screenshot({ path: `${KEY}/03-mobile-milo.png`, animations: "allow" });
  }

  if (info.project.name === "tablet") {
    const friesTop = await page.locator("#fries").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await scrollImmediate(page, Math.round(friesTop + 60));
    await page.screenshot({ path: `${KEY}/04-tablet-fries.png`, animations: "allow" });
  }

  if (info.project.name === "desktop") {
    const smashTop = await page.locator("#smash").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await scrollImmediate(page, Math.round(smashTop + 80));
    await page.screenshot({ path: `${KEY}/05-desktop-smash.png`, animations: "allow" });
  }
});
