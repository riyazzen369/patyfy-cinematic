import { test, expect } from "@playwright/test";
import { mkdirSync, copyFileSync } from "node:fs";

const KEY9 = "/workspace/outputs/patyfy/key9";
const KEY10 = "/workspace/outputs/patyfy/key10";
const KEY11 = "/workspace/outputs/patyfy/key11";

type LineupAPI = {
  go: (i: number, immediate?: boolean) => void;
  index: number;
  count: number;
  busy: boolean;
};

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

test("a single android swipe autoplays the make and stops on the plated burger", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("android"), "real-touch checks are the android projects");
  test.setTimeout(60_000);
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await expect(page.getByText(/slide down to cook/i)).toBeVisible();
  await expect(page.locator(".make__progress")).toHaveCount(0);
  await page.waitForFunction(() => (window as unknown as { __makeReady?: () => boolean }).__makeReady?.() === true, { timeout: 10_000 });
  await page.waitForTimeout(200);

  const box = page.viewportSize()!;
  const x = box.width / 2;
  await swipe(page, x, box.height * 0.72, box.height * 0.28);
  await page.waitForFunction(() => (window as unknown as { __makePlaying?: () => boolean }).__makePlaying?.() === true, { timeout: 2_000 });
  const started = Date.now();
  const meta = await page.evaluate(() => {
    const w = window as unknown as { __makeDuration?: number; __makeFrames?: () => number };
    return { duration: w.__makeDuration ?? 0, frames: w.__makeFrames?.() ?? 0 };
  });
  expect(meta.frames).toBeGreaterThanOrEqual(8); // WebGL film = 8 key stills; 2D fallback = 37 baked frames
  expect(meta.frames).toBeLessThanOrEqual(40);
  expect(meta.duration).toBeGreaterThanOrEqual(4.5);
  expect(meta.duration).toBeLessThanOrEqual(9);
  await page.waitForFunction(() => {
    const w = window as unknown as { __plateHeld?: () => boolean; __makeDone?: () => boolean };
    return w.__plateHeld?.() === true || w.__makeDone?.() === true;
  }, { timeout: 10_000 });
  const elapsed = Date.now() - started;
  expect(elapsed).toBeLessThan(10_000);

  await page.waitForTimeout(80);
  const plateCopy = await page.evaluate(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    const last = copies[6];
    return last ? Number(getComputedStyle(last).opacity) : 0;
  });
  expect(plateCopy).toBeGreaterThan(0.7);
  await expect(page.getByRole("heading", { name: /double smash/i }).first()).toBeVisible();
  await expect(page.locator(".make__progress")).toHaveCount(0);

  const heldY = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => {
    const w = window as unknown as { __lenis?: { scrollTo: (y: number, o?: object) => void } };
    const y = window.scrollY + 2500;
    w.__lenis?.scrollTo(y, { immediate: true, force: true });
    window.scrollTo(0, y);
  });
  await page.waitForTimeout(350);
  const stillHeld = await page.evaluate(() => (window as unknown as { __plateHeld: () => boolean }).__plateHeld());
  const chapter = await page.evaluate(() => (window as unknown as { __chapter: () => string }).__chapter());
  const afterFling = await page.evaluate(() => window.scrollY);
  expect(stillHeld).toBe(true);
  expect(chapter).toBe("make");
  expect(Math.abs(afterFling - heldY)).toBeLessThan(12);

  await page.waitForTimeout(450);
  await swipe(page, x, box.height * 0.72, box.height * 0.22);
  await page.waitForFunction(() => (window as unknown as { __chapter: () => string }).__chapter() === "lineup", { timeout: 8_000 });
  await expect(page.getByText("01 / 06")).toBeVisible();
  await expect(page.getByRole("heading", { name: /double smash/i }).first()).toBeVisible();
});

test("key9: centred plate stop, mid-make, and two lineup bounce-drops", async ({ page }, info) => {
  test.skip(info.project.name !== "android-390", "key9 stills are the 390x844 phone frame");
  test.setTimeout(50_000);
  mkdirSync(KEY9, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    (window as unknown as { __seekMakeShot: (i: number, phase?: number) => void }).__seekMakeShot(2, 1);
  });
  await page.waitForFunction(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    return copies[2] ? Number(getComputedStyle(copies[2]).opacity) > 0.7 : false;
  }, { timeout: 5_000 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${KEY9}/02-centred-mid-make.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __holdPlate: () => void }).__holdPlate();
  });
  await page.waitForFunction(() => (window as unknown as { __plateHeld: () => boolean }).__plateHeld(), { timeout: 5_000 });
  await page.waitForTimeout(300);
  await expect(page.getByRole("heading", { name: /double smash/i }).first()).toBeVisible();
  await page.screenshot({ path: `${KEY9}/01-centred-plate-stop.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __enterLineup: (i?: number, imm?: boolean) => void }).__enterLineup(2, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /nashville chicken/i })).toBeVisible();
  await page.screenshot({ path: `${KEY9}/03-lineup-nashville.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __lineup: LineupAPI }).__lineup.go(3, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /^churros$/i })).toBeVisible();
  await page.screenshot({ path: `${KEY9}/04-lineup-churros.png`, animations: "allow" });
});

