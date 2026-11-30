# Patyfy — Taste that lingers

Cinematic, mobile-first site for [Patyfy](https://www.instagram.com/patyfy_/), a smash-burger kitchen in Thillai Nagar, Trichy. The Patyfy logo stays put with a “Swipe twice to cook” cue. The first swipe dissolves the logo into a smoky, backlit mood; the second starts a slower ~33-second making film. After that, each product is its own swipe, dropped in with a slow physics bounce. `prefers-reduced-motion` is respected.

Live: https://riyazzen369.github.io/patyfy-cinematic/

## Official brand

The circular badge is cropped from the official logo master (white script **patyfy**, tagline **Taste that lingers**, fill **#F01A22**). Letterforms were not redrawn. An SVG trace was not used, because it would change the script. Copy from official posters is used without prices or offers: *Freshly made, golden-brown churros — crispy outside, soft inside, and coated with cinnamon sugar.*; *Pure Milo. Pure Magic.*; *Vitamin M*; *Milo, made better.*

## Making sequence

The making sequence is a continuous 9:16 film, not a slideshow: 160 WebP frames (optical-flow morphs + Ken Burns push + mid-transition rack-focus) drawn to a `<canvas>`. Two swipes open the film: the first dissolves the badge into warm rim light, volumetric haze and drifting smoke; the second autoplays the film in **32.6 seconds**, with long holds on each beat and slow smoke-veiled dissolves. Input is locked while it plays (Lenis stopped); a tiny Skip / Replay control is in the corner. Grill, smash and melt pull heavy smoke/steam sprite layers; each smash fires a puff burst and sizzle sparks, synced to the playhead. Type reveals with a mask and blur-in on each beat. Mobile set (540×968) is **3.09 MB**.

Then the lineup is snap-paged: each swipe advances exactly one product, which drops in alternately from left or right with a ~1.9 s damped spring (three diminishing bounces, subtle squash, a shadow that tightens on landing). The previous item exits gently. Swipe back works. A counter and dots sit at the bottom.

## Making sequence (stills)

The main scroll is a seven-beat, pinned 9:16 film: hold, drop, smash, sear, melt, stack, plated Double Smash. Stills were generated (Gemini), then the bottom-right four-point sparkle watermark was removed with an OpenCV Telea/Navier–Stokes inpaint. They are **not photographs of Patyfy’s kitchen**. Clean masters live in `/workspace/patyfy/ref/burger/`.

## Photography gap

Official storefront, product and poster photographs were described but had not landed on the build machine when this shipped. Food stills below are **free-licensed stock**, graded to sit in the dark cinematic grade. They are not photographs of Patyfy’s kitchen or plated orders. They should be replaced with official images when available.

- Double Smash section: photo via [Pexels 1199960](https://www.pexels.com/photo/1199960/) (Pexels License).
- Chicken Loaded Cheese Fries, Churros (official poster), Milo and Iced Milo in the lineup are official Patyfy menu stills. Gemini sparkles and a mute-icon screenshot leftover were inpainted or cropped; before/after crops live in `/workspace/patyfy/ref/menu/compare/`. The red Patyfy sticker and other official marks were not retouched.
- Nashville Chicken and Halal remain typographic (no official stills for those items).

## Visit

Thillai Nagar / Salai Rd Ext, Trichy. 5 PM – 12 AM daily. [Google Maps](https://www.google.com/maps/search/?api=1&query=Patyfy+Thillai+Nagar+Salai+Road+Tiruchirappalli).

## Develop

```bash
npm install
npm run dev
npm run build
npm run preview
npx playwright install chromium
npm test
```

Motion is built for phones first (reference 390×844 at 60fps). Production is a static Vite build on GitHub Pages. There is no CNAME file.
