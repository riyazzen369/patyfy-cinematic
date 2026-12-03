import "./styles.css";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FilmGL, FILM_SECONDS, KEY_FRAMES, KEY_STARTS, CAPTION_STARTS, TRANSITION } from "./filmgl";

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Fallback-only images (masters, DOM smoke) ship as data-src so they cost nothing at load. */
function hydrateLazy(root: ParentNode) {
  root.querySelectorAll<HTMLElement>("[data-src],[data-srcset]").forEach((el) => {
    const ss = el.getAttribute("data-srcset");
    if (ss) { el.setAttribute("srcset", ss); el.removeAttribute("data-srcset"); }
    const sr = el.getAttribute("data-src");
    if (sr) { el.setAttribute("src", sr); el.removeAttribute("data-src"); }
  });
}

const menuBtn = document.querySelector<HTMLButtonElement>("[data-menu-btn]");
const mobileNav = document.querySelector<HTMLElement>("[data-mobile-nav]");

function closeMenu() {
  if (!menuBtn || !mobileNav) return;
  menuBtn.setAttribute("aria-expanded", "false");
  mobileNav.hidden = true;
  document.body.style.overflow = "";
}
function toggleMenu() {
  if (!menuBtn || !mobileNav) return;
  const open = menuBtn.getAttribute("aria-expanded") === "true";
  menuBtn.setAttribute("aria-expanded", String(!open));
  mobileNav.hidden = open;
  document.body.style.overflow = open ? "" : "hidden";
}
menuBtn?.addEventListener("click", toggleMenu);
mobileNav?.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMenu));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenu();
});

/** Backing-store size in device pixels; drawing stays in CSS pixels. */
function sizeCanvas(canvas: HTMLCanvasElement, cssW: number, cssH: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return dpr;
}

function seedEmbers(root: HTMLElement, className = "make__ember") {
  const count = window.innerWidth < 768 ? 12 : 18;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    el.className = className;
    el.style.left = `${8 + Math.random() * 84}%`;
    el.style.setProperty("--drift", `${(Math.random() * 40 - 20).toFixed(1)}px`);
    el.style.animationDelay = `${(Math.random() * 4.6).toFixed(2)}s`;
    el.style.animationDuration = `${4.2 + Math.random() * 2.4}s`;
    el.style.width = el.style.height = `${2 + Math.round(Math.random() * 2)}px`;
    frag.appendChild(el);
  }
  root.appendChild(frag);
}

class MoodFX {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  smoke: ImageBitmap[] = [];
  steam: ImageBitmap[] = [];
  time = 0;
  active = false;
  cssW = 540;
  cssH = 968;
  dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true })!;
    const desktop = window.innerWidth >= 768;
    // Soft smoke needs no resolution: a small backing store keeps each frame cheap on phones.
    this.cssW = desktop ? 360 : 270;
    this.cssH = desktop ? 645 : 484;
    this.dpr = 1;
    sizeCanvas(canvas, this.cssW, this.cssH);
    canvas.width = this.cssW;
    canvas.height = this.cssH;
  }

  async preload() {
    const loadSeq = (dir: string, n: number) =>
      Promise.all(
        Array.from({ length: n }, async (_, i) => {
          // Decode + downscale off the main thread; drawing an ImageBitmap is then almost free.
          const res = await fetch(`./images/overlays/${dir}/${String(i).padStart(2, "0")}.webp`);
          const blob = await res.blob();
          return createImageBitmap(blob, { resizeWidth: 360, resizeQuality: "low" });
        }),
      );
    const [smoke, steam] = await Promise.all([loadSeq("smoke-seq", 10), loadSeq("steam-seq", 10)]);
    this.smoke = smoke;
    this.steam = steam;
  }

  frame = 0;
  tick(dt: number) {
    if (!this.active) return;
    this.time += dt;
  }

  draw() {
    // ~30 fps is plenty for slow smoke, and skipping alternate frames halves the main-thread cost.
    if (this.frame++ % 3 !== 0) return;
    const w = this.cssW,
      h = this.cssH;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.active || !this.smoke.length) return;
    const t = this.time;
    const drawLayer = (
      seq: ImageBitmap[],
      x: number,
      y: number,
      scale: number,
      alpha: number,
      shift: number,
    ) => {
      const img = seq[Math.floor((t * 7 + shift) % seq.length)];
      if (!img || alpha < 0.02) return;
      ctx.globalAlpha = alpha;
      const dw = w * scale;
      const dh = (img.height / img.width) * dw;
      ctx.drawImage(img, x - dw / 2, y - dh * 0.7, dw, dh);
    };
    const driftX = Math.sin(t * 0.18) * w * 0.05;
    const rise = (t * 22) % (h * 0.3);
    drawLayer(this.smoke, w * 0.5 + driftX, h * 0.68 - rise * 0.3, 1.7, 0.72, 0);
    drawLayer(this.smoke, w * 0.36 - driftX * 0.5, h * 0.8 - rise * 0.2, 1.45, 0.55, 4);
    if (this.steam.length) {
      drawLayer(this.steam, w * 0.54 + driftX * 0.3, h * 0.58 - rise * 0.6, 1.3, 0.55, 2);
      drawLayer(this.steam, w * 0.42 - driftX, h * 0.68 - rise * 0.45, 1.15, 0.42, 6);
    }
    ctx.globalAlpha = 1;
  }
}

type LineupAPI = {
  go: (i: number, immediate?: boolean) => void;
  index: number;
  count: number;
  busy: boolean;
};

type Chapter = "hero" | "mood" | "make" | "lineup" | "rest";

if (reduced) {
  document.documentElement.classList.add("is-reduced");
  hydrateLazy(document);
  const items = Array.from(document.querySelectorAll<HTMLElement>("[data-drop]"));
  const api: LineupAPI = {
    go: () => undefined,
    index: 0,
    count: items.length,
    busy: false,
  };
  const win = window as Window & { __lineup?: LineupAPI; __chapter?: () => Chapter };
  win.__lineup = api;
  win.__chapter = () => "hero";
} else {
  initMotion();
}

