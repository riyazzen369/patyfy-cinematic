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
    const w = this.cssW,
      h = this.cssH;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.active || !this.smoke.length) return;
    const t = this.time;
    const drawLayer = (
      seq: HTMLImageElement[],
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
    drawLayer(this.smoke, w * 0.62 + driftX * 0.4, h * 0.74 - rise * 0.15, 1.3, 0.4, 7);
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
    lerp: touchy ? 0.12 : 0.08,
    syncTouch: touchy,
    syncTouchLerp: 0.14,
    touchInertiaExponent: 1.35,
    touchMultiplier: 1,
    smoothWheel: true,
    wheelMultiplier: 0.85,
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
    if (ric) ric(bootMood, { timeout: 1800 });
    else setTimeout(bootMood, 900);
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
  let makeST: ScrollTrigger | undefined;

  if (hero) {
    const logo = hero.querySelector("[data-hero-logo]");
    const kicker = hero.querySelector("[data-hero-kicker]");
    const scrollCue = hero.querySelector("[data-hero-scroll]");
    const moodEl = hero.querySelector<HTMLElement>("[data-hero-mood]");
    const syncMood = (self: ScrollTrigger) => {
      hero.classList.toggle("is-mood", self.progress >= 0.36);
      if (moodFx) moodFx.active = self.progress >= 0.32;
    };
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: hero,
        start: "top top",
        end: "bottom bottom",
        scrub: 1.2,
        onUpdate: syncMood,
        onEnter: syncMood,
        onEnterBack: syncMood,
        onLeave: syncMood,
      },
    });
    gsap.set(logo, { scale: 1, opacity: 1 });
    gsap.set([kicker, scrollCue], { opacity: 1, y: 0 });
    if (moodEl) gsap.set(moodEl, { opacity: 0 });
    tl.to(logo, { scale: 1.04, ease: "none", duration: 0.38 }, 0)
      .to(moodEl, { opacity: 1, ease: "none", duration: 0.42 }, 0.38)
      .to(logo, { scale: 1.12, opacity: 0, ease: "none", duration: 0.42 }, 0.42)
      .to(kicker, { opacity: 0, y: -14, ease: "none", duration: 0.28 }, 0.48)
      .to(scrollCue, { opacity: 0, y: -10, ease: "none", duration: 0.28 }, 0.7)
      .add(() => undefined, 1);
    heroST = tl.scrollTrigger ?? undefined;
  }

  const make = document.querySelector<HTMLElement>("[data-make]");
  if (make) {
    const shots = Array.from(make.querySelectorAll<HTMLElement>("[data-shot]"));
    const copies = Array.from(make.querySelectorAll<HTMLElement>("[data-copy]"));
    const bar = make.querySelector<HTMLElement>("[data-progress-bar]");
    const smoke = make.querySelector<HTMLElement>("[data-make-smoke], .make__smoke");
    const embers = make.querySelector<HTMLElement>("[data-embers]");
    if (embers) seedEmbers(embers);

    const warmShot = (i: number) => {
      if (i < 0 || i >= shots.length) return;
      const img = shots[i].querySelector("img");
      if (img && img.loading === "lazy") img.loading = "eager";
    };
    shots.forEach((shot, i) => {
      const img = shot.querySelector("img");
      if (!img) return;
      img.decoding = "async";
      if (i >= 2) img.loading = "lazy";
    });
    warmShot(0);
    warmShot(1);

    const markLiveShots = (progress = 0) => {
      const idx = Math.max(0, Math.min(shots.length - 1, Math.floor(progress * shots.length)));
      shots.forEach((shot, i) => {
        const live = Math.abs(i - idx) <= 1;
        shot.classList.toggle("is-animating", live);
        shot.querySelector(".make__kb")?.classList.toggle("is-animating", live);
        if (live || i === idx + 2) warmShot(i);
      });
    };

    gsap.set(shots, { opacity: 0, y: 0 });
    gsap.set(shots[0], { opacity: 1, y: 0, zIndex: 1 });
    gsap.set(copies, { opacity: 0, y: 22 });
    if (copies[0]) gsap.set(copies[0], { opacity: 1, y: 0 });
    const kbs = shots.map((s) => s.querySelector<HTMLElement>(".make__kb") ?? s);
    kbs.forEach((kb, i) => {
      if (i % 2 === 0) gsap.set(kb, { scale: 1.08, x: 0, y: 0 });
      else gsap.set(kb, { scale: 1.04, x: 6, y: 0 });
    });

    const n = shots.length;
    const beat = 1;
    const fade = 0.52;
    const hold = 0.9;
    const makeSpan = () => window.innerHeight * (n + hold);
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: make,
        start: "top top",
        end: () => "+=" + makeSpan(),
        scrub: 1.2,
        onUpdate: (self) => {
          markLiveShots(self.progress);
          if (self.progress >= 0.7) {
            const firstProduct = document.querySelector<HTMLImageElement>("[data-drop] img");
            if (firstProduct && firstProduct.loading === "lazy") firstProduct.loading = "eager";
          }
          if (self.progress >= 0.97) {
            (window as Window & { __maybeHold?: () => void }).__maybeHold?.();
          }
        },
        onLeave: () => {
          (window as Window & { __maybeHold?: () => void }).__maybeHold?.();
        },
      },
    });

    for (let i = 0; i < n; i++) {
      const t0 = i * beat;
      const kb = kbs[i];
      if (kb) {
        if (i === n - 1) {
          tl.fromTo(kb, { scale: 1.08, x: 0, y: 0 }, { scale: 1.03, x: 0, y: 0, ease: "none", duration: beat + hold }, t0);
        } else if (i % 2 === 0) {
          tl.fromTo(kb, { scale: 1.08, x: 0, y: 0 }, { scale: 1.02, x: 0, y: 0, ease: "none", duration: beat }, t0);
        } else {
          tl.fromTo(kb, { scale: 1.04, x: 6, y: 0 }, { scale: 1.1, x: -5, y: 0, ease: "none", duration: beat }, t0);
        }
      }
      const beatIndex = Number(shots[i].dataset.beat ?? Math.floor(i / 2));
      if (i === 0) {
        if (copies[0]) tl.to(copies[0], { opacity: 1, y: 0, duration: fade * 0.4, ease: "none" }, 0);
      } else {
        tl.set(shots[i], { zIndex: i + 1 }, t0);
        tl.fromTo(
          shots[i],
          { opacity: 0, y: "-16%" },
          { opacity: 1, y: "0%", duration: fade, ease: "none" },
          t0,
        );
        tl.to(shots[i - 1], { opacity: 0, y: "8%", duration: fade, ease: "none" }, t0);
        const prevBeat = Number(shots[i - 1].dataset.beat ?? Math.floor((i - 1) / 2));
        if (beatIndex !== prevBeat && copies[beatIndex] && copies[prevBeat]) {
          tl.to(copies[beatIndex], { opacity: 1, y: 0, duration: fade, ease: "none" }, t0);
          tl.to(copies[prevBeat], { opacity: 0, y: -16, duration: fade * 0.85, ease: "none" }, t0);
        }
      }
    }

    if (bar) {
      tl.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: "none", duration: (n - 1) * beat + fade }, 0);
    }
    tl.to({}, { duration: hold }, n);

    makeST = tl.scrollTrigger ?? undefined;

    if (smoke) {
      const smokeLevels = [0.14, 0.18, 0.24, 0.28, 0.32, 0.34, 0.28, 0.24, 0.2, 0.18, 0.12, 0.1, 0.08, 0.06];
      smokeLevels.forEach((op, i) => {
        if (i < n) tl.to(smoke, { opacity: op, duration: beat, ease: "none" }, i * beat);
      });
      tl.to(smoke, { opacity: 0.05, duration: hold, ease: "none" }, n);
      gsap.to(smoke, {
        y: -48,
        x: 16,
        ease: "none",
        scrollTrigger: {
          trigger: make,
          start: "top top",
          end: () => "+=" + makeSpan(),
          scrub: 1.2,
        },
      });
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

  function plateY() {
    if (!makeST) return 0;
    // Well inside the sticky range, after the plated burger has fully landed (fade ends ~0.91).
    const p = 0.985;
    return makeST.start + (makeST.end - makeST.start) * p;
  }

  let snappingPlate = false;
  function snapPlate() {
    if (snappingPlate) return;
    const y = plateY();
    if (Math.abs((window.scrollY || 0) - y) < 1) return;
    snappingPlate = true;
    lenis.scrollTo(y, { immediate: true, force: true });
    window.scrollTo(0, y);
    if (makeST) {
      makeST.scroll(y);
      const tw = makeST.getTween?.();
      if (tw) tw.progress(1);
      if (makeST.animation) makeST.animation.progress(1);
    }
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

  function holdPlate() {
    if (plateReleased || mode === "lineup") return;
    if (performance.now() < gateCoolUntil) return;
    const already = plateHeld;
    plateHeld = true;
    plateReleased = false;
    mode = "make";
    snapPlate();
    setPlateHold(true);
    if (!already) {
      plateArmed = false;
      window.setTimeout(() => {
        if (plateHeld && mode !== "lineup") plateArmed = true;
      }, 400);
    }
  }

  function releasePlateBack() {
    if (!plateHeld) return;
    plateHeld = false;
    plateArmed = false;
    plateReleased = false;
    mode = "scroll";
    setPlateHold(false);
    gateCoolUntil = performance.now() + 420;
    const y = Math.max(0, plateY() - Math.round(window.innerHeight * 0.18));
    lenis.start();
    lenis.scrollTo(y, { duration: 0.4 });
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
    setLocked(false);
    setStage(null);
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

  function maybeHoldFromScroll() {
    if (plateReleased || mode === "lineup" || mode === "rest") return;
    if (!makeST || performance.now() < gateCoolUntil) return;
    if (makeST.progress >= 0.96 || window.scrollY >= plateY() - 1) holdPlate();
  }

  lenis.on("scroll", () => {
    ScrollTrigger.update();
    maybeHoldFromScroll();
    if (plateHeld && mode !== "lineup") snapPlate();
  });
  window.addEventListener(
    "scroll",
    () => {
      if (plateHeld && mode !== "lineup") snapPlate();
    },
    { passive: true },
  );

  let wheelAcc = 0;
  document.addEventListener(
    "wheel",
    (e) => {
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
      // Kill leftover momentum as the plated burger lands, before it can fling into the lineup.
      if (makeST && e.deltaY > 0 && makeST.progress >= 0.96) {
        e.preventDefault();
        holdPlate();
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
    if (!(plateHeld || mode === "lineup" || mode === "rest")) return;
    const now = performance.now();
    if (now - lastGestureAt < 350) return;
    const dx = x - ptrX;
    const dy = y - ptrY;
    const dist = Math.hypot(dx, dy);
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
      if (plateHeld || mode === "lineup") e.preventDefault();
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
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      if (plateHeld || mode === "lineup") {
        e.preventDefault();
        intent(1);
      }
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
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
        plateReleased = false;
        plateHeld = false;
        mode = "scroll";
        setPlateHold(false);
        if (make) lenis.scrollTo(make, { duration: 0.9 });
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
    if (plateHeld) return "make";
    const y = window.scrollY || 0;
    if (heroST && y < heroST.end - 8) return heroST.progress < 0.42 ? "hero" : "mood";
    if (makeST && y <= makeST.end + 2) return "make";
    return "rest";
  }

  function seekST(st: ScrollTrigger | undefined, progress: number, immediate = true) {
    if (!st) return;
    const p = Math.max(0, Math.min(1, progress));
    const y = st.start + (st.end - st.start) * p;
    if (immediate) {
      lenis.scrollTo(y, { immediate: true, force: true });
      window.scrollTo(0, y);
      st.scroll(y);
      ScrollTrigger.update();
      const tw = st.getTween?.();
      if (tw) tw.progress(1);
      if (st.animation) st.animation.progress(p);
    } else {
      lenis.scrollTo(y);
    }
    if (st === makeST && p >= 0.97) holdPlate();
    else if (st === makeST && p < 0.96) {
      plateReleased = false;
    }
  }

  const win = window as Window & {
    __lenis?: Lenis;
    __makeST?: ScrollTrigger;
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
  };
  win.__lenis = lenis;
  win.__makeST = makeST;
  win.__heroST = heroST;
  win.__lineup = apiLineup;
  win.__chapter = chapter;
  win.__seekMake = (p, immediate = true) => seekST(makeST, p, immediate);
  win.__seekHero = (p, immediate = true) => seekST(heroST, p, immediate);
  win.__seekMakeShot = (index, phase = 1) => {
    if (!makeST) return;
    const fade = 0.52;
    const n = document.querySelectorAll("[data-make] [data-shot]").length;
    const hold = 0.9;
    const t = index <= 0 ? 0 : (phase <= 0 ? index : index + Math.min(1, phase) * fade);
    const dur = n + hold;
    seekST(makeST, Math.max(0, Math.min(1, t / dur)), true);
  };
  win.__plateHeld = () => plateHeld;
  win.__holdPlate = () => {
    seekST(makeST, 1, true);
    holdPlate();
  };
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
  win.__maybeHold = maybeHoldFromScroll;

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
