# Patyfy — Taste that lingers

Cinematic, mobile-first site for [Patyfy](https://www.instagram.com/patyfy_/), a smash-burger kitchen in Thillai Nagar, Trichy. The official logo is slide 1, with a “Swipe to cook” cue. A second swipe opens a smoky, backlit mood. From there each swipe drops in the next photoreal making still — Hold, Drop, Smash, Sear, Melt, Stack, Plate — presented like a movie, not an autoplaying video. After the plate, each product is its own swipe, dropped in with a slow physics bounce. `prefers-reduced-motion` is respected.

Live: https://riyazzen369.github.io/patyfy-cinematic/

## Official brand

The circular badge is cropped from the official logo master (white script **patyfy**, tagline **Taste that lingers**, fill **#F01A22**). Letterforms were not redrawn. An SVG trace was not used, because it would change the script. Copy from official posters is used without prices or offers: *Freshly made, golden-brown churros — crispy outside, soft inside, and coated with cinnamon sugar.*; *Pure Milo. Pure Magic.*; *Vitamin M*; *Milo, made better.*

## Making sequence

The make is a swipe-driven deck of photoreal stills, not a canvas film. Slide 1 is the logo; slide 2 is the smoky intro. Slides 3–9 use the clean 1536×2752 masters (Hold, Drop, Smash, Sear, Melt, Stack, Plate). Each still drops in from above with a slow cinematic ease and a slight settle, then holds a slow Ken Burns drift. A smoke veil and light sweep play between slides; Smash and Sear fire smoke bursts and sizzle sparks. A step title, 01 / 07 counter and progress bar sit on the frame. Swipe back works. Nothing advances without a swipe or tap.

Then the lineup is snap-paged: six items (Double Smash, Chicken Loaded Cheese Fries, Nashville Chicken, Churros, Milo, Iced Milo). Each swipe advances exactly one product, which drops in alternately from left or right with a ~1.9 s damped spring (three diminishing bounces, subtle squash, a shadow that tightens on landing). The previous item exits gently. Swipe back works. A counter and dots sit at the bottom.

The making stills were generated (Gemini), then watermarks were removed with an OpenCV Telea/Navier–Stokes inpaint. They are **not photographs of Patyfy’s kitchen**. Clean masters live in `/workspace/patyfy/ref/burger/`.

## Photography gap

- Double Smash in the lineup uses a rembg cutout of the generated plate still, not a photograph from the Patyfy kitchen.
- Chicken Loaded Cheese Fries, Nashville Chicken (bucket), Churros, Milo and Iced Milo in the lineup are official Patyfy menu stills, dropped in as rembg cutouts. Gemini sparkles and a mute-icon leftover were inpainted or cropped; before/after crops live in `/workspace/patyfy/ref/menu/compare/` and `/workspace/patyfy/ref/menu/v2/compare/`. The red Patyfy badge, script and other official marks were not retouched.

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