function initMotion() {
  const touchy = window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  const lenis = new Lenis({
    lerp: touchy ? 0.1 : 0.08,
    syncTouch: touchy,
    syncTouchLerp: 0.12,
    touchInertiaExponent: 1.25,
    touchMultiplier: touchy ? 1.4 : 1,
    smoothWheel: true,
    wheelMultiplier: 1.05,
    autoRaf: false,
    anchors: true,
  });

  lenis.on("scroll", ScrollTrigger.update);

  const hero = document.querySelector<HTMLElement>("[data-hero]");
  const moodCanvas = hero?.querySelector<HTMLCanvasElement>("[data-hero-fx]");
  let moodFx: MoodFX | null = null;
  if (moodCanvas) {
    moodFx = new MoodFX(moodCanvas);
    const bootMood = () => { void moodFx?.preload(); };
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const later = () => setTimeout(() => (ric ? ric(bootMood, { timeout: 4000 }) : bootMood()), 3500);
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
  }
  const heroEmbers = hero?.querySelector<HTMLElement>("[data-hero-embers]");
  if (heroEmbers) seedEmbers(heroEmbers, "hero__ember");

  let lastTick = 0;
  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
    const dt = lastTick ? Math.min(0.05, time - lastTick) : 0.016;
    lastTick = time;
    if (moodFx) {
      moodFx.tick(dt);
      moodFx.draw();
    }
  });
  gsap.ticker.lagSmoothing(0);

  let heroST: ScrollTrigger | undefined;
  const make = document.querySelector<HTMLElement>("[data-make]");

  // One-viewport intro: logo stays put. A single gesture starts the make.
  if (hero) {
    const logo = hero.querySelector("[data-hero-logo]");
    const kicker = hero.querySelector("[data-hero-kicker]");
    const scrollCue = hero.querySelector("[data-hero-scroll]");
    const moodEl = hero.querySelector<HTMLElement>("[data-hero-mood]");
    gsap.set(logo, { scale: 1, opacity: 1 });
    gsap.set([kicker, scrollCue], { opacity: 1, y: 0 });
    if (moodEl) {
      gsap.set(moodEl, { opacity: 0.55 });
      hero.classList.add("is-mood");
      if (moodFx) {
        moodFx.active = true;
        // Stop painting smoke the moment the hero leaves the screen.
        new IntersectionObserver(([e]) => { if (moodFx) moodFx.active = e.isIntersecting; }).observe(hero);
      }
    }
  }

  // 37 baked frames exist for the plain-2D fallback; the WebGL film uses only the 8 key stills (KEY_FRAMES).
  // The raw-ball still (f_08–f_13) sits inside the Drop beat, just before the press.
  const FILM_COUNT = 37;
  const FILM_DURATION = FILM_SECONDS;
  const playDuration = FILM_DURATION;
  // 2D fallback: film time -> baked frame, piecewise through the key stills.
  const KEY_TIME_FRAMES: Array<[number, number]> = [...KEY_STARTS.map((st, k): [number, number] => [st, KEY_FRAMES[k]]), [FILM_SECONDS, FILM_COUNT - 1]];
  function timeToFrame(t: number) {
    for (let k = 0; k < KEY_TIME_FRAMES.length - 1; k++) {
      const [t0, f0] = KEY_TIME_FRAMES[k];
      const [t1, f1] = KEY_TIME_FRAMES[k + 1];
      if (t <= t1) return f0 + (f1 - f0) * Math.max(0, (t - t0) / (t1 - t0));
    }
    return FILM_COUNT - 1;
  }
  const shots = make ? Array.from(make.querySelectorAll<HTMLElement>("[data-shot]")) : [];
  const copies = make ? Array.from(make.querySelectorAll<HTMLElement>("[data-copy]")) : [];
  const smoke = make?.querySelector<HTMLElement>("[data-make-smoke], .make__smoke") ?? null;
  const kbs = shots.map((s) => s.querySelector<HTMLElement>(".make__kb") ?? s);
  const smokeLevels = [0.14, 0.2, 0.3, 0.34, 0.26, 0.16, 0.08];

  let makeTl: gsap.core.Timeline | null = null;
  let makePlaying = false;
  let makeDone = false;
  let makeReady = false;
  let makeProgress = 0;
  let preloadPromise: Promise<void> = Promise.resolve();
  let ensurePreload: () => Promise<void> = () => preloadPromise;

  const filmCanvas = make?.querySelector<HTMLCanvasElement>("[data-make-film]") ?? null;
  // Prefer the real-time WebGL renderer (camera, parallax, steam, sparks); fall back to plain 2D.
  const filmGL = filmCanvas ? FilmGL.create(filmCanvas) : null;
  const filmCtx = filmCanvas && !filmGL ? filmCanvas.getContext("2d", { alpha: false }) : null;
  if (filmGL) make?.classList.add("is-gl"); // the GL film draws its own steam; hide the DOM smoke layers
  let filmBitmaps: ImageBitmap[] = [];

  function filmWidth() {
    if (filmGL) return 1080; // eight key stills only: sharp, and still under 1 MB in total
    const need = Math.min(window.devicePixelRatio || 1, 2) * Math.max(window.innerWidth, 360);
    return need >= 960 ? 1080 : 720;
  }

  function canAvif(): Promise<boolean> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = "./images/make/seq/f_00-720.avif";
    });
  }

  // Canvas size is cached (no per-frame layout reads) and scaled down if the GPU cannot keep up.
  let filmCssW = 0;
  let filmCssH = 0;
  let filmQuality = 1;
  if (filmCanvas && typeof ResizeObserver !== "undefined") {
    new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) {
        filmCssW = r.width;
        filmCssH = r.height;
      }
    }).observe(filmCanvas);
  }
  let lastLiveTs = 0;
  let frameEma = 16.7;
  let slowFrames = 0;
  function adaptQuality() {
    const now = performance.now();
    if (lastLiveTs) {
      const d = now - lastLiveTs;
      if (d < 100) frameEma = frameEma * 0.9 + d * 0.1;
    }
    lastLiveTs = now;
    if (frameEma > 26 && filmQuality > 0.55) {
      if (++slowFrames >= 20) {
        filmQuality = Math.max(0.55, filmQuality * 0.82);
        slowFrames = 0;
        frameEma = 16.7;
      }
    } else slowFrames = 0;
  }

  function sizeFilmCanvas() {
    if (!filmCanvas) return { w: 0, h: 0, dpr: 1 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * filmQuality;
    const cssW = filmCssW || filmCanvas.clientWidth || window.innerWidth;
    const cssH = filmCssH || filmCanvas.clientHeight || window.innerHeight;
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (filmCanvas.width !== w || filmCanvas.height !== h) {
      filmCanvas.width = w;
      filmCanvas.height = h;
    }
    return { w, h, dpr };
  }

  function coverDraw(bmp: ImageBitmap, alpha: number, scale: number) {
    if (!filmCtx || alpha <= 0) return;
    const w = filmCanvas!.width;
    const h = filmCanvas!.height;
    const r = Math.max(w / bmp.width, h / bmp.height) * scale;
    const dw = bmp.width * r;
    const dh = bmp.height * r;
    const x = (w - dw) * 0.5;
    const y = (h - dh) * 0.48;
    filmCtx.imageSmoothingEnabled = true;
    // Only pay for high-quality filtering when a frame is really downscaled (1080 frames on small canvases).
    filmCtx.imageSmoothingQuality = r < 0.75 ? "high" : "low";
    filmCtx.globalAlpha = alpha;
    filmCtx.drawImage(bmp, x, y, dw, dh);
  }

  function renderFilm(p: number, live = false) {
    if (!filmCanvas || filmBitmaps.length === 0) return;
    if (filmGL) {
      sizeFilmCanvas();
      if (live) adaptQuality();
      filmGL.draw({ t: p * FILM_DURATION, live }, Math.min(window.devicePixelRatio || 1, 2) * filmQuality);
      return;
    }
    if (!filmCtx) return;
    sizeFilmCanvas();
    const n = filmBitmaps.length;
    const f = Math.min(n - 1, Math.max(0, timeToFrame(p * FILM_DURATION)));
    const i = Math.min(n - 1, Math.floor(f));
    const blend = f - i; // linear crossfade between neighbouring baked frames
    // One unbroken push-in across the whole make; ease back slightly as the plate lands.
    const scale = p >= 0.92 ? 1.07 - (p - 0.92) * (0.04 / 0.08) : 1.02 + 0.05 * p;
    filmCtx.setTransform(1, 0, 0, 1, 0, 0);
    filmCtx.globalAlpha = 1;
    filmCtx.fillStyle = "#000";
    filmCtx.fillRect(0, 0, filmCanvas.width, filmCanvas.height);
    coverDraw(filmBitmaps[i], 1, scale);
    if (i + 1 < n && blend > 0.002) coverDraw(filmBitmaps[i + 1], blend, scale);
    filmCtx.globalAlpha = 1;
  }

  function captionTimeline(tl: gsap.core.Timeline) {
    const n = Math.max(copies.length, 1);
    copies.forEach((copy, i) => {
      const start = CAPTION_STARTS[i] ?? 0;
      const next = i < n - 1 ? (CAPTION_STARTS[i + 1] ?? FILM_DURATION) : FILM_DURATION;
      const fade = 0.28;
      if (i === 0) {
        tl.set(copy, { opacity: 1, y: 0 }, 0);
      } else {
        // The new caption starts only once the previous one has gone: no overlapping text.
        tl.fromTo(copy, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: fade, ease: "power2.out" }, start);
      }
      if (i < n - 1) {
        tl.to(copy, { opacity: 0, y: -8, duration: fade, ease: "power2.in" }, Math.max(0, next - fade));
      }
    });
  }

  function warmShot(i: number) {
    if (i < 0 || i >= shots.length) return;
    const img = shots[i].querySelector("img");
    if (img && img.loading === "lazy") img.loading = "eager";
  }

  function markLiveShots(idx: number) {
    shots.forEach((shot, i) => {
      const live = Math.abs(i - idx) <= 1;
      shot.classList.toggle("is-animating", live);
      shot.querySelector(".make__kb")?.classList.toggle("is-animating", live);
    });
  }

  function resetVisuals(showFirst = true) {
    makeTl?.kill();
    makeTl = null;
    makeProgress = 0;
    make?.classList.remove("is-filming");
    gsap.set(shots, { opacity: 0, y: 0, zIndex: 0 });
    gsap.set(copies, { opacity: 0, y: 18 });
    kbs.forEach((kb) => gsap.set(kb, { scale: 1, x: 0, y: 0 }));
    if (showFirst && shots[0]) {
      gsap.set(shots[0], { opacity: 1, y: 0, zIndex: 1 });
      if (copies[0]) gsap.set(copies[0], { opacity: 1, y: 0 });
    }
    if (smoke) gsap.set(smoke, { opacity: smokeLevels[0] ?? 0.14, x: 0, y: 0 });
    markLiveShots(0);
    filmGL?.reset();
    if (filmBitmaps.length) renderFilm(0);
  }

  async function loadFilmBitmap(src: string): Promise<ImageBitmap | null> {
    // fetch -> createImageBitmap decodes off the main thread (no jank while the page is live).
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(src);
      const blob = await res.blob();
      return await createImageBitmap(blob, { colorSpaceConversion: "none" });
    } catch {
      /* fall back to an <img> decode */
    }
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = src;
      await img.decode();
      return await createImageBitmap(img);
    } catch {
      return null;
    }
  }

  // Draw every bitmap once off-screen so each texture is uploaded to the GPU now,
  // not the first time it appears mid-play (that first draw is what caused hitches).
  async function warmFilmBitmaps(bitmaps: ImageBitmap[]) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(window.innerWidth * dpr));
    c.height = Math.max(1, Math.round(window.innerHeight * dpr));
    const ctx = c.getContext("2d", { alpha: false });
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    const deadline = performance.now() + 4000;
    for (let i = 0; i < bitmaps.length; i += 3) {
      for (const b of bitmaps.slice(i, i + 3)) ctx.drawImage(b, 0, 0, c.width, c.height);
      ctx.getImageData(0, 0, 1, 1); // force the GPU work to actually flush
      if (performance.now() > deadline) break;
      await new Promise<void>((r) => setTimeout(r, 0));
    }
  }

  async function decodeShots() {
    const ext = (await canAvif()) ? "avif" : "webp";
    if (filmGL) {
      // WebGL film: only the eight key stills; the camera move is drawn live, not baked.
      const keys = await Promise.all(
        KEY_FRAMES.map((i) => loadFilmBitmap(`./images/make/seq/f_${String(i).padStart(2, "0")}-1080.${ext}`)),
      );
      if (keys.every((k): k is ImageBitmap => !!k)) {
        filmBitmaps = keys;
        await filmGL.setKeysAsync(keys); // uploaded to the GPU now (one texture per task), so nothing uploads during play
        makeReady = true;
        renderFilm(0);
        return;
      }
    }
    const w = filmWidth();
    const loaded = filmGL
      ? []
      : await Promise.all(
          Array.from({ length: FILM_COUNT }, (_, i) =>
            loadFilmBitmap(`./images/make/seq/f_${String(i).padStart(2, "0")}-${w}.${ext}`),
          ),
        );
    filmBitmaps = loaded.filter((b): b is ImageBitmap => !!b);
    if (!filmGL) await warmFilmBitmaps(filmBitmaps);
    // Also warm the seven masters used for reduced-motion / fallback seeks.
    const imgs = shots
      .map((s) => s.querySelector("img"))
      .filter((img): img is HTMLImageElement => !!img);
    await Promise.all(
      imgs.map(async (img) => {
        img.decoding = "async";
        img.loading = "eager";
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
        }
        try {
          if (typeof img.decode === "function") await img.decode();
        } catch {
          /* paint anyway */
        }
      }),
    );
    makeReady = filmBitmaps.length >= Math.min(8, FILM_COUNT) || imgs.length > 0;
    if (filmBitmaps.length) renderFilm(0);
  }

  if (make) {
    const embers = make.querySelector<HTMLElement>("[data-embers]");
    if (embers) seedEmbers(embers);
    if (filmGL) {
      // GL film draws from its own key stills; masters/DOM smoke are never fetched.
    } else {
      hydrateLazy(make);
      shots.forEach((_, i) => warmShot(i));
    }
    resetVisuals(true);
    // Start fetching the film after the page is loaded and idle (or on first touch), so the
    // logo (LCP) and main thread are never contending with ~1 MB of stills + GPU uploads.
    let preloadStarted = false;
    ensurePreload = () => {
      if (!preloadStarted) {
        preloadStarted = true;
        preloadPromise = decodeShots();
      }
      return preloadPromise;
    };
    const kick = () => {
      void ensurePreload().then(() => hydrateLazy(document));
    };
    const arm = () => setTimeout(kick, 6000);
    if (document.readyState === "complete") arm();
    else window.addEventListener("load", arm, { once: true });
    ["pointerdown", "touchstart", "wheel", "keydown"].forEach((ev) =>
      window.addEventListener(ev, kick, { once: true, passive: true }),
    );
  }

  function buildMakeTimeline() {
    const tl = gsap.timeline({
      paused: true,
      onUpdate: () => {
        const t = tl.time();
        const p = playDuration ? Math.min(1, t / playDuration) : 1;
        makeProgress = p;
        make?.classList.add("is-filming");
        renderFilm(p, true);
      },
    });
    tl.to({}, { duration: playDuration, ease: "none" }, 0);
    captionTimeline(tl);
    if (smoke) {
      tl.fromTo(
        smoke,
        { opacity: 0.14, x: 0, y: 0 },
        { opacity: 0.34, x: 8, y: -22, duration: playDuration * 0.42, ease: "sine.inOut" },
        0,
      );
      tl.to(smoke, { opacity: 0.08, x: 14, y: -40, duration: playDuration * 0.58, ease: "sine.inOut" }, playDuration * 0.42);
    }
    return tl;
  }

  function showMakeShot(index: number) {
    const i = Math.max(0, Math.min(Math.max(shots.length, 1) - 1, index));
    makeTl?.kill();
    makeTl = null;
    makePlaying = false;
    // Seek to a settled moment inside the beat (past its transition), never mid-dissolve.
    const p = i >= (shots.length - 1) ? 1 : Math.min(1, ((CAPTION_STARTS[i] ?? 0) + TRANSITION / 2 + 0.02) / FILM_DURATION);
    makeProgress = p;
    if (filmBitmaps.length) {
      make?.classList.add("is-filming");
      renderFilm(p);
    } else {
      make?.classList.remove("is-filming");
      shots.forEach((shot, s) => {
        gsap.set(shot, { opacity: s === i ? 1 : 0, y: 0, zIndex: s === i ? 2 : 0 });
      });
    }
    copies.forEach((copy, s) => {
      gsap.set(copy, { opacity: s === i ? 1 : 0, y: 0 });
    });
    kbs.forEach((kb) => gsap.set(kb, { scale: 1, x: 0, y: 0 }));
    if (smoke) gsap.set(smoke, { opacity: smokeLevels[i] ?? 0.1, x: 0, y: 0 });
    markLiveShots(i);
    if (i === shots.length - 1) {
      makeDone = true;
      makeProgress = 1;
      if (filmBitmaps.length) renderFilm(1);
    }
  }

  const showcase = document.querySelector<HTMLElement>("[data-showcase]");
  const items = Array.from(document.querySelectorAll<HTMLElement>("[data-drop]"));
  const pager = document.querySelector<HTMLElement>("[data-pager]");
  const countEl = document.querySelector<HTMLElement>("[data-count]");
  const dotsWrap = document.querySelector<HTMLElement>("[data-dots]");
  const story = document.querySelector<HTMLElement>("#story");

  let lineupIndex = 0;
  let shownLineup = false;
  let plateHeld = false;
  let plateArmed = false;
  let plateReleased = false;
  let gateCoolUntil = 0;
  let mode: Chapter | "scroll" = "scroll";
  let cooldown = false;

  const apiLineup: LineupAPI = {
    go: (i, immediate = false) => enterLineup(i, immediate),
    index: 0,
    count: items.length,
    busy: false,
  };

  let bounceTl: gsap.core.Timeline | null = null;

  function pulse(ms = 420) {
    cooldown = true;
    window.setTimeout(() => {
      cooldown = false;
    }, ms);
  }

  let makeAnchorY = 0;
  function captureMakeAnchor() {
    if (!make || make.classList.contains("is-active")) return;
    makeAnchorY = Math.round(make.offsetTop);
  }
  function plateY() {
    if (makeAnchorY) return makeAnchorY;
    if (!make) return 0;
    return Math.round(make.offsetTop || (hero?.offsetHeight ?? window.innerHeight));
  }

  let snappingPlate = false;
  function snapPlate() {
    if (snappingPlate || !make) return;
    const y = plateY();
    if (Math.abs((window.scrollY || 0) - y) < 2) return;
    snappingPlate = true;
    lenis.scrollTo(y, { immediate: true, force: true });
    window.scrollTo(0, y);
    ScrollTrigger.update();
    snappingPlate = false;
  }

  function setPlateHold(on: boolean) {
    document.documentElement.classList.toggle("is-plate-hold", on);
    make?.classList.toggle("is-held", on);
    if (on) lenis.stop();
    else if (mode !== "lineup") lenis.start();
  }

  function setLocked(on: boolean) {
    document.documentElement.classList.toggle("is-locked", on);
    if (on) lenis.stop();
    else if (!plateHeld) lenis.start();
  }

  function setStage(el: HTMLElement | null) {
    [hero, make, showcase].forEach((s) => s?.classList.toggle("is-active", s === el));
  }

  function scrollToEl(el: HTMLElement | null) {
    if (!el) return;
    const y = Math.round(el.getBoundingClientRect().top + window.scrollY);
    window.scrollTo(0, y);
  }

  function finishMake() {
    makePlaying = false;
    makeDone = true;
    makeProgress = 1;
    make?.classList.remove("is-playing");
    showMakeShot(shots.length - 1);
    holdPlate();
  }

  // While resting on the plate keep the steam and shimmer alive (WebGL only).
  let ambientRaf = 0;
  let debugFilmP: number | null = null; // set by the __filmAt debug hook only
  function ambientLoop() {
    ambientRaf = 0;
    if (!filmGL || !plateHeld || mode !== "make") return;
    if (!document.hidden) renderFilm(debugFilmP ?? 1, true);
    ambientRaf = requestAnimationFrame(ambientLoop);
  }
  function startAmbient() {
    if (filmGL && !ambientRaf) ambientRaf = requestAnimationFrame(ambientLoop);
  }

  function holdPlate() {
    if (mode === "lineup") return;
    if (performance.now() < gateCoolUntil) return;
    const already = plateHeld;
    makePlaying = false;
    makeDone = true;
    makeProgress = 1;
    plateHeld = true;
    plateReleased = false;
    mode = "make";
    make?.classList.remove("is-playing");
    showMakeShot(shots.length - 1);
    captureMakeAnchor();
    setStage(make);
    setLocked(true);
    snapPlate();
    setPlateHold(true);
    startAmbient();
    if (!already) {
      plateArmed = false;
      window.setTimeout(() => {
        if (plateHeld && mode !== "lineup") plateArmed = true;
      }, 400);
    }
  }

  function resetMake() {
    makeTl?.kill();
    makeTl = null;
    makePlaying = false;
    makeDone = false;
    makeProgress = 0;
    plateHeld = false;
    plateArmed = false;
    plateReleased = false;
    make?.classList.remove("is-playing", "is-filming");
    resetVisuals(true);
  }

  function returnToHero() {
    resetMake();
    mode = "scroll";
    setPlateHold(false);
    setLocked(false);
    setStage(null);
    gateCoolUntil = performance.now() + 280;
    lenis.start();
    lenis.scrollTo(0, { immediate: true, force: true });
    window.scrollTo(0, 0);
  }

  function releasePlateBack() {
    if (!plateHeld && !makeDone) return;
    pulse();
    returnToHero();
  }

  async function startMake() {
    if (makePlaying || mode === "lineup" || mode === "rest" || plateReleased) return;
    if (makeDone || plateHeld) return;
    makePlaying = true;
    lastLiveTs = 0;
    makeDone = false;
    plateReleased = false;
    plateHeld = false;
    plateArmed = false;
    mode = "make";
    // sticky -> fixed moves the pin in layout; bridge it with a one-frame transform so the
    // switch is not reported as a layout shift (CLS) while looking identical.
    const pin = make?.querySelector<HTMLElement>(".make__pin") ?? null;
    const topBefore = pin ? pin.getBoundingClientRect().top : 0;
    make?.classList.add("is-playing");
    captureMakeAnchor();
    setStage(make);
    setLocked(true);
    setPlateHold(true);
    snapPlate();
    if (pin) {
      const d = topBefore - pin.getBoundingClientRect().top;
      if (Math.abs(d) > 1) {
        pin.style.transform = `translate3d(0,${d}px,0)`;
        requestAnimationFrame(() => { pin.style.transform = ""; });
      }
    }
    if (!makeReady) await ensurePreload();
    if (!makePlaying || mode !== "make") return;
    resetVisuals(true);
    make?.classList.add("is-playing", "is-filming");
    renderFilm(0);
    renderFilm(0); // second pass after the canvas is laid out, so it never shows a blank frame
    makeTl = buildMakeTimeline();
    makeTl.eventCallback("onComplete", finishMake);
    makeTl.play(0);
  }

  // Double Smash layers, bottom to top, as [top, bottom] rows of the 816px-tall cutout.
  const STACK_BANDS: Array<[number, number]> = [
    [610, 816], // bottom bun
    [545, 615], // patty
    [490, 550], // cheese
    [415, 495], // patty
    [370, 420], // cheese
    [295, 375], // onions + sauce
    [0, 300], // top bun
  ];
  const STACK_H = 816;

  /** Builds the layer slices over the burger photo; false if the image is not ready. */
  function buildStack(el: HTMLElement): HTMLElement[] | false {
    const img = el.querySelector<HTMLImageElement>(".drop__img");
    if (!img || !img.complete || !img.naturalWidth || !img.currentSrc) return false;
    el.querySelector(".drop__stack")?.remove();
    const box = document.createElement("div");
    box.className = "drop__stack";
    box.setAttribute("aria-hidden", "true");
    box.style.cssText = `left:${img.offsetLeft}px;top:${img.offsetTop}px;width:${img.offsetWidth}px;height:${img.offsetHeight}px`;
    const layers = STACK_BANDS.map(([t, b], i) => {
      const d = document.createElement("div");
      d.className = "drop__layer";
      d.style.backgroundImage = `url("${img.currentSrc}")`;
      const bottom = i === 0 ? b : b + 10; // a little overlap onto the layer below hides the seam
      d.style.clipPath = `inset(${(t / STACK_H) * 100}% 0 ${100 - (Math.min(bottom, STACK_H) / STACK_H) * 100}% 0)`;
      d.style.zIndex = String(i + 1);
      box.appendChild(d);
      return d;
    });
    el.appendChild(box);
    el.classList.add("is-stacked");
    return layers;
  }

  /** Burger preview: bun, patty, cheese, patty, cheese, onions, bun drop in and stack. */
  function stackIn(el: HTMLElement, onDone?: () => void): boolean {
    const layers = buildStack(el);
    if (!layers) return false;
    const box = el.querySelector<HTMLElement>(".drop__stack")!;
    const shadow = el.querySelector<HTMLElement>(".drop__shadow");
    const copy = el.querySelector<HTMLElement>(".drop__copy");
    el.classList.add("is-animating");
    shadow?.classList.add("is-animating");
    gsap.set(el, { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, zIndex: 2 });
    gsap.set(layers, { y: -window.innerHeight * 0.6, opacity: 0, rotation: (i: number) => (i % 2 ? 4 : -4) });
    gsap.set(box, { y: 0 });
    if (copy) gsap.set(copy, { opacity: 0, y: 14 });
    if (shadow) gsap.set(shadow, { opacity: 0, scaleX: 0.3 });
    const tl = gsap.timeline({
      onComplete: () => {
        el.classList.remove("is-animating");
        shadow?.classList.remove("is-animating");
        onDone?.();
      },
    });
    bounceTl = tl;
    const gap = 0.2;
    layers.forEach((layer, i) => {
      const t = 0.05 + i * gap;
      tl.to(layer, { opacity: 1, duration: 0.08, ease: "none" }, t)
        .to(layer, { y: 0, rotation: 0, duration: 0.34, ease: "power3.in" }, t)
        // landing: the whole stack takes the hit and springs back
        .to(box, { y: 5 + i, duration: 0.06, ease: "power2.out" }, t + 0.34)
        .to(box, { y: 0, duration: 0.16, ease: "power2.inOut" }, t + 0.4);
    });
    const end = 0.05 + (layers.length - 1) * gap + 0.34;
    tl.to(box, { y: -6, duration: 0.14, ease: "power2.out" }, end + 0.2)
      .to(box, { y: 0, duration: 0.18, ease: "power2.in" }, end + 0.34);
    if (copy) tl.to(copy, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" }, 0.1);
    if (shadow) tl.to(shadow, { opacity: 0.5, scaleX: 1, duration: 1.2, ease: "power2.out" }, 0.1);
    return true;
  }

  function bounceIn(el: HTMLElement, from: number, onDone?: () => void) {
    if (el.hasAttribute("data-stack") && stackIn(el, onDone)) return;
    const shadow = el.querySelector<HTMLElement>(".drop__shadow");
    const x0 = from * Math.min(window.innerWidth * 0.92, 560);
    const y0 = -window.innerHeight * 0.46;
    el.classList.add("is-animating");
    shadow?.classList.add("is-animating");
    gsap.set(el, { x: x0, y: y0, rotation: from * 13, scaleX: 1, scaleY: 1.06, opacity: 0, zIndex: 2 });
    if (shadow) gsap.set(shadow, { opacity: 0, scaleX: 0.2 });
    const tl = gsap.timeline({
      onComplete: () => {
        el.classList.remove("is-animating");
        shadow?.classList.remove("is-animating");
        onDone?.();
      },
    });
    bounceTl = tl;
    tl.to(el, { opacity: 1, duration: 0.14, ease: "none" }, 0)
      .to(el, { x: 0, rotation: 0, duration: 0.64, ease: "power2.in" }, 0)
      .to(el, { y: 0, duration: 0.64, ease: "power3.in" }, 0)
      .to(el, { scaleY: 0.86, scaleX: 1.12, duration: 0.1, ease: "power2.out" }, 0.64)
      .to(el, { scaleY: 1.07, scaleX: 0.95, y: -52, duration: 0.3, ease: "power2.out" }, 0.74)
      .to(el, { scaleY: 0.94, scaleX: 1.05, y: 0, duration: 0.22, ease: "power2.in" }, 1.04)
      .to(el, { scaleY: 1.03, scaleX: 0.98, y: -20, duration: 0.22, ease: "power2.out" }, 1.26)
      .to(el, { scaleY: 0.99, scaleX: 1.01, y: 0, duration: 0.18, ease: "power2.in" }, 1.48)
      .to(el, { scaleY: 1, scaleX: 1, y: 0, duration: 0.28, ease: "power2.out" }, 1.66);
    if (shadow) {
      tl.to(shadow, { opacity: 0.6, scaleX: 1.15, duration: 0.1, ease: "power2.out" }, 0.64)
        .to(shadow, { opacity: 0.28, scaleX: 0.7, duration: 0.3, ease: "power2.out" }, 0.74)
        .to(shadow, { opacity: 0.55, scaleX: 1.05, duration: 0.22, ease: "power2.in" }, 1.04)
        .to(shadow, { opacity: 0.35, scaleX: 0.82, duration: 0.22, ease: "power2.out" }, 1.26)
        .to(shadow, { opacity: 0.5, scaleX: 1, duration: 0.18, ease: "power2.in" }, 1.48)
        .to(shadow, { opacity: 0.48, scaleX: 1, duration: 0.28, ease: "power2.out" }, 1.66);
    }
  }

  function exitOut(el: HTMLElement, onDone?: () => void) {
    const shadow = el.querySelector<HTMLElement>(".drop__shadow");
    el.classList.add("is-animating");
    shadow?.classList.add("is-animating");
    const tl = gsap.timeline({
      onComplete: () => {
        el.classList.remove("is-animating");
        shadow?.classList.remove("is-animating");
        onDone?.();
      },
    });
    tl.to(el, { y: 36, opacity: 0, scale: 0.96, duration: 0.48, ease: "power2.inOut", overwrite: "auto" }, 0);
    if (shadow) tl.to(shadow, { opacity: 0, scaleX: 0.4, duration: 0.4, ease: "power2.in" }, 0);
    gsap.set(el, { zIndex: 1 });
  }

  function updatePager() {
    if (!countEl || !dotsWrap) return;
    const n = items.length;
    countEl.textContent = `${String(lineupIndex + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`;
    dotsWrap.querySelectorAll<HTMLElement>(".showcase__dot").forEach((dot, i) => {
      dot.classList.toggle("is-active", i === lineupIndex);
      if (i === lineupIndex) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
  }

  if (dotsWrap && items.length) {
    items.forEach((el, i) => {
      const title = el.querySelector("h2")?.textContent?.replace(/\s+/g, " ").trim() || `Item ${i + 1}`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "showcase__dot";
      btn.setAttribute("aria-label", title);
      btn.addEventListener("click", () => {
        if (mode !== "lineup" || i === lineupIndex || apiLineup.busy) return;
        goProduct(i);
      });
      dotsWrap.appendChild(btn);
    });
  }

  items.forEach((el) => {
    gsap.set(el, { opacity: 0, y: -40, x: 0 });
  });

  function settleItem(el: HTMLElement, on: boolean) {
    const shadow = el.querySelector<HTMLElement>(".drop__shadow");
    gsap.killTweensOf(el);
    if (shadow) gsap.killTweensOf(shadow);
    if (on) {
      gsap.set(el, { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, scale: 1, opacity: 1, zIndex: 2 });
      if (shadow) gsap.set(shadow, { opacity: 0.48, scaleX: 1 });
    } else {
      gsap.set(el, { opacity: 0, zIndex: 0, x: 0, y: 0, rotation: 0, scale: 1 });
      if (shadow) gsap.set(shadow, { opacity: 0 });
    }
  }

  function goProduct(i: number, immediate = false) {
    if (!items.length) return;
    i = Math.max(0, Math.min(items.length - 1, i));
    const prev = shownLineup ? lineupIndex : -1;
    const next = items[i];
    const fromDir = i < prev ? -1 : next.dataset.from === "left" ? -1 : 1;
    const skip = immediate || (prev >= 0 && Math.abs(i - prev) > 1);

    if (pager) pager.hidden = false;

    if (skip) {
      bounceTl?.kill();
      bounceTl = null;
      items.forEach((el, j) => settleItem(el, j === i));
      items.forEach((el, j) => el.classList.toggle("is-on", j === i));
      lineupIndex = i;
      shownLineup = true;
      apiLineup.index = i;
      apiLineup.busy = false;
      updatePager();
      return;
    }

    if (prev === i && shownLineup) return;

    bounceTl?.kill();
    bounceTl = null;
    items.forEach((el, j) => {
      if (j !== i && j !== prev) settleItem(el, false);
      el.classList.toggle("is-on", j === i || j === prev);
    });

    shownLineup = true;
    apiLineup.busy = true;
    const finish = () => {
      items.forEach((el, j) => {
        if (j !== i) settleItem(el, false);
        el.classList.toggle("is-on", j === i);
      });
      lineupIndex = i;
      shownLineup = true;
      apiLineup.index = i;
      apiLineup.busy = false;
      updatePager();
    };

    if (prev >= 0 && prev !== i) {
      exitOut(items[prev]);
      bounceIn(next, fromDir, finish);
    } else {
      bounceIn(next, fromDir, finish);
    }
    lineupIndex = i;
    apiLineup.index = i;
    updatePager();
  }

  function enterLineup(i = 0, immediate = false) {
    plateHeld = false;
    plateArmed = false;
    plateReleased = true;
    mode = "lineup";
    setPlateHold(false);
    setLocked(true);
    setStage(showcase);
    if (showcase) scrollToEl(showcase);
    goProduct(i, immediate);
  }

  function returnToPlate() {
    mode = "make";
    plateReleased = false;
    makeDone = true;
    makePlaying = false;
    showMakeShot(shots.length - 1);
    captureMakeAnchor();
    setStage(make);
    setLocked(true);
    setPlateHold(true);
    plateHeld = true;
    plateArmed = false;
    snapPlate();
    window.setTimeout(() => {
      if (plateHeld && mode !== "lineup") plateArmed = true;
    }, 280);
  }

  function goRest() {
    mode = "rest";
    plateReleased = true;
    plateHeld = false;
    plateArmed = false;
    setStage(null);
    setLocked(false);
    setPlateHold(false);
    lenis.start();
    if (story) lenis.scrollTo(story, { duration: 0.9 });
  }

  apiLineup.go = (i, immediate = false) => enterLineup(i, immediate);

  function intent(dir: 1 | -1) {
    if (cooldown) return;
    if (makePlaying) return;
    if (!makeDone && !plateHeld && mode !== "lineup" && mode !== "rest") {
      if (dir === 1) {
        pulse();
        void startMake();
      }
      return;
    }
    if (plateHeld && mode !== "lineup") {
      if (!plateArmed) return;
      if (dir === 1) {
        pulse();
        enterLineup(0, false);
      } else {
        pulse();
        releasePlateBack();
      }
      return;
    }
    if (mode === "lineup") {
      if (apiLineup.busy) return;
      if (dir === 1) {
        if (lineupIndex < items.length - 1) {
          pulse();
          goProduct(lineupIndex + 1);
        } else {
          pulse();
          goRest();
        }
      } else if (lineupIndex > 0) {
        pulse();
        goProduct(lineupIndex - 1);
      } else {
        pulse();
        returnToPlate();
      }
      return;
    }
    if (mode === "rest") {
      if (dir === -1 && story && window.scrollY <= story.offsetTop + 8) {
        pulse();
        enterLineup(items.length - 1, true);
      }
    }
  }

  lenis.on("scroll", () => {
    ScrollTrigger.update();
    if (plateHeld && mode !== "lineup") snapPlate();
    if (!makePlaying && mode !== "lineup" && mode !== "rest" && (window.scrollY || 0) < 24) {
      if (makeDone) resetMake();
    }
  });
  window.addEventListener(
    "scroll",
    () => {
      if (plateHeld && mode !== "lineup") snapPlate();
      if (!makePlaying && mode !== "lineup" && mode !== "rest" && (window.scrollY || 0) < 24) {
        if (makeDone) resetMake();
      }
    },
    { passive: true },
  );

  let wheelAcc = 0;
  document.addEventListener(
    "wheel",
    (e) => {
      if (makePlaying) {
        e.preventDefault();
        return;
      }
      if (!makeDone && !plateHeld && mode !== "lineup" && mode !== "rest") {
        if (e.deltaY > 0) {
          e.preventDefault();
          intent(1);
        }
        return;
      }
      if (plateHeld || mode === "lineup") {
        e.preventDefault();
        if (apiLineup.busy || cooldown) return;
        wheelAcc += e.deltaY;
        if (Math.abs(wheelAcc) < 56) return;
        const dir: 1 | -1 = wheelAcc > 0 ? 1 : -1;
        wheelAcc = 0;
        intent(dir);
        return;
      }
      if (mode === "rest" && story && e.deltaY < 0 && window.scrollY <= story.offsetTop + 8) {
        e.preventDefault();
        if (!cooldown) intent(-1);
        return;
      }
    },
    { passive: false },
  );

  let ptrX = 0;
  let ptrY = 0;
  let ptrDown = false;
  let lastGestureAt = 0;
  const ignoreSel = "button, a, [data-mobile-nav], [data-pager], input, textarea";

  function shouldIgnore(target: EventTarget | null) {
    return !!(target as HTMLElement | null)?.closest(ignoreSel);
  }

  function pointerBegan(x: number, y: number) {
    ptrX = x;
    ptrY = y;
    ptrDown = true;
  }

  function pointerEnded(x: number, y: number) {
    if (!ptrDown) return;
    ptrDown = false;
    if (makePlaying) return;
    const now = performance.now();
    if (now - lastGestureAt < 350) return;
    const dx = x - ptrX;
    const dy = y - ptrY;
    const dist = Math.hypot(dx, dy);
    const idle = !makeDone && !plateHeld && mode !== "lineup" && mode !== "rest";
    if (idle) {
      // One touch or a downward swipe starts the cinematic make.
      if (dist < 18 || dy < -24 || (Math.abs(dx) > 24 && dx < 0)) {
        lastGestureAt = now;
        intent(1);
      }
      return;
    }
    const need = plateHeld && mode !== "lineup" ? 56 : 40;
    if (dist < need) return;
    const dir: 1 | -1 = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 1 : -1) : dx < 0 ? 1 : -1;
    lastGestureAt = now;
    intent(dir);
  }

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (shouldIgnore(e.target)) return;
      pointerBegan(e.clientX, e.clientY);
    },
    { passive: true },
  );
  document.addEventListener(
    "pointerup",
    (e) => {
      if (shouldIgnore(e.target)) return;
      pointerEnded(e.clientX, e.clientY);
    },
    { passive: true },
  );
  document.addEventListener("pointercancel", () => { ptrDown = false; }, { passive: true });
  document.addEventListener(
    "touchmove",
    (e) => {
      if (makePlaying || plateHeld || mode === "lineup") e.preventDefault();
      else if (!makeDone && mode !== "rest" && (window.scrollY || 0) < window.innerHeight * 0.6) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener(
    "touchstart",
    (e) => {
      if (shouldIgnore(e.target)) return;
      const touch = e.changedTouches[0];
      if (touch) pointerBegan(touch.clientX, touch.clientY);
    },
    { passive: true },
  );
  document.addEventListener(
    "touchend",
    (e) => {
      if (shouldIgnore(e.target)) return;
      const touch = e.changedTouches[0];
      if (touch) pointerEnded(touch.clientX, touch.clientY);
    },
    { passive: true },
  );

  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " " || e.key === "Spacebar") {
      if (makePlaying) {
        e.preventDefault();
        return;
      }
      if (!makeDone && !plateHeld && mode !== "lineup" && mode !== "rest") {
        e.preventDefault();
        intent(1);
        return;
      }
      if (plateHeld || mode === "lineup") {
        e.preventDefault();
        intent(1);
      }
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      if (makePlaying) {
        e.preventDefault();
        return;
      }
      if (plateHeld || mode === "lineup" || (mode === "rest" && story && window.scrollY <= story.offsetTop + 8)) {
        e.preventDefault();
        intent(-1);
      }
    }
  });

  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (id === "#menu") {
        e.preventDefault();
        closeMenu();
        enterLineup(shownLineup ? lineupIndex : 0, true);
      } else if (id === "#smash") {
        e.preventDefault();
        closeMenu();
        if (mode === "lineup") {
          setLocked(false);
          setStage(null);
        }
        resetMake();
        mode = "scroll";
        void startMake();
      }
    });
  });

  document.querySelectorAll<HTMLElement>(".story, .visit").forEach((el) => {
    const copy = el.querySelector("[data-copy]") ?? el;
    gsap.fromTo(
      copy,
      { opacity: 0, y: 28 },
      {
        opacity: 1,
        y: 0,
        ease: "none",
        scrollTrigger: {
          trigger: el,
          start: "top 75%",
          end: "top 35%",
          scrub: 0.9,
        },
      },
    );
  });

  function chapter(): Chapter {
    if (mode === "lineup") return "lineup";
    if (mode === "rest") return "rest";
    if (makePlaying || plateHeld || makeDone) return "make";
    return "hero";
  }

  function openMakeStage() {
    mode = "make";
    captureMakeAnchor();
    setStage(make);
    setLocked(true);
    setPlateHold(true);
    snapPlate();
  }

  const win = window as Window & {
    __lenis?: Lenis;
    __makeST?: { progress: number };
    __heroST?: ScrollTrigger;
    __lineup?: LineupAPI;
    __chapter?: () => Chapter;
    __seekMake?: (p: number, immediate?: boolean) => void;
    __seekHero?: (p: number, immediate?: boolean) => void;
    __seekMakeShot?: (index: number, phase?: number) => void;
    __plateHeld?: () => boolean;
    __holdPlate?: () => void;
    __enterLineup?: (i?: number, immediate?: boolean) => void;
    __goRest?: () => void;
    __goVisit?: () => void;
    __maybeHold?: () => void;
    __playMake?: () => void;
    __makeReady?: () => boolean;
    __makePlaying?: () => boolean;
    __makeDone?: () => boolean;
    __makeDuration?: number;
    __filmAt?: (t: number) => void;
    __makeFrames?: () => number;
  };
  win.__lenis = lenis;
  win.__makeST = { get progress() { return makeProgress; } };
  win.__heroST = heroST;
  win.__lineup = apiLineup;
  win.__chapter = chapter;
  win.__seekMake = (p) => {
    const clamped = Math.max(0, Math.min(1, p));
    if (clamped >= 0.97) {
      holdPlate();
      return;
    }
    plateReleased = false;
    makeDone = false;
    makePlaying = false;
    const idx = Math.round(clamped * Math.max(0, shots.length - 1));
    showMakeShot(idx);
    openMakeStage();
  };
  win.__seekHero = () => {
    returnToHero();
  };
  win.__seekMakeShot = (index, _phase = 1) => {
    hydrateLazy(document);
    plateReleased = false;
    makePlaying = false;
    showMakeShot(index);
    if (index >= shots.length - 1) holdPlate();
    else {
      makeDone = false;
      plateHeld = false;
      openMakeStage();
    }
  };
  win.__plateHeld = () => plateHeld;
  win.__holdPlate = () => holdPlate();
  win.__playMake = () => { resetMake(); void startMake(); };
  win.__makeReady = () => makeReady;
  win.__makePlaying = () => makePlaying;
  win.__makeDone = () => makeDone;
  win.__makeDuration = playDuration;
  win.__filmAt = (t: number) => {
    make?.classList.add("is-filming");
    debugFilmP = Math.max(0, Math.min(1, t / FILM_DURATION));
    renderFilm(debugFilmP, true);
  };
  win.__makeFrames = () => filmBitmaps.length || FILM_COUNT;
  win.__enterLineup = (i = 0, immediate = false) => enterLineup(i, immediate);
  win.__goRest = () => goRest();
  win.__goVisit = () => {
    mode = "rest";
    plateReleased = true;
    plateHeld = false;
    plateArmed = false;
    shownLineup = false;
    setStage(null);
    setLocked(false);
    setPlateHold(false);
    lenis.start();
    const visit = document.querySelector<HTMLElement>("#visit");
    if (visit) {
      const y = Math.round(visit.getBoundingClientRect().top + window.scrollY);
      lenis.scrollTo(y, { immediate: true, force: true });
      window.scrollTo(0, y);
    }
  };
  win.__maybeHold = () => undefined;

  window.addEventListener("load", () => ScrollTrigger.refresh(), { passive: true });
  let resizeTick = 0;
  window.addEventListener(
    "resize",
    () => {
      window.clearTimeout(resizeTick);
      resizeTick = window.setTimeout(() => ScrollTrigger.refresh(), 160);
    },
    { passive: true },
  );

}
