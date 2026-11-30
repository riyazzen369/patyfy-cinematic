import "./styles.css";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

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

const STILLS = ["hold", "drop", "smash", "sear", "melt", "stack", "plate"] as const;
type StillId = (typeof STILLS)[number];
const STILL_DENSITY: Record<StillId, number> = {
  hold: 0.22,
  drop: 0.45,
  smash: 0.92,
  sear: 0.8,
  melt: 0.7,
  stack: 0.28,
  plate: 0.12,
};

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number };
type Burst = { x: number; y: number; age: number; max: number; scale: number };

class SmokeFX {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  smoke: HTMLImageElement[] = [];
  steam: HTMLImageElement[] = [];
  burst: HTMLImageElement[] = [];
  sparks: Spark[] = [];
  bursts: Burst[] = [];
  slide: StillId = "hold";
  time = 0;
  sizzleAcc = 0;
  cssW = 540;
  cssH = 968;
  dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true })!;
    const desktop = window.innerWidth >= 768;
    this.cssW = desktop ? 720 : 540;
    this.cssH = desktop ? 1290 : 968;
    this.dpr = sizeCanvas(canvas, this.cssW, this.cssH);
  }

  async preload() {
    const loadSeq = (dir: string, n: number) =>
      Promise.all(
        Array.from({ length: n }, (_, i) =>
          loadImage(`./images/overlays/${dir}/${String(i).padStart(2, "0")}.webp`),
        ),
      );
    const [smoke, steam, burst] = await Promise.all([
      loadSeq("smoke-seq", 10),
      loadSeq("steam-seq", 10),
      loadSeq("burst-seq", 8),
    ]);
    this.smoke = smoke;
    this.steam = steam;
    this.burst = burst;
  }

  emitBurst() {
    const w = this.cssW, h = this.cssH;
    this.bursts.push({
      x: w * (0.42 + Math.random() * 0.16),
      y: h * (0.58 + Math.random() * 0.1),
      age: 0,
      max: 0.7 + Math.random() * 0.25,
      scale: 0.85 + Math.random() * 0.35,
    });
    this.emitSparks(18);
  }

  emitSparks(n: number) {
    const w = this.cssW, h = this.cssH;
    const count = window.innerWidth < 768 ? Math.min(n, 14) : n;
    for (let i = 0; i < count; i++) {
      this.sparks.push({
        x: w * (0.38 + Math.random() * 0.24),
        y: h * (0.62 + Math.random() * 0.08),
        vx: (Math.random() - 0.5) * 90,
        vy: -80 - Math.random() * 160,
        life: 0,
        max: 0.45 + Math.random() * 0.4,
        r: 1.2 + Math.random() * 2.2,
      });
    }
  }

  setSlide(id: StillId, burst = true) {
    const changed = this.slide !== id;
    this.slide = id;
    if (!burst || !changed) return;
    if (id === "smash") {
      this.emitBurst();
      this.emitBurst();
    } else if (id === "sear") {
      this.emitBurst();
      this.emitSparks(10);
    }
  }

  tick(dt: number) {
    this.time += dt;
    if (this.slide === "sear") {
      this.sizzleAcc += dt;
      if (this.sizzleAcc > 0.38) {
        this.sizzleAcc = 0;
        this.emitSparks(6);
      }
    } else {
      this.sizzleAcc = 0;
    }
    for (const b of this.bursts) b.age += dt;
    this.bursts = this.bursts.filter((b) => b.age < b.max);
    for (const s of this.sparks) {
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 40 * dt;
      s.vx *= 0.99;
    }
    this.sparks = this.sparks.filter((s) => s.life < s.max);
  }

  draw() {
    const w = this.cssW, h = this.cssH;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const dens = STILL_DENSITY[this.slide];
    const t = this.time;

    const drawLayer = (
      seq: HTMLImageElement[],
      x: number,
      y: number,
      scale: number,
      alpha: number,
      idxShift: number,
    ) => {
      if (!seq.length || alpha <= 0.01) return;
      const img = seq[Math.floor((t * 8 + idxShift) % seq.length)];
      if (!img) return;
      ctx.globalAlpha = alpha;
      const dw = w * scale;
      const dh = (img.height / img.width) * dw;
      ctx.drawImage(img, x - dw / 2, y - dh * 0.7, dw, dh);
    };

    const driftX = Math.sin(t * 0.23) * w * 0.04;
    const rise = (t * 28) % (h * 0.25);
    drawLayer(this.smoke, w * 0.5 + driftX, h * 0.62 - rise * 0.35, 1.35, dens * 0.55, 0);
    drawLayer(this.smoke, w * 0.38 - driftX * 0.6, h * 0.7 - rise * 0.2, 1.15, dens * 0.4, 4);
    drawLayer(this.steam, w * 0.52 + driftX * 0.4, h * 0.58 - rise * 0.7, 1.05, dens * 0.5, 2);
    drawLayer(this.steam, w * 0.44 - driftX, h * 0.66 - rise * 0.5, 0.9, dens * 0.35, 6);

    if (this.burst.length) {
      for (const b of this.bursts) {
        const u = b.age / b.max;
        const idx = Math.min(this.burst.length - 1, Math.floor(u * this.burst.length));
        const img = this.burst[idx];
        ctx.globalAlpha = (1 - u) * 0.85;
        const dw = w * (0.7 + u * 0.7) * b.scale;
        const dh = (img.height / img.width) * dw;
        ctx.drawImage(img, b.x - dw / 2, b.y - dh * 0.75 - u * h * 0.12, dw, dh);
      }
    }

    ctx.globalAlpha = 1;
    for (const s of this.sparks) {
      const u = s.life / s.max;
      ctx.fillStyle = `rgba(255, ${200 - u * 80}, ${80 + u * 40}, ${1 - u})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (1 - u * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

class MoodFX {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  smoke: HTMLImageElement[] = [];
  steam: HTMLImageElement[] = [];
  time = 0;
  active = false;
  cssW = 540;
  cssH = 968;
  dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true })!;
    const desktop = window.innerWidth >= 768;
    this.cssW = desktop ? 720 : 540;
    this.cssH = desktop ? 1290 : 968;
    this.dpr = sizeCanvas(canvas, this.cssW, this.cssH);
  }

  async preload() {
    const loadSeq = (dir: string, n: number) =>
      Promise.all(
        Array.from({ length: n }, (_, i) =>
          loadImage(`./images/overlays/${dir}/${String(i).padStart(2, "0")}.webp`),
        ),
      );
    const [smoke, steam] = await Promise.all([loadSeq("smoke-seq", 10), loadSeq("steam-seq", 10)]);
    this.smoke = smoke;
    this.steam = steam;
  }

  tick(dt: number) {
    if (!this.active) return;
    this.time += dt;
  }

  draw() {
    const w = this.cssW, h = this.cssH;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.active || !this.smoke.length) return;
    const t = this.time;
    const drawLayer = (seq: HTMLImageElement[], x: number, y: number, scale: number, alpha: number, shift: number) => {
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
    drawLayer(this.smoke, w * 0.62 + driftX * 0.4, h * 0.74 - rise * 0.15, 1.3, 0.4, 7);
    if (this.steam.length) {
      drawLayer(this.steam, w * 0.54 + driftX * 0.3, h * 0.58 - rise * 0.6, 1.3, 0.55, 2);
      drawLayer(this.steam, w * 0.42 - driftX, h * 0.68 - rise * 0.45, 1.15, 0.42, 6);
    }
    ctx.globalAlpha = 1;
  }
}

type Chapter = "hero" | "mood" | "make" | "lineup" | "rest";

if (reduced) {
  document.documentElement.classList.add("is-reduced");
} else {
  initMotion();
}

function initMotion() {
  const lenis = new Lenis({
    lerp: 0.08,
    smoothWheel: true,
    wheelMultiplier: 0.85,
    touchMultiplier: 1.1,
    autoRaf: false,
    anchors: false,
  });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => {
    if (!lenis.isStopped) lenis.raf(time * 1000);
  });
  gsap.ticker.lagSmoothing(0);
  lenis.stop();

  document.documentElement.classList.add("is-locked");

  const hero = document.querySelector<HTMLElement>("[data-hero]");
  const make = document.querySelector<HTMLElement>("[data-make]");
  const showcase = document.querySelector<HTMLElement>("[data-showcase]");
  const story = document.querySelector<HTMLElement>("#story");
  const fxCanvas = document.querySelector<HTMLCanvasElement>("[data-fx]");
  const moodEl = document.querySelector<HTMLElement>("[data-hero-mood]");
  const heroFxCanvas = document.querySelector<HTMLCanvasElement>("[data-hero-fx]");
  const instructionEl = document.querySelector<HTMLElement>("[data-hero-instruction]");
  const embersWrap = document.querySelector<HTMLElement>("[data-hero-embers]");
  const copies = Array.from(document.querySelectorAll<HTMLElement>(".make__copy[data-copy]"));
  const shots = Array.from(document.querySelectorAll<HTMLElement>("[data-shot]"));
  const progressBar = document.querySelector<HTMLElement>("[data-progress-bar]");
  const makeCount = document.querySelector<HTMLElement>("[data-make-count]");
  const makeHint = document.querySelector<HTMLElement>("[data-make-hint]");
  const sweep = document.querySelector<HTMLElement>("[data-sweep]");
  const smokeVeil = document.querySelector<HTMLElement>("[data-smoke-veil]");
  const veil = document.querySelector<HTMLElement>("[data-veil]");
  const pager = document.querySelector<HTMLElement>("[data-pager]");
  const countEl = document.querySelector<HTMLElement>("[data-count]");
  const dotsWrap = document.querySelector<HTMLElement>("[data-dots]");
  const items = showcase ? Array.from(showcase.querySelectorAll<HTMLElement>("[data-drop]")) : [];
  const stages = [hero, make, showcase].filter(Boolean) as HTMLElement[];

  const fx = fxCanvas ? new SmokeFX(fxCanvas) : null;
  const moodFx = heroFxCanvas ? new MoodFX(heroFxCanvas) : null;

  let chapter: Chapter = "hero";
  let makeIndex = 0;
  let makeBusy = false;
  let moodBusy = false;
  let moodTl: gsap.core.Timeline | null = null;
  let lineupIndex = 0;
  let lineupBusy = false;
  let shownLineup = false;
  let cooldown = false;

  const apiLineup = { go: (i: number, immediate = false) => goProduct(i, immediate), index: 0, count: items.length, busy: false };
  const apiDeck = {
    go: (slide: number, immediate = false) => goSlide(slide, immediate),
    index: 0,
    count: 2 + STILLS.length,
    busy: false,
    still: 0,
  };

  function setLocked(on: boolean) {
    document.documentElement.classList.toggle("is-locked", on);
    if (on) lenis.stop();
    else lenis.start();
  }

  function setStage(el: HTMLElement | null) {
    stages.forEach((s) => s.classList.toggle("is-active", s === el));
  }

  function showVeil(on: boolean) {
    if (!veil) return;
    veil.hidden = !on;
  }

  function scrollToEl(el: HTMLElement | null, immediate = true) {
    if (!el) return;
    const y = Math.round(el.getBoundingClientRect().top + window.scrollY);
    if (!lenis.isStopped && !immediate) lenis.scrollTo(y, { immediate: false });
    else window.scrollTo(0, y);
  }

  function pulse() {
    cooldown = true;
    window.setTimeout(() => {
      cooldown = false;
    }, 420);
  }

  function deckIndex() {
    if (chapter === "hero") return 0;
    if (chapter === "mood") return 1;
    if (chapter === "make") return 2 + makeIndex;
    if (chapter === "lineup") return 2 + STILLS.length + lineupIndex;
    return 2 + STILLS.length + items.length;
  }

  function syncDeck() {
    apiDeck.index = deckIndex();
    apiDeck.still = chapter === "make" ? makeIndex : -1;
    apiDeck.busy = makeBusy || moodBusy || lineupBusy;
  }

  async function ensureShot(i: number) {
    const img = shots[i]?.querySelector("img");
    if (!img) return;
    if (!img.complete || !img.naturalWidth) {
      await new Promise<void>((resolve, reject) => {
        img.addEventListener("load", () => resolve(), { once: true });
        img.addEventListener("error", () => reject(new Error("still failed")), { once: true });
        if (img.complete && img.naturalWidth) resolve();
        else img.src = img.src;
      }).catch(() => undefined);
    }
    await img.decode?.().catch(() => undefined);
  }

  function preloadStills() {
    void (async () => {
      for (let i = 0; i < shots.length; i++) await ensureShot(i);
    })();
  }

  function applyCopy(i: number, immediate = false) {
    copies.forEach((el, n) => {
      gsap.killTweensOf(el);
      if (n === i) {
        if (immediate) gsap.set(el, { opacity: 1, y: 0, filter: "blur(0px)", clipPath: "inset(0% 0% 0% 0%)" });
        else {
          gsap.set(el, { opacity: 0, y: 18, filter: "blur(10px)", clipPath: "inset(18% 0% 0% 0%)" });
          gsap.to(el, { opacity: 1, y: 0, filter: "blur(0px)", clipPath: "inset(0% 0% 0% 0%)", duration: 0.9, ease: "power2.out", delay: 0.35 });
        }
      } else {
        if (immediate) gsap.set(el, { opacity: 0, y: 12, filter: "blur(8px)" });
        else gsap.to(el, { opacity: 0, y: -8, filter: "blur(8px)", duration: 0.35, ease: "power1.in" });
      }
    });
  }

  function updateMakeChrome(i: number, immediate = false) {
    const n = STILLS.length;
    if (makeCount) makeCount.textContent = `${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`;
    if (progressBar) {
      const x = (i + 1) / n;
      if (immediate) gsap.set(progressBar, { scaleX: x });
      else gsap.to(progressBar, { scaleX: x, duration: 0.8, ease: "power2.out" });
    }
    if (makeHint) makeHint.hidden = i !== n - 1;
  }

  function playSweep() {
    if (sweep) {
      gsap.killTweensOf(sweep);
      gsap.fromTo(
        sweep,
        { x: "-35%", opacity: 0 },
        { x: "42%", opacity: 0.95, duration: 0.7, ease: "power2.out" },
      );
      gsap.to(sweep, { opacity: 0, duration: 0.55, delay: 0.55, ease: "power2.in" });
    }
    if (smokeVeil) {
      gsap.killTweensOf(smokeVeil);
      gsap.fromTo(smokeVeil, { opacity: 0, y: 20 }, { opacity: 0.72, y: 0, duration: 0.45, ease: "power2.out" });
      gsap.to(smokeVeil, { opacity: 0, y: -24, duration: 0.85, delay: 0.5, ease: "power2.in" });
    }
  }

  function settleShot(el: HTMLElement, on: boolean) {
    el.classList.toggle("is-on", on);
    el.classList.toggle("is-live", on);
    gsap.set(el, { y: 0, scale: 1, opacity: on ? 1 : 0 });
  }

  async function goMake(i: number, immediate = false) {
    if (!make || !shots.length) return;
    i = Math.max(0, Math.min(STILLS.length - 1, i));
    if (makeBusy && !immediate) return;
    const from = chapter === "make" ? makeIndex : (i === 0 ? -1 : i);
    const dir = i >= from ? 1 : -1;
    chapter = "make";
    setLocked(true);
    setStage(make);
    scrollToEl(make, true);
    if (moodFx) moodFx.active = false;

    const img = shots[i]?.querySelector("img");
    const pending = !!(img && (!img.complete || !img.naturalWidth));
    if (pending) showVeil(true);
    try {
      await ensureShot(i);
      void ensureShot(Math.min(STILLS.length - 1, i + 1));
    } finally {
      showVeil(false);
    }

    if (immediate) {
      shots.forEach((el, n) => settleShot(el, n === i));
      applyCopy(i, true);
      updateMakeChrome(i, true);
      fx?.setSlide(STILLS[i], false);
      makeIndex = i;
      makeBusy = false;
      syncDeck();
      return;
    }

    makeBusy = true;
    syncDeck();
    playSweep();
    const incoming = shots[i];
    const outgoing = from >= 0 && from !== i ? shots[from] : null;
    incoming.classList.add("is-on");
    incoming.classList.remove("is-live");
    const yIn = dir >= 0 ? -Math.min(window.innerHeight * 0.2, 180) : Math.min(window.innerHeight * 0.14, 120);
    gsap.killTweensOf(incoming);
    gsap.set(incoming, { y: yIn, scale: 1.04, opacity: 0 });
    if (outgoing) {
      outgoing.classList.remove("is-live");
      gsap.killTweensOf(outgoing);
      gsap.to(outgoing, {
        y: dir >= 0 ? 36 : -40,
        opacity: 0,
        scale: 0.98,
        duration: 0.7,
        ease: "power2.inOut",
        onComplete: () => outgoing.classList.remove("is-on"),
      });
    }
    const tl = gsap.timeline({
      onComplete: () => {
        incoming.classList.add("is-live");
        makeBusy = false;
        syncDeck();
      },
    });
    tl.to(incoming, { opacity: 1, duration: 0.35, ease: "power1.out" }, 0.08)
      .to(incoming, { y: 0, scale: 1, duration: 1.25, ease: "power3.out" }, 0)
      .to(incoming, { y: 10, duration: 0.28, ease: "power1.out" }, 1.18)
      .to(incoming, { y: 0, duration: 0.42, ease: "power2.out" }, 1.46);
    applyCopy(i, false);
    updateMakeChrome(i, false);
    fx?.setSlide(STILLS[i], true);
    makeIndex = i;
    syncDeck();
  }

  const logo = hero?.querySelector("[data-hero-logo]");
  const kicker = hero?.querySelector("[data-hero-kicker]");
  const scrollCue = hero?.querySelector("[data-hero-scroll]");
  let heroIntroTl: gsap.core.Timeline | null = null;
  if (hero && logo) {
    gsap.set(logo, { scale: 0.86, opacity: 0 });
    gsap.set([kicker, scrollCue], { opacity: 0, y: 12 });
    if (moodEl) gsap.set(moodEl, { opacity: 0 });
    heroIntroTl = gsap.timeline({ defaults: { ease: "power2.out" } });
    heroIntroTl.to(logo, { scale: 1, opacity: 1, duration: 1.15 }, 0.1);
    if (kicker) heroIntroTl.to(kicker, { opacity: 1, y: 0, duration: 0.6 }, 0.45);
    if (scrollCue) heroIntroTl.to(scrollCue, { opacity: 1, y: 0, duration: 0.55 }, 0.7);
  }

  if (embersWrap && !embersWrap.childElementCount) {
    for (let i = 0; i < 18; i++) {
      const e = document.createElement("span");
      e.className = "hero__ember";
      e.style.left = `${8 + Math.random() * 84}%`;
      e.style.animationDelay = `${Math.random() * 4.8}s`;
      e.style.animationDuration = `${4.6 + Math.random() * 2.4}s`;
      embersWrap.appendChild(e);
    }
  }

  function resetHeroVisual() {
    moodTl?.kill();
    moodTl = null;
    moodBusy = false;
    if (moodFx) moodFx.active = false;
    hero?.classList.remove("is-mood");
    if (moodEl) gsap.set(moodEl, { opacity: 0 });
    if (logo) gsap.set(logo, { scale: 1, opacity: 1, filter: "none" });
    if (kicker) gsap.set(kicker, { opacity: 1, y: 0 });
    if (instructionEl) {
      instructionEl.textContent = "Swipe to cook";
      gsap.set(instructionEl, { opacity: 1 });
    }
    if (scrollCue) gsap.set(scrollCue, { opacity: 1, y: 0 });
  }

  function settleMoodVisual() {
    if (moodFx) {
      moodFx.active = true;
      if (moodFx.time < 1) moodFx.time = 2.4;
    }
    if (moodEl) gsap.set(moodEl, { opacity: 1 });
    if (logo) gsap.set(logo, { scale: 1.1, opacity: 0, filter: "none" });
    if (kicker) gsap.set(kicker, { opacity: 0, y: -10 });
    if (instructionEl) {
      instructionEl.textContent = "Swipe to cook";
      gsap.set(instructionEl, { opacity: 1 });
    }
    if (scrollCue) gsap.set(scrollCue, { opacity: 1, y: 0 });
  }

  function playMood(immediate = false): Promise<void> {
    if (!hero) return Promise.resolve();
    heroIntroTl?.kill();
    chapter = "mood";
    setLocked(true);
    setStage(hero);
    scrollToEl(hero, true);
    moodTl?.kill();
    hero.classList.add("is-mood");
    if (immediate) {
      moodBusy = false;
      settleMoodVisual();
      syncDeck();
      return Promise.resolve();
    }
    if (moodFx) {
      moodFx.active = true;
      if (moodFx.time < 0.2) moodFx.time = 0.6;
    }
    moodBusy = true;
    syncDeck();
    return new Promise((resolve) => {
      moodTl = gsap.timeline({
        onComplete: () => {
          settleMoodVisual();
          moodBusy = false;
          syncDeck();
          resolve();
        },
      });
      if (moodEl) moodTl.to(moodEl, { opacity: 1, duration: 2.4, ease: "power2.inOut" }, 0);
      if (logo) moodTl.to(logo, { scale: 1.1, opacity: 0, duration: 3.1, ease: "power2.inOut" }, 0.15);
      if (kicker) moodTl.to(kicker, { opacity: 0, y: -10, duration: 1.4, ease: "power2.in" }, 0.2);
      if (instructionEl) {
        moodTl.to(instructionEl, { opacity: 0, duration: 0.45, ease: "power2.in" }, 1.8);
        moodTl.add(() => {
          instructionEl.textContent = "Swipe to cook";
        });
        moodTl.to(instructionEl, { opacity: 1, duration: 0.55, ease: "power2.out" });
      }
      moodTl.to({}, { duration: 0.15 }, 3.1);
    });
  }

  function bounceIn(el: HTMLElement, from: number, onDone?: () => void) {
    const shadow = el.querySelector<HTMLElement>(".drop__shadow");
    const x0 = from * Math.min(window.innerWidth * 0.92, 560);
    const y0 = -window.innerHeight * 0.46;
    gsap.set(el, { x: x0, y: y0, rotation: from * 13, scaleX: 1, scaleY: 1.06, opacity: 0, zIndex: 2 });
    if (shadow) gsap.set(shadow, { opacity: 0, scaleX: 0.2 });
    const tl = gsap.timeline({ onComplete: onDone });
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
    const tl = gsap.timeline({ onComplete: onDone });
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
        if (chapter !== "lineup" || lineupBusy || i === lineupIndex) return;
        goProduct(i);
      });
      dotsWrap.appendChild(btn);
    });
  }

  items.forEach((el) => {
    gsap.set(el, { opacity: 0, y: -40, x: 0 });
  });

  function goProduct(i: number, immediate = false) {
    if (!items.length || !showcase) return;
    i = Math.max(0, Math.min(items.length - 1, i));
    chapter = "lineup";
    setLocked(true);
    setStage(showcase);
    scrollToEl(showcase, true);
    if (pager) pager.hidden = false;

    const prev = shownLineup ? lineupIndex : -1;
    const next = items[i];
    const from = next.dataset.from === "left" ? -1 : 1;

    if (immediate) {
      items.forEach((el, j) => {
        gsap.killTweensOf(el);
        const shadow = el.querySelector<HTMLElement>(".drop__shadow");
        if (j === i) {
          gsap.set(el, { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, scale: 1, opacity: 1, zIndex: 2 });
          if (shadow) gsap.set(shadow, { opacity: 0.48, scaleX: 1 });
        } else {
          gsap.set(el, { opacity: 0, zIndex: 0 });
          if (shadow) gsap.set(shadow, { opacity: 0 });
        }
      });
      lineupIndex = i;
      shownLineup = true;
      lineupBusy = false;
      apiLineup.index = i;
      apiLineup.busy = false;
      updatePager();
      syncDeck();
      return;
    }

    lineupBusy = true;
    apiLineup.busy = true;
    const finish = () => {
      lineupIndex = i;
      shownLineup = true;
      lineupBusy = false;
      apiLineup.index = i;
      apiLineup.busy = false;
      updatePager();
      syncDeck();
    };

    if (prev >= 0 && prev !== i) {
      exitOut(items[prev]);
      bounceIn(next, from, finish);
    } else {
      bounceIn(next, from, finish);
    }
    lineupIndex = i;
    apiLineup.index = i;
    updatePager();
    syncDeck();
  }

  function goHero() {
    chapter = "hero";
    setLocked(true);
    if (pager) pager.hidden = true;
    resetHeroVisual();
    setStage(hero);
    scrollToEl(hero, true);
    syncDeck();
  }

  function goRest(anchor?: HTMLElement) {
    chapter = "rest";
    if (pager) pager.hidden = true;
    setStage(null);
    setLocked(false);
    scrollToEl(anchor ?? story, false);
    syncDeck();
  }

  function goSlide(slide: number, immediate = false) {
    if (slide <= 0) goHero();
    else if (slide === 1) void playMood(immediate);
    else if (slide < 2 + STILLS.length) void goMake(slide - 2, immediate);
    else goProduct(slide - (2 + STILLS.length), immediate);
  }

  function intent(dir: 1 | -1) {
    if (cooldown) return;
    if (chapter === "hero") {
      if (dir === 1) {
        pulse();
        void playMood(false);
      }
      return;
    }
    if (chapter === "mood") {
      if (moodBusy) return;
      if (dir === 1) {
        pulse();
        void goMake(0);
      } else {
        pulse();
        goHero();
      }
      return;
    }
    if (chapter === "make") {
      if (makeBusy) return;
      if (dir === 1) {
        if (makeIndex < STILLS.length - 1) {
          pulse();
          void goMake(makeIndex + 1);
        } else {
          pulse();
          goProduct(0);
        }
      } else if (makeIndex > 0) {
        pulse();
        void goMake(makeIndex - 1);
      } else {
        pulse();
        void playMood(true);
      }
      return;
    }
    if (chapter === "lineup") {
      if (lineupBusy) return;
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
        void goMake(STILLS.length - 1, true);
      }
      return;
    }
  }

  let wheelAcc = 0;
  document.addEventListener(
    "wheel",
    (e) => {
      if (chapter === "rest") {
        if (story && e.deltaY < 0 && window.scrollY <= story.offsetTop + 4) {
          e.preventDefault();
          if (!cooldown) {
            pulse();
            goProduct(items.length - 1, true);
          }
        }
        return;
      }
      e.preventDefault();
      if (makeBusy || lineupBusy || moodBusy || cooldown) return;
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) < 48) return;
      const dir: 1 | -1 = wheelAcc > 0 ? 1 : -1;
      wheelAcc = 0;
      intent(dir);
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
    const now = performance.now();
    if (now - lastGestureAt < 350) return;
    const dx = x - ptrX;
    const dy = y - ptrY;
    const dist = Math.hypot(dx, dy);
    let dir: 1 | -1 = 1;
    if (dist >= 24) {
      dir = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 1 : -1) : dx < 0 ? 1 : -1;
    } else {
      dir = 1;
    }
    if (chapter === "rest") {
      if (dir === -1 && story && window.scrollY <= story.offsetTop + 4) {
        if (!cooldown) {
          pulse();
          goProduct(items.length - 1, true);
        }
      }
      return;
    }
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
    "touchstart",
    (e) => {
      if (shouldIgnore(e.target)) return;
      const touch = e.changedTouches[0];
      if (touch) pointerBegan(touch.clientX, touch.clientY);
    },
    { passive: true },
  );
  document.addEventListener("touchmove", () => undefined, { passive: true });
  document.addEventListener(
    "touchend",
    (e) => {
      if (shouldIgnore(e.target)) return;
      const touch = e.changedTouches[0];
      if (touch) pointerEnded(touch.clientX, touch.clientY);
    },
    { passive: true },
  );

  hero?.addEventListener(
    "click",
    (e) => {
      if (shouldIgnore(e.target)) return;
      if (chapter !== "hero" && chapter !== "mood") return;
      const now = performance.now();
      if (now - lastGestureAt < 350) return;
      lastGestureAt = now;
      intent(1);
    },
    { passive: true },
  );

  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
    const down = e.key === "ArrowDown" || e.key === "PageDown" || e.key === "ArrowRight" || (e.key === " " && !target?.closest("button, a"));
    const up = e.key === "ArrowUp" || e.key === "PageUp" || e.key === "ArrowLeft";
    if (!down && !up) return;
    if (chapter === "rest") {
      if (up && story && window.scrollY <= story.offsetTop + 4) {
        e.preventDefault();
        if (!cooldown) {
          pulse();
          goProduct(items.length - 1, true);
        }
      }
      return;
    }
    e.preventDefault();
    intent(down ? 1 : -1);
  });

  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (!id || id === "#") return;
      const el = document.querySelector<HTMLElement>(id);
      if (!el) return;
      e.preventDefault();
      closeMenu();
      if (id === "#top") goHero();
      else if (id === "#smash") void goMake(makeIndex, true);
      else if (id === "#menu") goProduct(shownLineup ? lineupIndex : 0, shownLineup);
      else goRest(el);
    });
  });

  let last = 0;
  gsap.ticker.add(() => {
    const now = gsap.ticker.time;
    const dt = Math.min(0.05, now - last || 0.016);
    last = now;
    if (fx && chapter === "make") {
      fx.tick(dt);
      fx.draw();
    }
    if (moodFx) {
      moodFx.tick(dt);
      moodFx.draw();
    }
  });

  void (async () => {
    await Promise.all([fx?.preload(), moodFx?.preload()]);
  })();
  preloadStills();

  const win = window as Window & {
    __lenis?: Lenis;
    __deck?: typeof apiDeck;
    __lineup?: typeof apiLineup;
    __chapter?: () => Chapter;
    __goChapter?: (name: Chapter, opts?: { product?: number; immediate?: boolean }) => void;
    __intro?: { play: (immediate?: boolean) => void };
  };
  win.__lenis = lenis;
  win.__deck = apiDeck;
  win.__lineup = apiLineup;
  win.__intro = { play: (immediate = false) => playMood(immediate) };
  win.__chapter = () => chapter;
  win.__goChapter = (name, opts) => {
    if (name === "hero") goHero();
    else if (name === "mood") void playMood(opts?.immediate ?? true);
    else if (name === "make") void goMake(typeof opts?.product === "number" ? opts.product : makeIndex, opts?.immediate ?? true);
    else if (name === "lineup") goProduct(opts?.product ?? lineupIndex, opts?.immediate ?? false);
    else goRest();
  };

  applyCopy(0, true);
  updateMakeChrome(0, true);
  setStage(hero);
  syncDeck();
  window.addEventListener("load", () => ScrollTrigger.refresh());
}
