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

  // Sync Lenis to GSAP's ticker — one rAF loop, 60fps.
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
