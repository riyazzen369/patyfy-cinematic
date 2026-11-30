# Patyfy — Taste that lingers

Cinematic, mobile-first site for [Patyfy](https://www.instagram.com/patyfy_/), a smash-burger kitchen in Thillai Nagar, Trichy. The Patyfy logo stays put; one swipe plays the making film as a 23-second timeline. After that, each product is its own swipe, dropped in with a slow physics bounce. `prefers-reduced-motion` is respected.

Live: https://riyazzen369.github.io/patyfy-cinematic/

## Official brand

The circular badge is cropped from the official logo master (white script **patyfy**, tagline **Taste that lingers**, fill **#F01A22**). Letterforms were not redrawn. An SVG trace was not used, because it would change the script. Copy from official posters is used without prices or offers: *Freshly made, golden-brown churros — crispy outside, soft inside, and coated with cinnamon sugar.*; *Pure Milo. Pure Magic.*; *Vitamin M*; *Milo, made better.*

## Making sequence

The making sequence is a continuous 9:16 film, not a slideshow: 160 WebP frames (optical-flow morphs + Ken Burns push + mid-transition rack-focus) drawn to a `<canvas>`. After the hero, a single swipe, wheel or key (debounced) autoplays the film in **23.3 seconds**, with longer holds on each beat and eased transitions. Input is locked while it plays (Lenis stopped); a tiny Skip / Replay control is in the corner. Grill, smash and melt pull heavy smoke/steam sprite layers; each smash fires a puff burst and sizzle sparks, synced to the playhead. Type reveals with a mask and blur-in on each beat. Mobile set (540×968) is **3.09 MB**.

Then the lineup is snap-paged: each swipe advances exactly one product, which drops in alternately from left or right with a ~1.9 s damped spring (three diminishing bounces, subtle squash, a shadow that tightens on landing). The previous item exits gently. Swipe back works. A counter and dots sit at the bottom.

## Making sequence (stills)

The main scroll is a seven-beat, pinned 9:16 film: hold, drop, smash, sear, melt, stack, plated Double Smash. Stills were generated (Gemini), then the bottom-right four-point sparkle watermark was removed with an OpenCV Telea/Navier–Stokes inpaint. They are **not photographs of Patyfy’s kitchen**. Clean masters live in `/workspace/patyfy/ref/burger/`.

## Photography gap

Official storefront, product and poster photographs were described but had not landed on the build machine when this shipped. Food stills below are **free-licensed stock**, graded to sit in the dark cinematic grade. They are not photographs of Patyfy’s kitchen or plated orders. They should be replaced with official images when available.

- Double Smash section: photo via [Pexels 1199960](https://www.pexels.com/photo/1199960/) (Pexels License).
- Loaded Fries section: [Unsplash photo-1573080496219](https://unsplash.com/photos/bb080dd4f877) (Unsplash License).
- Churros section: *Churros - September 2024* by Sarah Stierch (Missvain), [Wikimedia Commons, CC0](https://commons.wikimedia.org/wiki/File:Churros_-_September_2024_-_Sarah_Stierch.jpg).
- Nashville Chicken and Iced Milo are typographic scenes (no stock plate is presented as those dishes).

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
