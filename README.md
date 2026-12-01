# Patyfy — Taste that lingers

Cinematic, mobile-first site for [Patyfy](https://www.instagram.com/patyfy_/), a smash-burger kitchen in Thillai Nagar, Trichy. Native smooth scroll (Lenis + GSAP ScrollTrigger) pins 100dvh scenes and scrubs them as the finger moves — and stops when the finger stops. There is no autoplay and no paged slideshow.

The first two scroll scenes are the official logo with a “Slide down to cook” cue, then a smoky, backlit intro. The make that follows is a continuous, overlapping drop and crossfade through photoreal stills, with Ken Burns, parallax smoke and ember veils tied to scroll.

Live: https://riyazzen369.github.io/patyfy-cinematic/

## Official brand

The circular badge is cropped from the official logo master (white script **patyfy**, tagline **Taste that lingers**, fill **#F01A22**). Letterforms were not redrawn. An SVG trace was not used, because it would change the script. Copy from official posters is used without prices or offers: *Freshly made, golden-brown churros — crispy outside, soft inside, and coated with cinnamon sugar.*; *Pure Milo. Pure Magic.*; *Vitamin M*; *Milo, made better.*

## Making sequence

Fourteen coverage stills sit in one sticky theatre. The seven master beats — Hold, Drop, Smash, Sear, Melt, Stack, Plate — are joined by seven in-between framings cropped from those masters (a hold macro, the ball in fall, a smoke-wreathed press, a sear-crust close-up, a cheese-drip macro, the bun crown descending, a tighter plate). Each incoming still drops or slides down into the next with a long overlapping crossfade. Subjects are framed to the visual centre of the 9:16 stage (below the header, above the title band). Scroll is smoothed with Lenis (touch uses syncTouch and a slightly snappier lerp so the finger isn’t laggy or floaty) and ScrollTrigger scrub 1.2, so motion is continuous with the finger, and the sequence ends with a hard stop on the plated Double Smash — momentum cannot fling past it; a deliberate swipe is required to leave. Stills are served as responsive AVIF and WebP (720/1080/1440) with lazy loading; in-between crops were taken from the full-res masters and upscaled with Real-ESRGAN when the native crop was under 1440px. `prefers-reduced-motion` unpins the scenes and stacks the seven master beats statically.

The lineup is snap-paged, not scroll-scrubbed: six items (Double Smash, Chicken Loaded Cheese Fries, Nashville Chicken, Churros, Milo, Iced Milo). Each swipe advances exactly one product, which drops in alternately from the right or left with a ~1.9 s damped spring. Swipe back works. A counter and dots sit at the bottom. There is no Halal item.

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

Motion is built for phones first (reference 390×844, also 412×915, 360px, and landscape). Type and spacing use `clamp()` and safe-area insets. Production is a static Vite build on GitHub Pages. There is no CNAME file.
