import "./styles.css";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FILM_COUNT = 160;
const BEATS = [0, 22, 44, 66, 88, 110, 132];
const MAKE_VIEWS = 13; // ~1.85× the original 7-beat pin
const SHOWCASE_UNIT_VIEWS = 1.25;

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

class FilmScrub {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  frames: (HTMLImageElement | null)[];
  target = 0;
  dir: string;
  ready = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.frames = Array(FILM_COUNT).fill(null);
    const desktop = window.innerWidth >= 768;
    this.dir = desktop ? "./images/film/d" : "./images/film/m";
    canvas.width = desktop ? 720 : 540;
    canvas.height = desktop ? 1290 : 968;
  }

  async preload() {
    const keys = [...BEATS, FILM_COUNT - 1];
    await Promise.all(keys.map((i) => this.load(i)));
    this.ready = true;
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
    const { width: w, height: h } = this.canvas;
    this.ctx.drawImage(img0, 0, 0, w, h);
    const i1 = Math.min(FILM_COUNT - 1, i0 + 1);
    const img1 = this.frames[i1];
    const t = f - i0;
    if (img1 && t > 0.04 && i1 !== i0) {
      this.ctx.globalAlpha = t;
      this.ctx.drawImage(img1, 0, 0, w, h);
      this.ctx.globalAlpha = 1;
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

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true })!;
    const desktop = window.innerWidth >= 768;
    canvas.width = desktop ? 720 : 540;
    canvas.height = desktop ? 1290 : 968;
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
    const { width: w, height: h } = this.canvas;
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
    const { width: w, height: h } = this.canvas;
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

  density(frame: number) {
    // Hold quiet; drop / smash / sear / melt heavy; stack and plate taper
    if (frame < 18) return 0.18;
    if (frame < 44) return 0.42; // drop, steam off the iron
    if (frame < 66) return 0.92; // smash
    if (frame < 88) return 0.8; // sear
    if (frame < 110) return 0.7; // melt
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
    const { width: w, height: h } = this.canvas;
    const ctx = this.ctx;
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
    anchors: true,
  });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });
  gsap.ticker.lagSmoothing(0);
  (window as Window & { __lenis?: Lenis }).__lenis = lenis;

  const hero = document.querySelector("[data-hero]");
  if (hero) {
    const logo = hero.querySelector("[data-hero-logo]");
    const kicker = hero.querySelector("[data-hero-kicker]");
    const scrollCue = hero.querySelector("[data-hero-scroll]");
    const tl = gsap.timeline({
      scrollTrigger: { trigger: hero, start: "top top", end: "bottom bottom", scrub: 1 },
    });
    gsap.set(logo, { scale: 0.82, opacity: 0.4 });
    gsap.set([kicker, scrollCue], { opacity: 0, y: 16 });
    tl.to(logo, { scale: 1, opacity: 1, ease: "none", duration: 0.45 }, 0)
      .to(kicker, { opacity: 1, y: 0, ease: "none", duration: 0.2 }, 0.12)
      .to(scrollCue, { opacity: 1, y: 0, ease: "none", duration: 0.18 }, 0.22)
      .to(logo, { scale: 1.04, ease: "none", duration: 0.55 }, 0.5)
      .to([kicker, scrollCue], { opacity: 0, y: -12, ease: "none", duration: 0.25 }, 0.62)
      .to(logo, { opacity: 0.15, ease: "none", duration: 0.3 }, 0.72);
  }

  const make = document.querySelector<HTMLElement>("[data-make]");
  const filmCanvas = document.querySelector<HTMLCanvasElement>("[data-film]");
  const fxCanvas = document.querySelector<HTMLCanvasElement>("[data-fx]");
  if (make && filmCanvas && fxCanvas) {
    const film = new FilmScrub(filmCanvas);
    const fx = new SmokeFX(fxCanvas);
    const copies = Array.from(make.querySelectorAll<HTMLElement>("[data-copy]"));
    const bar = make.querySelector<HTMLElement>("[data-progress-bar]");
    const leak = make.querySelector<HTMLElement>("[data-leak]");
    const poster = make.querySelector<HTMLElement>("[data-film-poster]");

    gsap.set(copies, { opacity: 0, y: 28, filter: "blur(10px)", clipPath: "inset(85% 0 0 0)" });
    gsap.set(copies[0], { opacity: 1, y: 0, filter: "blur(0px)", clipPath: "inset(0% 0 0 0)" });

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: make,
        start: "top top",
        end: () => "+=" + window.innerHeight * MAKE_VIEWS,
        scrub: 1,
        onUpdate: (self) => {
          const f = self.progress * (FILM_COUNT - 1);
          film.target = f;
          fx.progress = self.progress;
          fx.sync(f);
        },
      },
    });

    const beat = 1;
    const n = copies.length;
    for (let i = 0; i < n; i++) {
      const t0 = i * beat;
      if (i === 0) {
        tl.to(copies[0], { opacity: 1, y: 0, filter: "blur(0px)", clipPath: "inset(0% 0 0 0)", duration: 0.18, ease: "power2.out" }, 0);
      } else {
        tl.to(copies[i], { opacity: 1, y: 0, filter: "blur(0px)", clipPath: "inset(0% 0 0 0)", duration: 0.22, ease: "power2.out" }, t0 + 0.06);
        tl.to(copies[i - 1], { opacity: 0, y: -18, filter: "blur(8px)", duration: 0.16, ease: "power2.in" }, t0);
      }
    }
    if (bar) tl.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: "none", duration: n * beat }, 0);
    if (leak) {
      tl.to(leak, { opacity: 0.1, duration: beat, ease: "none" }, 0)
        .to(leak, { opacity: 0.16, duration: beat, ease: "none" }, beat)
        .to(leak, { opacity: 0.22, duration: beat, ease: "none" }, beat * 2)
        .to(leak, { opacity: 0.32, duration: beat, ease: "none" }, beat * 3)
        .to(leak, { opacity: 0.28, duration: beat, ease: "none" }, beat * 4)
        .to(leak, { opacity: 0.12, duration: beat, ease: "none" }, beat * 5)
        .to(leak, { opacity: 0.08, duration: beat, ease: "none" }, beat * 6);
    }

    const makeST = tl.scrollTrigger;
    (window as Window & { __makeST?: typeof makeST }).__makeST = makeST;

    let last = 0;
    gsap.ticker.add(() => {
      const now = gsap.ticker.time;
      const dt = Math.min(0.05, now - last || 0.016);
      last = now;
      if (film.ready) {
        poster?.style.setProperty("opacity", "0");
        film.draw();
      }
      fx.tick(dt);
      fx.draw();
    });

    void (async () => {
      await Promise.all([film.preload(), fx.preload()]);
      film.draw();
    })();
  }

  const showcase = document.querySelector<HTMLElement>("[data-showcase]");
  if (showcase) {
    const items = Array.from(showcase.querySelectorAll<HTMLElement>("[data-drop]"));
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: showcase,
        start: "top top",
        end: () => "+=" + window.innerHeight * (items.length * SHOWCASE_UNIT_VIEWS),
        scrub: 1,
      },
    });
    items.forEach((el, i) => {
      const from = el.dataset.from === "left" ? -1 : 1;
      const shadow = el.querySelector<HTMLElement>(".drop__shadow");
      const unit = 1;
      const t0 = i * unit;
      gsap.set(el, {
        x: from * Math.min(window.innerWidth * 0.85, 520),
        y: -window.innerHeight * 0.42,
        rotation: from * 16,
        scaleY: 1.08,
        opacity: 0,
      });
      if (shadow) gsap.set(shadow, { opacity: 0, scaleX: 0.25 });
      tl.to(el, { opacity: 1, duration: 0.08, ease: "none" }, t0)
        .to(el, { x: 0, y: 0, rotation: 0, duration: 0.4, ease: "power2.in" }, t0)
        .to(el, { scaleY: 0.8, scaleX: 1.16, duration: 0.07, ease: "power1.out" }, t0 + 0.38)
        .to(el, { scaleY: 1.08, scaleX: 0.94, y: -16, duration: 0.11, ease: "power1.out" }, t0 + 0.45)
        .to(el, { scaleY: 1, scaleX: 1, y: 0, duration: 0.14, ease: "power2.out" }, t0 + 0.56);
      if (shadow) {
        tl.to(shadow, { opacity: 0.55, scaleX: 1, duration: 0.16, ease: "power2.out" }, t0 + 0.38);
      }
      if (i < items.length - 1) {
        tl.to(el, { y: 90, opacity: 0, scale: 0.92, duration: 0.2, ease: "power2.in" }, t0 + 0.84);
        if (shadow) tl.to(shadow, { opacity: 0, scaleX: 0.3, duration: 0.16 }, t0 + 0.84);
      }
    });
    const showST = tl.scrollTrigger;
    (window as Window & { __showST?: typeof showST }).__showST = showST;
  }

  document.querySelectorAll<HTMLElement>("[data-scene]").forEach((scene) => {
    const img = scene.querySelector("[data-zoom]");
    const copy = scene.querySelector("[data-copy]");
    if (img) {
      gsap.fromTo(img, { scale: 1.12 }, {
        scale: 1, ease: "none",
        scrollTrigger: { trigger: scene, start: "top bottom", end: "bottom top", scrub: 1 },
      });
    }
    if (copy) {
      gsap.fromTo(copy, { opacity: 0, y: 36 }, {
        opacity: 1, y: 0, ease: "none",
        scrollTrigger: { trigger: scene, start: "top 70%", end: "top 20%", scrub: 1 },
      });
    }
  });

  document.querySelectorAll<HTMLElement>(".story, .visit").forEach((el) => {
    const copy = el.querySelector("[data-copy]") ?? el;
    gsap.fromTo(copy, { opacity: 0, y: 28 }, {
      opacity: 1, y: 0, ease: "none",
      scrollTrigger: { trigger: el, start: "top 75%", end: "top 35%", scrub: 1 },
    });
  });

  window.addEventListener("load", () => ScrollTrigger.refresh());
}
