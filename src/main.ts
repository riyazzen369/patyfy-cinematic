import "./styles.css";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { VideoFilm } from "./videofilm";
import { FILM_FRAMES, FILM_FPS, FILM_SECONDS, CAPTION_STARTS } from "./filmdata";

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Deferred images ship as data-src (film fallback stills as data-fb-src) so they cost nothing at load. */
function hydrateLazy(root: ParentNode, prefix = "data-") {
  root.querySelectorAll<HTMLElement>(`[${prefix}src],[${prefix}srcset]`).forEach((el) => {
    const ss = el.getAttribute(`${prefix}srcset`);
    if (ss) { el.setAttribute("srcset", ss); el.removeAttribute(`${prefix}srcset`); }
    const sr = el.getAttribute(`${prefix}src`);
    if (sr) { el.setAttribute("src", sr); el.removeAttribute(`${prefix}src`); }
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
  hydrateLazy(document, "data-fb-");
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

  // The opening film is the owner's AI video, baked to FILM_FRAMES frames (see src/videofilm.ts).
  const FILM_DURATION = FILM_SECONDS;
  const playDuration = FILM_DURATION;
  const shots = make ? Array.from(make.querySelectorAll<HTMLElement>("[data-shot]")) : [];
  const copies = make ? Array.from(make.querySelectorAll<HTMLElement>("[data-copy]")) : [];
  const kbs = shots.map((s) => s.querySelector<HTMLElement>(".make__kb") ?? s);

  let makeTl: gsap.core.Timeline | null = null;
  let makePlaying = false;
  let makeDone = false;
  let makeReady = false;
  let makeProgress = 0;
  let preloadPromise: Promise<void> = Promise.resolve();
  let ensurePreload: () => Promise<void> = () => preloadPromise;

  const filmCanvas = make?.querySelector<HTMLCanvasElement>("[data-make-film]") ?? null;
  const filmBg = make?.querySelector<HTMLCanvasElement>("[data-make-film-bg]") ?? null;
  const film = filmCanvas ? new VideoFilm(filmCanvas, filmBg, FILM_FRAMES, FILM_FPS, FILM_SECONDS) : null;
  const filmOn = () => !!film && film.ready;

  // Wide screens: centred portrait frame over a blurred backdrop. Portrait phones: full-bleed.
  function layoutFilm() {
    if (!make) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    make.classList.toggle("is-letterbox", w / h > 0.62);
    make.style.setProperty("--film-w", `${Math.round(Math.min(w, (h * 9) / 16))}px`);
  }
  layoutFilm();
  window.addEventListener("resize", layoutFilm, { passive: true });

  function renderFilm(p: number, live = false) {
    const t = Math.min(1, Math.max(0, p)) * FILM_DURATION;
    if (live) film?.draw(t, true);
    else film?.show(t);
  }

  function captionTimeline(tl: gsap.core.Timeline) {
    const n = Math.max(copies.length, 1);
    copies.forEach((copy, i) => {
      const start = CAPTION_STARTS[i] ?? 0;
      const next = i < n - 1 ? (CAPTION_STARTS[i + 1] ?? FILM_DURATION) : FILM_DURATION;
      const fade = 0.24;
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
    markLiveShots(0);
    film?.reset();
  }

  /** Only when the frame sequence cannot load: the key stills carry the story instead. */
  let fallbackHydrated = false;
  function hydrateFallback() {
    if (fallbackHydrated || !make) return;
    fallbackHydrated = true;
    hydrateLazy(make, "data-fb-");
  }
  let figIdx = -1;
  function showFigure(i: number) {
    if (i === figIdx) return;
    figIdx = i;
    shots.forEach((shot, s) => gsap.set(shot, { opacity: s === i ? 1 : 0, y: 0, zIndex: s === i ? 2 : 0 }));
  }
  function beatAt(t: number) {
    let b = 0;
    for (let i = 0; i < CAPTION_STARTS.length; i++) if (t >= CAPTION_STARTS[i]) b = i;
    return Math.min(b, Math.max(0, shots.length - 1));
  }

  async function decodeShots() {
    if (film) await film.load();
    if (film && !film.failed) {
      makeReady = true;
      renderFilm(0);
      return;
    }
    // Frame sequence unavailable: fall back to the seven key stills.
    hydrateFallback();
    const imgs = shots.map((s) => s.querySelector("img")).filter((img): img is HTMLImageElement => !!img);
    await Promise.all(
      imgs.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
        }
        try { if (typeof img.decode === "function") await img.decode(); } catch { /* paint anyway */ }
      }),
    );
    makeReady = imgs.length > 0;
  }

  if (make) {
    resetVisuals(true);
    // Fetch the film once the page is loaded and idle (or on the first touch), so the logo (LCP)
    // and the main thread never contend with it. Frames stay compressed; only a small window is decoded.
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
    const arm = () => setTimeout(kick, 2500);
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
        if (filmOn()) {
          make?.classList.add("is-filming");
          renderFilm(p, true);
        } else {
          showFigure(beatAt(t));
        }
      },
    });
    tl.to({}, { duration: playDuration, ease: "none" }, 0);
    captionTimeline(tl);
    return tl;
  }

  function showMakeShot(index: number) {
    const i = Math.max(0, Math.min(Math.max(shots.length, 1) - 1, index));
    makeTl?.kill();
    makeTl = null;
    makePlaying = false;
    // Seek to a settled moment inside the beat (past the baked dissolve), never mid-dissolve.
    const p = i >= (shots.length - 1) ? 1 : Math.min(1, ((CAPTION_STARTS[i] ?? 0) + 0.3) / FILM_DURATION);
    makeProgress = p;
    if (filmOn()) {
      make?.classList.add("is-filming");
      renderFilm(p);
    } else {
      make?.classList.remove("is-filming");
      hydrateFallback();
      figIdx = -1;
      showFigure(i);
    }
    copies.forEach((copy, s) => {
      gsap.set(copy, { opacity: s === i ? 1 : 0, y: 0 });
    });
    kbs.forEach((kb) => gsap.set(kb, { scale: 1, x: 0, y: 0 }));
    markLiveShots(i);
    if (i === shots.length - 1) {
      makeDone = true;
      makeProgress = 1;
      if (filmOn()) renderFilm(1);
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
    if (film && !film.failed) await film.prime(0); // the opening window is decoded before the first frame plays
    if (!makePlaying || mode !== "make") return;
    resetVisuals(true);
    make?.classList.add("is-playing");
    if (filmOn()) make?.classList.add("is-filming");
    renderFilm(0);
    renderFilm(0); // second pass after the canvas is laid out, so it never shows a blank frame
    makeTl = buildMakeTimeline();
    makeTl.eventCallback("onComplete", finishMake);
    makeTl.play(0);
  }

  function bounceIn(el: HTMLElement, from: number, onDone?: () => void) {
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
    __filmStats?: () => { stalls: number; quality: number; ready: boolean };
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
    film?.show(t);
  };
  win.__makeFrames = () => FILM_FRAMES;
  win.__filmStats = () => ({ stalls: film?.stalls ?? -1, quality: film?.quality ?? 0, ready: filmOn() });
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
