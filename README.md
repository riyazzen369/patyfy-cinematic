# Patyfy — Taste that lingers

Cinematic, mobile-first site for [Patyfy](https://www.instagram.com/patyfy_/), a smash-burger kitchen in Thillai Nagar, Trichy. After the logo intro, a single touch, swipe, wheel or key plays the making sequence by itself — a short cinematic stills movie, not a scroll-scrubbed or playable video.

The intro is the official logo with a “Slide down to cook” cue. One gesture then autoplays the opening film: the owner's AI video (gloved hand, beef ball, smash press, cheese, stack, plated double smash burger), baked to 145 frames at 24 fps and played on a canvas — full-bleed on phones, a centred portrait frame over a blurred backdrop on wide screens.

Live: https://riyazzen369.github.io/patyfy-cinematic/

## Official brand

The circular badge is cropped from the official logo master (white script **patyfy**, tagline **Taste that lingers**, fill **#F01A22**). Letterforms were not redrawn. An SVG trace was not used, because it would change the script. Copy from official posters is used without prices or offers: *Freshly made, golden-brown churros — crispy outside, soft inside, and coated with cinnamon sugar.*; *Pure Milo. Pure Magic.*; *Vitamin M*; *Milo, made better.*

## Making sequence

After the logo, one gesture autoplays the roughly 6-second film (145 frames, 24 fps, speed-ups on the slow parts, baked dissolves over the video's hard cuts). Frames are fetched compressed (AVIF, WebP fallback; a 720×1280 set, or a lighter 540×960 set for small / constrained devices) and only a rolling window is decoded, so memory stays flat. The first frame is already on screen, scroll locks while it plays, there is no scrub bar or player UI, and it rests on the plated, centred Double Smash. The next swipe opens the product lineup. Scrolling back to the top resets the film. `prefers-reduced-motion` stacks seven key stills statically. The video's audio is not used.

Rebuild the frames with `scripts/build-video-film.py` (see HANDOVER.md).

The lineup is snap-paged, not scroll-scrubbed: six items (Double Smash, Chicken Loaded Cheese Fries, Nashville Chicken, Churros, Milo, Iced Milo). Each swipe advances exactly one product, which drops in alternately from the right or left with a ~1.9 s damped spring. Swipe back works. A counter and dots sit at the bottom. There is no Halal item.

The opening film is AI-generated video (supplied by the owner), with a static artefact removed from each frame. It is **not footage of Patyfy’s kitchen**.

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
