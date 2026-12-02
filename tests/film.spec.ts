import { test, expect, type Page } from "@playwright/test";

type W = {
  __makeReady?: () => boolean;
  __makePlaying?: () => boolean;
  __makeDone?: () => boolean;
  __plateHeld?: () => boolean;
  __makeDuration?: number;
  __filmStats?: () => { stalls: number; quality: number; ready: boolean };
  __filmSamples?: { t: number; h: string; lum: number }[];
};

async function startGesture(page: Page, touch: boolean) {
  const box = page.viewportSize()!;
  if (!touch) {
    await page.mouse.move(box.width / 2, box.height / 2);
    await page.mouse.wheel(0, 240);
    return;
  }
  const client = await page.context().newCDPSession(page);
  const pt = (y: number) => ({ id: 0, x: box.width / 2, y, radiusX: 2.5, radiusY: 2.5, force: 1 });
  const y1 = box.height * 0.72;
  const y2 = box.height * 0.28;
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [pt(y1)] });
  for (let i = 1; i <= 16; i++) {
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [pt(y1 + ((y2 - y1) * i) / 16)] });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("the AI-video film plays smoothly: no stuck frames, clean end on the plated burger", async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.goto("./");
  await page.locator(".hero__logo").waitFor({ state: "visible" });
  await page.waitForFunction(() => (window as unknown as W).__makeReady?.() === true, { timeout: 20_000 });

  // Sample the film canvas on every animation frame while the film runs.
  await page.evaluate(() => {
    const w = window as unknown as W;
    const cv = document.querySelector<HTMLCanvasElement>("[data-make-film]")!;
    const s = document.createElement("canvas");
    s.width = 12;
    s.height = 20;
    const c = s.getContext("2d", { willReadFrequently: true })!;
    const out: { t: number; h: string; lum: number }[] = [];
    w.__filmSamples = out;
    let t0 = 0;
    const tick = (now: number) => {
      if (w.__makePlaying?.()) {
        t0 ||= now;
        c.drawImage(cv, 0, 0, 12, 20);
        const d = c.getImageData(0, 0, 12, 20).data;
        let h = 0;
        let lum = 0;
        for (let i = 0; i < d.length; i += 4) {
          h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0;
          lum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        }
        out.push({ t: now - t0, h: String(h), lum: lum / (d.length / 4) });
      }
      if (!w.__plateHeld?.()) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  const rate = Number(process.env.FILM_CPU ?? 1);
  if (rate > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  }
  await startGesture(page, !!info.project.use.hasTouch);
  await page.waitForFunction(() => (window as unknown as W).__plateHeld?.() === true, { timeout: 15_000 });

  const r = await page.evaluate(() => {
    const w = window as unknown as W;
    const s = w.__filmSamples ?? [];
    let maxGap = 0;
    let last = 0;
    let changes = 0;
    for (let i = 1; i < s.length; i++) {
      if (s[i].h !== s[i - 1].h) {
        maxGap = Math.max(maxGap, s[i].t - last);
        last = s[i].t;
        changes++;
      }
    }
    const span = s.length ? s[s.length - 1].t : 0;
    const minLum = Math.min(...s.map((x) => x.lum));
    return { n: s.length, span, changes, maxGap, minLum, endLum: s[s.length - 1]?.lum ?? 0, stats: w.__filmStats?.() };
  });
  info.annotations.push({ type: "film", description: JSON.stringify(r) });
  console.log(`[film ${info.project.name}]`, JSON.stringify(r));

  expect(r.stats?.ready).toBe(true);
  expect(r.span).toBeGreaterThan(5200); // ~6.0 s of film
  expect(r.span).toBeLessThan(7500);
  expect(r.maxGap).toBeLessThan(150); // the picture changes at least every ~150 ms: nothing sticks
  expect(r.changes).toBeGreaterThan(Math.floor(r.span / 1000) * 18);
  expect(r.minLum).toBeGreaterThan(6); // never a black / blank frame
  expect(r.endLum).toBeGreaterThan(15);
  expect(r.stats?.stalls ?? 99).toBeLessThanOrEqual(6);

  // Ended on the plated burger: last caption up, lineup still waiting for the next swipe.
  await page.waitForTimeout(700);
  const end = await page.evaluate(() => {
    const copies = Array.from(document.querySelectorAll<HTMLElement>("[data-make] [data-copy]"));
    const last = copies[copies.length - 1];
    const lede = last?.querySelector<HTMLElement>(".lede");
    return {
      captionOpacity: last ? Number(getComputedStyle(last).opacity) : 0,
      ledeOpacity: lede ? Number(getComputedStyle(lede).opacity) : 0,
      chapter: (window as unknown as { __chapter?: () => string }).__chapter?.(),
    };
  });
  expect(end.chapter).toBe("make");
  expect(end.captionOpacity).toBeGreaterThan(0.9);
  expect(end.ledeOpacity).toBeGreaterThan(0.9);
});