test("lineup swipe advances exactly one product and swipe back works", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("android"));
  test.setTimeout(40_000);
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.evaluate(() => {
    (window as unknown as { __enterLineup: (i?: number, imm?: boolean) => void }).__enterLineup(0, true);
  });
  await page.waitForTimeout(300);
  const count = await page.evaluate(() => (window as unknown as { __lineup: LineupAPI }).__lineup.count);
  expect(count).toBe(6);
  await expect(page.getByText("01 / 06")).toBeVisible();
  await expect(page.getByText(/^halal$/i)).toHaveCount(0);

  const box = page.viewportSize()!;
  const x = box.width / 2;
  await swipe(page, x, box.height * 0.7, box.height * 0.25);
  await page.waitForFunction(() => (window as unknown as { __lineup: LineupAPI }).__lineup.index === 1, { timeout: 8_000 });
  await page.waitForFunction(() => !(window as unknown as { __lineup: LineupAPI }).__lineup.busy, { timeout: 8_000 });
  await expect(page.getByText("02 / 06")).toBeVisible();

  await swipe(page, x, box.height * 0.25, box.height * 0.7);
  await page.waitForFunction(() => (window as unknown as { __lineup: LineupAPI }).__lineup.index === 0, { timeout: 8_000 });
  await page.waitForFunction(() => !(window as unknown as { __lineup: LineupAPI }).__lineup.busy, { timeout: 8_000 });
  await expect(page.getByText("01 / 06")).toBeVisible();
});

test("android context is a touch mobile device", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("android"));
  const meta = await page.evaluate(() => ({
    maxTouch: navigator.maxTouchPoints,
    ua: navigator.userAgent,
    dpr: window.devicePixelRatio,
  }));
  expect(meta.maxTouch).toBeGreaterThan(0);
  expect(meta.ua).toContain("Android");
  expect(meta.dpr).toBeGreaterThanOrEqual(2);
});

test("key10: hero, centred mid-make, plate stop, lineup, and visit", async ({ page }, info) => {
  test.skip(info.project.name !== "android-390", "key10 stills are the 390x844 phone frame");
  test.setTimeout(60_000);
  mkdirSync(KEY10, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(400);
  await expect(page.getByText(/slide down to cook/i)).toBeVisible();
  await page.screenshot({ path: `${KEY10}/01-hero-slide-down.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __seekMakeShot: (i: number, phase?: number) => void }).__seekMakeShot(2, 1);
  });
  await page.waitForFunction(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    return copies[2] ? Number(getComputedStyle(copies[2]).opacity) > 0.7 : false;
  }, { timeout: 5_000 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${KEY10}/02-centred-mid-make.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __holdPlate: () => void }).__holdPlate();
  });
  await page.waitForFunction(() => (window as unknown as { __plateHeld: () => boolean }).__plateHeld(), { timeout: 5_000 });
  await page.waitForTimeout(300);
  await expect(page.getByRole("heading", { name: /double smash/i }).first()).toBeVisible();
  await page.screenshot({ path: `${KEY10}/03-centred-plate-stop.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __enterLineup: (i?: number, imm?: boolean) => void }).__enterLineup(2, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /nashville chicken/i })).toBeVisible();
  await page.screenshot({ path: `${KEY10}/04-lineup-nashville.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __goVisit: () => void }).__goVisit();
  });
  await page.waitForTimeout(400);
  await expect(page.getByRole("heading", { name: /thillai nagar/i })).toBeVisible();
  await expect(page.getByText(/salai rd ext, trichy/i)).toBeVisible();
  await expect(page.getByText(/5 pm/i)).toBeVisible();
  await page.screenshot({ path: `${KEY10}/05-visit.png`, animations: "allow" });
});

test("key11: hero, two centred mid-make frames, plate stop, and lineup", async ({ page }, info) => {
  test.skip(info.project.name !== "android-390", "key11 stills are the 390x844 phone frame");
  test.setTimeout(60_000);
  mkdirSync(KEY11, { recursive: true });
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForTimeout(350);
  await expect(page.getByText(/slide down to cook/i)).toBeVisible();
  await page.screenshot({ path: `${KEY11}/01-hero-slide-down.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __seekMakeShot: (i: number, phase?: number) => void }).__seekMakeShot(2, 1);
  });
  await page.waitForFunction(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    return copies[2] ? Number(getComputedStyle(copies[2]).opacity) > 0.7 : false;
  }, { timeout: 5_000 });
  await page.waitForTimeout(200);
  await expect(page.getByRole("heading", { name: /the smash/i })).toBeVisible();
  await page.screenshot({ path: `${KEY11}/02-centred-smash.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __seekMakeShot: (i: number, phase?: number) => void }).__seekMakeShot(5, 1);
  });
  await page.waitForFunction(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    return copies[5] ? Number(getComputedStyle(copies[5]).opacity) > 0.7 : false;
  }, { timeout: 5_000 });
  await page.waitForTimeout(200);
  await expect(page.getByRole("heading", { name: /the stack/i })).toBeVisible();
  await page.screenshot({ path: `${KEY11}/03-centred-stack.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __holdPlate: () => void }).__holdPlate();
  });
  await page.waitForFunction(() => (window as unknown as { __plateHeld: () => boolean }).__plateHeld(), { timeout: 5_000 });
  await page.waitForTimeout(280);
  await expect(page.getByRole("heading", { name: /double smash/i }).first()).toBeVisible();
  await page.screenshot({ path: `${KEY11}/04-centred-plate-stop.png`, animations: "allow" });

  await page.evaluate(() => {
    (window as unknown as { __enterLineup: (i?: number, imm?: boolean) => void }).__enterLineup(2, false);
  });
  await page.waitForTimeout(2300);
  await expect(page.getByRole("heading", { name: /nashville chicken/i })).toBeVisible();
  await page.screenshot({ path: `${KEY11}/05-lineup-nashville.png`, animations: "allow" });
});
