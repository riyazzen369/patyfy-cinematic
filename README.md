# Patyfy — Taste that lingers

Cinematic, mobile-first site for [Patyfy](https://www.instagram.com/patyfy_/), a smash-burger kitchen in Thillai Nagar, Trichy. After the logo intro, a single touch, swipe, wheel or key plays the making sequence by itself — a short cinematic stills movie, not a scroll-scrubbed or playable video.

The intro is the official logo with a “Slide down to cook” cue. One gesture then autoplays a real-time WebGL film (8 key stills with live camera moves, zoom-through transitions, steam and sparks) — seven photoreal beats with in-between push-ins and optical-flow blends, continuous camera, steam, and no stops between shots.

Live: https://riyazzen369.github.io/patyfy-cinematic/

## Official brand

The circular badge is cropped from the official logo master (white script **patyfy**, tagline **Taste that lingers**, fill **#F01A22**). Letterforms were not redrawn. An SVG trace was not used, because it would change the script. Copy from official posters is used without prices or offers: *Freshly made, golden-brown churros — crispy outside, soft inside, and coated with cinnamon sugar.*; *Pure Milo. Pure Magic.*; *Vitamin M*; *Milo, made better.*

## Making sequence

After the logo, one gesture autoplays a 37-frame cinematic make (the seven master beats plus mild centred push-ins and optical-flow/dissolve bridges) on a canvas flipbook. Frames are preloaded and decoded first, then drawn at display refresh with overlapping blends and one unbroken push-in, so the motion reads as continuous film rather than a slideshow. The sequence lasts about 6.5 seconds, has no scrub bar or player UI, and locks scroll until it rests on the plated, centred Double Smash. The next swipe opens the product lineup. Scrolling back to the top resets the movie so it can play again. Sequence frames are AVIF and WebP at 720 and 1080 wide. `prefers-reduced-motion` unpins the scenes and stacks the seven master beats statically.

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
