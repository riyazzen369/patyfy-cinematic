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

function seedEmbers(root: HTMLElement) {
  const count = window.innerWidth < 768 ? 12 : 18;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const el = document.createElement("span");
    el.className = "make__ember";
    el.style.left = `${8 + Math.random() * 84}%`;
    el.style.setProperty("--drift", `${(Math.random() * 40 - 20).toFixed(1)}px`);
    el.style.animationDelay = `${(Math.random() * 4.6).toFixed(2)}s`;
    el.style.animationDuration = `${4.2 + Math.random() * 2.4}s`;
    el.style.width = el.style.height = `${2 + Math.round(Math.random() * 2)}px`;
    frag.appendChild(el);
  }
  root.appendChild(frag);
}

if (reduced) {
  document.documentElement.classList.add("is-reduced");
} else {
  initMotion();
}

function initMotion() {
  const lenis = new Lenis({
    lerp: window.innerWidth < 768 ? 0.1 : 0.08,
    smoothWheel: true,
    wheelMultiplier: 0.9,
    touchMultiplier: 1.15,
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
      scrollTrigger: {
        trigger: hero,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.65,
      },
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
  if (make) {
    const shots = Array.from(make.querySelectorAll<HTMLElement>("[data-shot]"));
    const copies = Array.from(make.querySelectorAll<HTMLElement>("[data-copy]"));
    const imgs = shots.map((s) => s.querySelector<HTMLElement>(".make__img"));
    const bar = make.querySelector<HTMLElement>("[data-progress-bar]");
    const smoke = make.querySelector<HTMLElement>(".make__smoke");
    const embers = make.querySelector<HTMLElement>("[data-embers]");
    if (embers) seedEmbers(embers);

    // Warm the remaining frames once the pin is near.
    shots.forEach((shot) => {
      const img = shot.querySelector("img");
      if (img) img.loading = "eager";
    });

    gsap.set(shots, { opacity: 0 });
    gsap.set(shots[0], { opacity: 1 });
    gsap.set(copies, { opacity: 0, y: 22 });
    gsap.set(copies[0], { opacity: 1, y: 0 });
    imgs.forEach((img) => {
      if (img) gsap.set(img, { scale: 1.14, y: 18 });
    });

    const n = shots.length;
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: make,
        start: "top top",
        end: () => "+=" + window.innerHeight * n,
        scrub: 0.5,
      },
    });

    // Each beat occupies 1 unit; crossfade overlaps the first 0.2 of the next.
    const beat = 1;
    const fade = 0.2;

    for (let i = 0; i < n; i++) {
      const t0 = i * beat;
      const img = imgs[i];
      if (img) {
        tl.fromTo(
          img,
          { scale: 1.14, y: 18 },
          { scale: 1.02, y: 0, ease: "none", duration: beat },
          t0,
        );
      }
      if (i === 0) {
        tl.to(copies[0], { opacity: 1, y: 0, duration: fade * 0.6, ease: "none" }, 0);
      } else {
        tl.to(shots[i], { opacity: 1, duration: fade, ease: "none" }, t0);
        tl.to(copies[i], { opacity: 1, y: 0, duration: fade, ease: "none" }, t0);
        tl.to(shots[i - 1], { opacity: 0, duration: fade, ease: "none" }, t0);
        tl.to(copies[i - 1], { opacity: 0, y: -16, duration: fade * 0.85, ease: "none" }, t0);
      }
    }

    if (bar) {
      tl.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: "none", duration: n * beat }, 0);
    }
    const makeST = tl.scrollTrigger;
    (window as Window & { __makeST?: typeof makeST }).__makeST = makeST;
    if (smoke) {
      // Smoke lifts more on drop / smash / sear / melt (beats 1–4).
      const smokeLevels = [0.14, 0.24, 0.3, 0.26, 0.2, 0.12, 0.06];
      smokeLevels.forEach((op, i) => {
        tl.to(smoke, { opacity: op, duration: beat, ease: "none" }, i * beat);
      });
      gsap.to(smoke, {
        y: -36,
        x: 12,
        ease: "none",
        scrollTrigger: {
          trigger: make,
          start: "top top",
          end: () => "+=" + window.innerHeight * n,
          scrub: 0.8,
        },
      });
    }
  }

  document.querySelectorAll<HTMLElement>("[data-scene]").forEach((scene) => {
    const img = scene.querySelector("[data-zoom]");
    const copy = scene.querySelector("[data-copy]");
    if (img) {
      gsap.fromTo(
        img,
        { scale: 1.12 },
        {
          scale: 1,
          ease: "none",
          scrollTrigger: {
            trigger: scene,
            start: "top bottom",
            end: "bottom top",
            scrub: 0.7,
          },
        },
      );
    }
    if (copy) {
      gsap.fromTo(
        copy,
        { opacity: 0, y: 36 },
        {
          opacity: 1,
          y: 0,
          ease: "none",
          scrollTrigger: {
            trigger: scene,
            start: "top 70%",
            end: "top 20%",
            scrub: 0.6,
          },
        },
      );
    }
  });

  document.querySelectorAll<HTMLElement>("[data-type-scene], [data-halal], .story, .visit").forEach((el) => {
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
          scrub: 0.6,
        },
      },
    );
  });

  window.addEventListener("load", () => ScrollTrigger.refresh());
}
