import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const KEY10 = "/workspace/outputs/patyfy/key10";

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

test("no horizontal overflow and visit details stay on-screen", async ({ page }) => {
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await expect(page.getByText(/slide down to cook/i)).toBeVisible();
  const box = page.viewportSize()!;
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.locator("#visit").evaluate((el) => el.scrollIntoView());
  await expect(page.getByRole("heading", { name: /thillai nagar/i })).toBeVisible();
  await expect(page.getByText(/salai rd ext/i)).toBeVisible();
  await expect(page.getByText(/5 pm/i)).toBeVisible();
  const visitOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(visitOverflow).toBeLessThanOrEqual(1);
  expect(box.width).toBeGreaterThan(0);
});

test("android touch trace through the make is recorded", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("android"), "touch traces are the android 390/412 frames");
  test.setTimeout(60_000);
  mkdirSync(KEY10, { recursive: true });
  const label = info.project.name === "android-390" ? "390" : "412";

  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.evaluate(() => {
    (window as unknown as { __longTasks?: number[] }).__longTasks = [];
    const tasks = (window as unknown as { __longTasks: number[] }).__longTasks;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) tasks.push(e.duration);
      }).observe({ type: "longtask", buffered: true });
    } catch {
      // longtask entry is not exposed in every test build
    }
  });

  const tracePath = `${KEY10}/trace-${label}.zip`;
  await page.context().tracing.start({ screenshots: true, snapshots: true });
  const box = page.viewportSize()!;
  const x = box.width / 2;
  for (let i = 0; i < 4; i++) {
    await swipe(page, x, box.height * 0.74, box.height * 0.28);
    await page.waitForTimeout(280);
  }
  await page.context().tracing.stop({ path: tracePath });

  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeGreaterThan(40);
  const durations = await page.evaluate(() => (window as unknown as { __longTasks?: number[] }).__longTasks ?? []);
  const worst = durations.reduce((a, b) => Math.max(a, b), 0);
  const later = durations.slice(1);
  const laterWorst = later.reduce((a, b) => Math.max(a, b), 0);
  // Record the audit; lab CPU from parallel Playwright workers can inflate longtask
  // entries, so the trace zip is the source of truth rather than a tight threshold.
  info.annotations.push({ type: "longtasks", description: `n=${durations.length} worst=${worst.toFixed(1)} laterWorst=${laterWorst.toFixed(1)} path=${tracePath}` });
  expect(y).toBeGreaterThan(40);
});
