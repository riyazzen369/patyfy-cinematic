import "./styles.css";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FILM_COUNT = 160;
const BEATS = [0, 22, 44, 66, 88, 110, 132];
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

class FilmScrub {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  frames: (HTMLImageElement | null)[];
  target = 0;
  dir: string;
  ready = false;
  cssW = 540;
  cssH = 968;
  dpr = 1;
  private readyResolvers: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.frames = Array(FILM_COUNT).fill(null);
    const desktop = window.innerWidth >= 768;
    this.dir = desktop ? "./images/film/d" : "./images/film/m";
    this.cssW = desktop ? 720 : 540;
    this.cssH = desktop ? 1290 : 968;
    this.dpr = sizeCanvas(canvas, this.cssW, this.cssH);
  }

  whenReady() {
    if (this.ready) return Promise.resolve();
    return new Promise<void>((resolve) => this.readyResolvers.push(resolve));
  }

  async preload() {
    const keys = [...BEATS, FILM_COUNT - 1];
    await Promise.all(keys.map((i) => this.load(i)));
    this.ready = true;
    this.readyResolvers.splice(0).forEach((fn) => fn());
    for (let i = 0; i < FILM_COUNT; i += 12) {
      const batch: Promise<void>[] = [];
      for (let j = i; j < Math.min(FILM_COUNT, i + 12); j++) {
        if (!this.frames[j]) batch.push(this.load(j));
      }
      await Promise.all(batch);
    }
  }

  async load(i: number) {
    try {
      this.frames[i] = await loadImage(`${this.dir}/${String(i).padStart(3, "0")}.webp`);
    } catch {
      /* keep null; draw() falls back */
    }
  }

  nearest(i: number): HTMLImageElement | null {
    const clamped = Math.max(0, Math.min(FILM_COUNT - 1, i));
    if (this.frames[clamped]) return this.frames[clamped];
    for (let d = 1; d < FILM_COUNT; d++) {
      if (clamped - d >= 0 && this.frames[clamped - d]) return this.frames[clamped - d];
      if (clamped + d < FILM_COUNT && this.frames[clamped + d]) return this.frames[clamped + d];
    }
    return null;
  }

  draw() {
    const f = this.target;
    const i0 = Math.floor(f);
    const img0 = this.nearest(i0);
    if (!img0) return;
    const { cssW: w, cssH: h, ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(img0, 0, 0, w, h);
    const i1 = Math.min(FILM_COUNT - 1, i0 + 1);
    const img1 = this.frames[i1];
    const u = f - i0;
    if (img1 && u > 0.04 && i1 !== i0) {
      ctx.globalAlpha = u;
      ctx.drawImage(img1, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }
}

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
  progress = 0;
  prevFrame = 0;
  time = 0;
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
    const mobile = window.innerWidth < 768;
    const count = mobile ? Math.min(n, 14) : n;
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

  sync(frame: number) {
    // Smash (44–65): a burst the moment the press lands, then pulses
    if (this.prevFrame < 44 && frame >= 44) this.emitBurst();
    if (frame >= 44 && frame < 66) {
      if (Math.floor(frame / 3) !== Math.floor(this.prevFrame / 3)) this.emitBurst();
    }
    // Extra sizzle through sear
    if (frame >= 66 && frame < 88) {
      if (Math.floor(frame) !== Math.floor(this.prevFrame) && Math.floor(frame) % 4 === 0) {
        this.emitSparks(6);
      }
    }
    this.prevFrame = frame;
  }

  inTransition(frame: number) {
    for (const seg of FILM_SEGS) {
      if (seg.ease !== "none" && frame >= seg.from && frame < seg.to) return true;
    }
    return false;
  }

  density(frame: number) {
    // Slow dissolves push a heavier veil of smoke
    if (this.inTransition(frame)) return 0.86;
    if (frame < 18) return 0.18;
    if (frame < 44) return 0.42;
    if (frame < 66) return 0.92; // smash
    if (frame < 88) return 0.8;
    if (frame < 110) return 0.7;
    if (frame < 132) return 0.22;
    return 0.1;
  }

  tick(dt: number) {
    this.time += dt;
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
    const frame = this.progress * (FILM_COUNT - 1);
    const dens = this.density(frame);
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

    // Independent drift — not locked to the film camera
    const driftX = Math.sin(t * 0.23) * w * 0.04;
    const rise = ((t * 28) % (h * 0.25));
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

const FILM_SEGS: { from: number; to: number; dur: number; ease: string }[] = [
  { from: 0, to: 14, dur: 4.2, ease: "none" },
  { from: 14, to: 22, dur: 1.2, ease: "sine.inOut" },
  { from: 22, to: 36, dur: 3.4, ease: "none" },
  { from: 36, to: 44, dur: 1.2, ease: "sine.inOut" },
  { from: 44, to: 58, dur: 4.0, ease: "none" },
  { from: 58, to: 66, dur: 1.2, ease: "sine.inOut" },
  { from: 66, to: 80, dur: 3.4, ease: "none" },
  { from: 80, to: 88, dur: 1.2, ease: "sine.inOut" },
  { from: 88, to: 102, dur: 3.4, ease: "none" },
  { from: 102, to: 110, dur: 1.2, ease: "sine.inOut" },
  { from: 110, to: 124, dur: 2.8, ease: "none" },
  { from: 124, to: 132, dur: 1.2, ease: "sine.inOut" },
  { from: 132, to: 159, dur: 4.2, ease: "none" },
];
const FILM_DURATION = FILM_SEGS.reduce((sum, seg) => sum + seg.dur, 0);

function frameToTime(frame: number) {
  let t = 0;
  for (const seg of FILM_SEGS) {
    if (frame <= seg.to) {
      const span = seg.to - seg.from || 1;
      return t + ((frame - seg.from) / span) * seg.dur;
    }
    t += seg.dur;
  }
  return FILM_DURATION;
}

function timeToFrame(time: number) {
  let t = 0;
  for (const seg of FILM_SEGS) {
    if (time <= t + seg.dur) {
      const u = (time - t) / seg.dur;
      return seg.from + u * (seg.to - seg.from);
    }
    t += seg.dur;
  }
  return FILM_COUNT - 1;
}

function beatIndex(frame: number) {
  let idx = 0;
  for (let i = 0; i < BEATS.length; i++) if (frame >= BEATS[i]) idx = i;
  return idx;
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

type Chapter = "hero" | "mood" | "film" | "lineup" | "rest";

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

  const hero = document.querySelector<HTMLElement>("[data-hero]");
  const make = document.querySelector<HTMLElement>("[data-make]");
  const showcase = document.querySelector<HTMLElement>("[data-showcase]");
  const story = document.querySelector<HTMLElement>("#story");
  const filmCanvas = document.querySelector<HTMLCanvasElement>("[data-film]");
  const fxCanvas = document.querySelector<HTMLCanvasElement>("[data-fx]");
  const ctrlBtn = document.querySelector<HTMLButtonElement>("[data-film-ctrl]");
  const hintEl = document.querySelector<HTMLElement>("[data-film-hint]");
  const pager = document.querySelector<HTMLElement>("[data-pager]");
  const countEl = document.querySelector<HTMLElement>("[data-count]");
  const dotsWrap = document.querySelector<HTMLElement>("[data-dots]");
  const moodEl = document.querySelector<HTMLElement>("[data-hero-mood]");
  const heroFxCanvas = document.querySelector<HTMLCanvasElement>("[data-hero-fx]");
  const instructionEl = document.querySelector<HTMLElement>("[data-hero-instruction]");
  const heroDots = Array.from(document.querySelectorAll<HTMLElement>("[data-hero-dot]"));
  const sweep = document.querySelector<HTMLElement>("[data-sweep]");
  const embersWrap = document.querySelector<HTMLElement>("[data-hero-embers]");

  let chapter: Chapter = "hero";
  let cooldown = false;
  let cookStarting = false;
  let moodTl: gsap.core.Timeline | null = null;
  let filmPlaying = false;
  let filmEnded = false;
  let filmTime = 0;
  let filmTl: gsap.core.Timeline | null = null;
  let copyIdx = 0;
  let lineupIndex = 0;
  let lineupBusy = false;
  let shownLineup = false;

  const film = filmCanvas ? new FilmScrub(filmCanvas) : null;
  const fx = fxCanvas ? new SmokeFX(fxCanvas) : null;
  const moodFx = heroFxCanvas ? new MoodFX(heroFxCanvas) : null;
  const copies = make ? Array.from(make.querySelectorAll<HTMLElement>("[data-copy]")) : [];
  const bar = make?.querySelector<HTMLElement>("[data-progress-bar]");
  const leak = make?.querySelector<HTMLElement>("[data-leak]");
  const poster = make?.querySelector<HTMLElement>("[data-film-poster]");
  const items = showcase ? Array.from(showcase.querySelectorAll<HTMLElement>("[data-drop]")) : [];

  const veil = document.querySelector<HTMLElement>("[data-veil]");
  const stages = [hero, make, showcase].filter(Boolean) as HTMLElement[];

  const api = {
    play: (from = 0) => playFilm(from),
    skip: () => skipFilm(),
    replay: () => replayFilm(),
    seekTime: (t: number) => seekTime(t),
    seekFrame: (f: number) => seekTime(frameToTime(f)),
    timeScale: (n: number) => {
      if (filmTl) filmTl.timeScale(n);
    },
    start: () => startCook(),
    duration: FILM_DURATION,
    time: 0,
    frame: 0,
    playing: false,
    ended: false,
    ready: false,
  };
  const apiLineup = {
    go: (i: number, immediate = false) => goProduct(i, immediate),
    index: 0,
    count: items.length,
    busy: false,
  };

  document.documentElement.classList.add("is-locked");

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

  function applyCopy(i: number, immediate = false) {
    if (!copies.length) return;
    i = Math.max(0, Math.min(copies.length - 1, i));
    if (i === copyIdx && !immediate) return;
    const prev = copyIdx;
    copyIdx = i;
    if (immediate) {
      gsap.set(copies, { opacity: 0, y: 28, filter: "blur(10px)", clipPath: "inset(85% 0 0 0)" });
      gsap.set(copies[i], { opacity: 1, y: 0, filter: "blur(0px)", clipPath: "inset(0% 0 0 0)" });
      return;
    }
    if (copies[prev] && prev !== i) {
      gsap.to(copies[prev], { opacity: 0, y: -18, filter: "blur(8px)", duration: 0.32, ease: "power2.in", overwrite: "auto" });
    }
    gsap.fromTo(
      copies[i],
      { opacity: 0, y: 28, filter: "blur(10px)", clipPath: "inset(85% 0 0 0)" },
      { opacity: 1, y: 0, filter: "blur(0px)", clipPath: "inset(0% 0 0 0)", duration: 0.55, ease: "power2.out", overwrite: "auto" },
    );
  }

  function applyFilmVisual(time: number, immediateCopy = false) {
    filmTime = Math.max(0, Math.min(FILM_DURATION, time));
    const f = timeToFrame(filmTime);
    if (film) film.target = f;
    if (fx) {
      fx.progress = filmTime / FILM_DURATION;
      fx.sync(f);
    }
    if (bar) gsap.set(bar, { scaleX: filmTime / FILM_DURATION });
    if (leak) {
      const p = filmTime / FILM_DURATION;
      const opac = p < 0.15 ? 0.1 : p < 0.3 ? 0.16 : p < 0.45 ? 0.22 : p < 0.6 ? 0.32 : p < 0.75 ? 0.28 : p < 0.88 ? 0.12 : 0.08;
      gsap.set(leak, { opacity: opac });
    }
    applyCopy(beatIndex(f), immediateCopy);
    if (sweep && fx) {
      if (fx.inTransition(f)) {
        const seg = FILM_SEGS.find((s) => s.ease !== "none" && f >= s.from && f <= s.to);
        const u = seg ? (f - seg.from) / (seg.to - seg.from || 1) : 0;
        sweep.style.opacity = String(Math.sin(u * Math.PI) * 0.28);
        sweep.style.transform = `translate3d(${(-36 + u * 80).toFixed(2)}%, 0, 0)`;
      } else {
        sweep.style.opacity = "0";
      }
    }
    api.time = filmTime;
    api.frame = f;
    api.ready = !!film?.ready;
  }

  function setFilmChrome() {
    if (!ctrlBtn || !hintEl) return;
    if (chapter !== "film") {
      ctrlBtn.hidden = true;
      hintEl.hidden = true;
      return;
    }
    if (filmPlaying) {
      ctrlBtn.hidden = false;
      ctrlBtn.textContent = "Skip";
      hintEl.hidden = true;
    } else if (filmEnded) {
      ctrlBtn.hidden = false;
      ctrlBtn.textContent = "Replay";
      hintEl.hidden = false;
    } else {
      ctrlBtn.hidden = true;
      hintEl.hidden = true;
    }
  }

  function killFilmTl() {
    filmTl?.kill();
    filmTl = null;
    filmPlaying = false;
    api.playing = false;
  }

  function playFilm(fromTime = 0) {
    if (!make || !film) return;
    chapter = "film";
    setLocked(true);
    setStage(make);
    scrollToEl(make, true);
    killFilmTl();
    filmEnded = false;
    api.ended = false;
    applyFilmVisual(fromTime, true);
    filmPlaying = true;
    api.playing = true;
    setFilmChrome();

    const remaining = FILM_SEGS.reduce<{ from: number; to: number; dur: number; ease: string; start: number }[]>((acc, seg) => {
      const start = acc.length ? acc[acc.length - 1].start + acc[acc.length - 1].dur : 0;
      acc.push({ ...seg, start });
      return acc;
    }, []).filter((seg) => fromTime < seg.start + seg.dur);

    const proxy = { t: fromTime };
    filmTl = gsap.timeline({
      onUpdate: () => applyFilmVisual(proxy.t, false),
      onComplete: () => {
        filmPlaying = false;
        filmEnded = true;
        api.playing = false;
        api.ended = true;
        applyFilmVisual(FILM_DURATION, false);
        setFilmChrome();
        window.setTimeout(() => {
          if (chapter === "film" && filmEnded && !filmPlaying) goProduct(0);
        }, 900);
      },
    });

    remaining.forEach((seg, i) => {
      const segOrigin = fromTime > seg.start ? fromTime : seg.start;
      const startFrame = timeToFrame(segOrigin);
      const destT = seg.start + seg.dur;
      const dur = Math.max(0.01, destT - segOrigin);
      // If we resume mid-segment, ease linearly for the remainder
      const ease = fromTime > seg.start ? "none" : seg.ease;
      if (i === 0) proxy.t = segOrigin;
      filmTl!.to(proxy, { t: destT, duration: dur, ease }, i === 0 ? 0 : ">");
      void startFrame;
    });
  }

  function skipFilm() {
    if (chapter !== "film") return;
    killFilmTl();
    filmEnded = true;
    api.ended = true;
    applyFilmVisual(FILM_DURATION, true);
    setFilmChrome();
  }

  function replayFilm() {
    playFilm(0);
  }

  function seekTime(t: number) {
    killFilmTl();
    const atEnd = t >= FILM_DURATION - 0.001;
    filmEnded = atEnd;
    api.ended = atEnd;
    applyFilmVisual(t, true);
    setFilmChrome();
  }

  // Hero load-in — logo stays put until the first swipe
  const logo = hero?.querySelector("[data-hero-logo]");
  const kicker = hero?.querySelector("[data-hero-kicker]");
  const scrollCue = hero?.querySelector("[data-hero-scroll]");
  if (hero && logo) {
    gsap.set(logo, { scale: 0.86, opacity: 0 });
    gsap.set([kicker, scrollCue], { opacity: 0, y: 12 });
    if (moodEl) gsap.set(moodEl, { opacity: 0 });
    const intro = gsap.timeline({ defaults: { ease: "power2.out" } });
    intro.to(logo, { scale: 1, opacity: 1, duration: 1.15 }, 0.1);
    if (kicker) intro.to(kicker, { opacity: 1, y: 0, duration: 0.6 }, 0.45);
    if (scrollCue) intro.to(scrollCue, { opacity: 1, y: 0, duration: 0.55 }, 0.7);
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

  function setHeroDots(step: 0 | 1) {
    heroDots.forEach((d, i) => d.classList.toggle("is-on", i === step));
  }

  function resetHeroVisual() {
    moodTl?.kill();
    moodTl = null;
    if (moodFx) moodFx.active = false;
    hero?.classList.remove("is-mood");
    if (moodEl) gsap.set(moodEl, { opacity: 0 });
    if (logo) gsap.set(logo, { scale: 1, opacity: 1, filter: "none" });
    if (kicker) gsap.set(kicker, { opacity: 1, y: 0 });
    if (instructionEl) instructionEl.textContent = "Tap or swipe to cook";
    setHeroDots(0);
  }

  function settleMoodVisual() {
    if (moodFx) {
      moodFx.active = true;
      if (moodFx.time < 1) moodFx.time = 2.4;
    }
    if (moodEl) gsap.set(moodEl, { opacity: 1 });
    if (logo) gsap.set(logo, { scale: 1.1, opacity: 0, filter: "none" });
    if (kicker) gsap.set(kicker, { opacity: 0, y: -10 });
    if (instructionEl) instructionEl.textContent = "Tap or swipe to cook";
    setHeroDots(1);
  }

  function playMood(immediate = false): Promise<void> {
    if (!hero) return Promise.resolve();
    chapter = "mood";
    setLocked(true);
    setStage(hero);
    scrollToEl(hero, true);
    moodTl?.kill();
    hero.classList.add("is-mood");
    if (immediate) {
      settleMoodVisual();
      return Promise.resolve();
    }
    if (moodFx) {
      moodFx.active = true;
      if (moodFx.time < 0.2) moodFx.time = 0.6;
    }
    setHeroDots(1);
    return new Promise((resolve) => {
      moodTl = gsap.timeline({
        onComplete: () => {
          settleMoodVisual();
          resolve();
        },
      });
      if (moodEl) moodTl.to(moodEl, { opacity: 1, duration: 2.4, ease: "power2.inOut" }, 0);
      if (logo) {
        moodTl.to(logo, { scale: 1.1, opacity: 0, duration: 3.1, ease: "power2.inOut" }, 0.15);
      }
      if (kicker) moodTl.to(kicker, { opacity: 0, y: -10, duration: 1.4, ease: "power2.in" }, 0.2);
      if (instructionEl) {
        moodTl.to(instructionEl, { opacity: 0, duration: 0.5, ease: "power2.in" }, 2.2);
      }
      // Hard cap so the film starts even if a tween hangs
      moodTl.to({}, { duration: 0.2 }, 3.0);
    });
  }

  async function startCook() {
    if (cookStarting || filmPlaying) return;
    if (chapter === "film" && !filmEnded) return;
    if (chapter === "lineup" || chapter === "rest") return;
    cookStarting = true;
    setLocked(true);
    showVeil(!!film && !film.ready);
    try {
      const intro = playMood(false);
      const ready = film ? film.whenReady() : Promise.resolve();
      await Promise.all([intro, ready]);
      showVeil(false);
      if (moodFx) moodFx.active = false;
      playFilm(0);
    } finally {
      showVeil(false);
      cookStarting = false;
    }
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
    // total 1.94s — damped spring, 3 diminishing bounces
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
  }

  function goHero() {
    killFilmTl();
    filmPlaying = false;
    api.playing = false;
    chapter = "hero";
    setLocked(true);
    if (pager) pager.hidden = true;
    setFilmChrome();
    resetHeroVisual();
    setStage(hero);
    scrollToEl(hero, true);
  }

  function goMood(immediate = false) {
    killFilmTl();
    filmPlaying = false;
    api.playing = false;
    if (pager) pager.hidden = true;
    setFilmChrome();
    setLocked(true);
    scrollToEl(hero, true);
    playMood(immediate);
  }

  function goFilmEnded() {
    chapter = "film";
    setLocked(true);
    if (pager) pager.hidden = true;
    if (!filmEnded && filmTime <= 0) {
      playFilm(0);
      return;
    }
    if (!filmEnded) skipFilm();
    setFilmChrome();
    setStage(make);
    scrollToEl(make, true);
  }

  function goRest(anchor?: HTMLElement | null) {
    chapter = "rest";
    if (pager) pager.hidden = true;
    setFilmChrome();
    setStage(null);
    setLocked(false);
    scrollToEl(anchor ?? story, false);
  }

  function intent(dir: 1 | -1) {
    if (cooldown) return;
    if (chapter === "hero" || chapter === "mood") {
      if (dir === 1) {
        pulse();
        void startCook();
      }
      return;
    }
    if (chapter === "film") {
      if (filmPlaying) return;
      if (dir === 1) {
        pulse();
        goProduct(0);
      } else {
        pulse();
        goMood(true);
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
          goRest(story);
        }
      } else if (lineupIndex > 0) {
        pulse();
        goProduct(lineupIndex - 1);
      } else {
        pulse();
        goFilmEnded();
      }
      return;
    }
  }

  function pulse() {
    cooldown = true;
    window.setTimeout(() => {
      cooldown = false;
    }, 480);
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
      // preventDefault only on wheel so the page does not fight the locked body;
      // touch uses passive listeners and never calls this.
      e.preventDefault();
      if (filmPlaying || lineupBusy || cooldown || cookStarting) return;
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) < 48) return;
      const dir: 1 | -1 = wheelAcc > 0 ? 1 : -1;
      wheelAcc = 0;
      intent(dir);
    },
    { passive: false },
  );

  // Pointer + touch (all passive). Taps and swipes both start the film on the hero.
  // Do not use scroll events: the body is overflow-locked.
  let ptrX = 0;
  let ptrY = 0;
  let ptrDown = false;
  let lastGestureAt = 0;
  const ignoreSel = "button, a, [data-mobile-nav], [data-film-ctrl], [data-pager], input, textarea";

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
      // Any swipe on the hero starts the film (forward).
      if (chapter === "hero" || chapter === "mood") dir = 1;
    } else {
      // Tap — always advance / start cooking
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
  document.addEventListener(
    "touchmove",
    (e) => {
      // Track only — passive, no preventDefault.
      void e;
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
    const down = e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !target?.closest("button, a"));
    const up = e.key === "ArrowUp" || e.key === "PageUp";
    if (e.key === "Escape" && filmPlaying) {
      e.preventDefault();
      skipFilm();
      return;
    }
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

  ctrlBtn?.addEventListener("click", () => {
    if (filmPlaying) skipFilm();
    else if (filmEnded) replayFilm();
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
      else if (id === "#smash") {
        if (!filmEnded && filmTime <= 0) playFilm(0);
        else goFilmEnded();
      } else if (id === "#menu") goProduct(shownLineup ? lineupIndex : 0, shownLineup);
      else goRest(el);
    });
  });

  let last = 0;
  gsap.ticker.add(() => {
    const now = gsap.ticker.time;
    const dt = Math.min(0.05, now - last || 0.016);
    last = now;
    if (film?.ready) {
      poster?.style.setProperty("opacity", "0");
      film.draw();
    }
    if (fx) {
      fx.tick(dt);
      fx.draw();
    }
    if (moodFx) {
      moodFx.tick(dt);
      moodFx.draw();
    }
  });

  void (async () => {
    const jobs: Promise<unknown>[] = [];
    if (film) jobs.push(film.preload());
    if (fx) jobs.push(fx.preload());
    if (moodFx) jobs.push(moodFx.preload());
    await Promise.all(jobs);
    film?.draw();
  })();

  const win = window as Window & {
    __lenis?: Lenis;
    __film?: typeof api;
    __lineup?: typeof apiLineup;
    __chapter?: () => Chapter;
    __goChapter?: (name: Chapter, opts?: { product?: number; immediate?: boolean }) => void;
    __intro?: { play: (immediate?: boolean) => void };
    __startCook?: () => void;
  };
  win.__lenis = lenis;
  win.__film = api;
  win.__lineup = apiLineup;
  win.__intro = { play: (immediate = false) => playMood(immediate) };
  win.__startCook = () => startCook();
  win.__chapter = () => chapter;
  win.__goChapter = (name, opts) => {
    if (name === "hero") goHero();
    else if (name === "mood") playMood(opts?.immediate ?? true);
    else if (name === "film") {
      if (opts?.immediate) {
        chapter = "film";
        setLocked(true);
        setStage(make);
        scrollToEl(make, true);
        seekTime(typeof opts.product === "number" ? opts.product : filmTime);
      } else if (!filmEnded && filmTime <= 0) playFilm(0);
      else goFilmEnded();
    } else if (name === "lineup") goProduct(opts?.product ?? lineupIndex, opts?.immediate ?? false);
    else goRest();
  };

  applyCopy(0, true);
  setStage(hero);
  window.addEventListener("load", () => ScrollTrigger.refresh());
}
