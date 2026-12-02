# Patyfy cinematic — Claude handover

Last updated: 2026-12-03, ~00:50 IST (Asia/Calcutta)  
Head at handover: the “AI-video opening film” commit on `main` (see `git log`; it is the commit after `3b7f1bf`)  
Client: Riyaz, for **Patyfy**.

This file is the brief for continuing the work in Claude Code (a copy lives at `CLAUDE.md`). Read it before changing the site.

---

## Project summary

Patyfy is a smash-burger kitchen in **Thillai Nagar / Salai Rd Ext, Trichy**. Hours are **5 PM – 12 AM, every day**. Tagline: **Taste that lingers**. Instagram: [https://www.instagram.com/patyfy_/](https://www.instagram.com/patyfy_/). Official brand fill is **#F01A22**.

The goal is a **mobile-first, 9:16, photoreal, cinematic marketing site** — not a basic brochure. Designed phone-first (reference 390×844; also 412×915, 360, and landscape). It should feel like a short film: logo intro, one-touch making sequence, a hard stop on the plated burger, then a bouncy product lineup, then visit details.

- Live: [https://riyazzen369.github.io/patyfy-cinematic/](https://riyazzen369.github.io/patyfy-cinematic/)
- Repo: [https://github.com/riyazzen369/patyfy-cinematic](https://github.com/riyazzen369/patyfy-cinematic)
- Local project: `/workspace/patyfy-cinematic` (Vite `base` is `"./"` so GitHub project Pages works).

---

## Hard rules — do not break these

1. **No offers or prices.** Do not invent promotions, rupees, dollars, or “from ₹…” copy.
2. **Never redraw or alter the official logo.** It is cropped from the official badge (white script *patyfy*, tagline *Taste that lingers*, fill #F01A22). Do not trace it to SVG, do not recolour the mark, do not retouch official script or badges on menu stills.
3. **No CNAME file.** This is a GitHub project Pages site, not a custom domain.
4. **Never commit secrets or tokens** (GitHub tokens, `HF_TOKEN`, API keys, `.env`). Never print `HF_TOKEN` in logs, commits, or chat.
5. **The product lineup bounce is approved. Do not change it.** The user has repeatedly said the bouncy product review is great. Leave `bounceIn` / `exitOut` / snap-paging / 6 items / L/R alternation alone unless they explicitly ask to change the lineup motion.
6. **Do not invent official kitchen or storefront photographs.** Making stills are generated (Gemini) and labelled as such in the credits. Do not pretend they were shot at Patyfy.
7. **No Argentine Paty branding.** This is the Trichy kitchen, not the Argentine chain.
8. **Do not push `.github/workflows/pages.yml`.** The GitHub token lacks `workflow` scope. A local copy may exist under `/workspace/patyfy-cinematic/docs/` (gitignored). Deploy by force-pushing `dist` to `gh-pages` instead (see Deploy).
9. **rembg:** only use the already-present `isnet-general-use` model. Do not download `bria-rmbg` or other new weights.
10. **The raw-ball beat is permanent.** The gloved hand holding / dropping the raw beef ball must always open the making film, right before the press (Hold, Drop and Smash beats). In the current AI-video film that is clip 1 (`hold-drop`, source frames 1–60). If the film is rebuilt or re-timed, keep this beat first. The old generated still (`02c-ball.jpg`) is retired.
11. **The video's static artefact must stay removed.** `burger-ai.mp4` has a pale vertical bar baked into the bottom-right (x≈887–912, y≥1700 of 1080×1920) in every frame. `scripts/build-video-film.py` paints it out per frame; never ship frames made without that step. No audio from the video is used (the site has no sound).

---

## Tech stack and setup

| Piece | Version / notes |
| --- | --- |
| Runtime | Node **24.22.1**, npm **11.21.1** (no `engines` field in `package.json`; this is what the box used) |
| App | Vite **8.4** vanilla TypeScript (**TS ~7**), `base: "./"` |
| Motion | GSAP **3.15** + ScrollTrigger, Lenis **1.3** |
| Tests | Playwright **1.65.1** |
| Images | AVIF (`avifenc` 4:2:0) + WebP (`cwebp`); lineup stills srcset 720 / 1080 (and 1440 on some); film frames AVIF q55/q48 + WebP q76/q70 at 720×1280 and 540×960 |

### Commands

```bash
cd /workspace/patyfy-cinematic   # or a fresh clone of riyazzen369/patyfy-cinematic
npm install
npx playwright install chromium
npm run dev                      # Vite dev server
npm run build                    # tsc && vite build → dist/
npm run preview                  # http://127.0.0.1:4173 (tests also start this)
npm test                         # Playwright, all projects
```

### Playwright

Config: `playwright.config.ts`. It previews the production build at `http://127.0.0.1:4173`.

| Project | Viewport | Notes |
| --- | --- | --- |
| `mobile` | 390×844 | Motion/site tests; ignores `touch.spec.ts` |
| `tablet` | 768×1024 | Same |
| `desktop` | 1440×900 | Same |
| `android-390` | 390×844, dpr 3, touch, Android UA | `touch.spec.ts` + `fluidity.spec.ts` — **primary phone** |
| `android` | 412×915, dpr 3, touch, Android UA | Same — **secondary phone** |
| `phone-360` | 360×780 | `site.spec.ts` + `fluidity.spec.ts` |
| `phone-landscape` | 844×390 | Same |

The important interaction tests: `tests/touch.spec.ts` (one Android swipe starts the make, it finishes on the plate in under 10 s, then a swipe enters the lineup; lineup swipe-forward / swipe-back) and `tests/film.spec.ts` (all projects: samples the film canvas on every animation frame while it plays and asserts ~6 s runtime, the picture changing at least every 150 ms, no black frames, zero decode stalls, and the plate caption + lede up at the end; `FILM_CPU=4 npx playwright test tests/film.spec.ts` repeats it with 4× CPU throttling). Key9–key11 screenshot tests are project-gated (android-390 only). The user currently prefers **no new screenshots**.

Useful `window` hooks (set in `src/main.ts`, for tests and debugging):

- `__makeReady()`, `__playMake()`, `__makePlaying()`, `__makeDone()`, `__makeDuration` (6.04), `__makeFrames()` (145 baked frames), `__filmAt(t)` (debug: draw film second `t`), `__filmStats()` (`{ stalls, quality, ready }`)
- `__holdPlate()`, `__plateHeld()`, `__seekMakeShot(index)`, `__chapter()`
- `__enterLineup(i?, immediate?)`, `__lineup` `{ go, index, count, busy }`
- `__goVisit()`, `__goRest()`, `__lenis`

### Folder structure

```
patyfy-cinematic/
  index.html                  # markup: hero, make (film canvases + 7 fallback figures + captions), lineup, story, visit
  src/main.ts                 # motion: Lenis, make timeline/captions, plate hold, lineup bounce (do not touch the bounce)
  src/videofilm.ts            # opening-film player (2D canvas, rolling ImageBitmap decode window)
  src/filmdata.ts             # GENERATED by scripts/build-video-film.py: frame count, fps, caption times
  src/styles.css              # 9:16 typography, film (portrait / letterbox), lineup, visit, reduced-motion
  scripts/build-video-film.py # bakes the AI video into the frame sequence + key stills (+ filmdata.ts)
  scripts/prepare-images.py   # lineup cutouts encode (the old make-master steps are disabled)
  tests/*.spec.ts             # film.spec.ts = playback smoothness on every project
  public/images/logo*.webp    # official cropped badge — do not redraw
  public/images/make/v/540/   # f_000…f_144 AVIF + WebP, 540×960 (small / constrained devices)
  public/images/make/v/720/   # f_000…f_144 AVIF + WebP, 720×1280
  public/images/make/v/k0…k6  # key stills (720 / 1080, AVIF + WebP): poster + reduced-motion / no-film fallback
  public/images/make/v/manifest.json
  public/images/products/     # 6 lineup cutouts
  public/images/overlays/     # smoke, steam, grain, leak (hero mood)
  public/fonts/               # Oswald + Outfit (self-hosted)
  docs/                       # gitignored local Pages workflow copy — do not push
```

**There is no separate lineup module file.** The lineup lives in `src/main.ts`; the opening film is `src/videofilm.ts` plus the make code in `src/main.ts`:

- Film: `VideoFilm` (`load()`, `prime()`, `draw()`, `show()`, `reset()`), `renderFilm()`, `decodeShots()`, `buildMakeTimeline()`, `captionTimeline()`, `startMake()`, `holdPlate()`, `layoutFilm()`. Canvases: `[data-make-film]` (foreground) and `[data-make-film-bg]` (blurred backdrop, wide screens only).
- Lineup: `bounceIn()`, `exitOut()`, `goProduct()`, `enterLineup()`, `intent()`. Markup: `[data-showcase]`, `[data-drop]`.
- Lenis is created at the top of `initMotion()` (touch lerp 0.1, `syncTouch`, `touchMultiplier` 1.4). GSAP ticker drives `lenis.raf`. The make is **not scroll-scrubbed**.

`prefers-reduced-motion` skips `initMotion()`, adds `html.is-reduced`, and stacks the seven key stills statically (`data-fb-src` images are hydrated for that path).

### Asset pipeline (outside the git repo, on this box)

Masters and tooling live next to the repo, not in it:

| Path | What |
| --- | --- |
| `/workspace/for-miles/burger-ai-2026-12-03/burger-ai.mp4` | **Source of the opening film**: the owner's AI video, 1080×1920, 30 fps, 298 frames, 10 s (has audio, unused); `sheet.jpg` contact sheet next to it |
| `/workspace/patyfy/ref/burger/` | Old 1536×2752 making masters (`01-hold.png` … `07-plate.png`); **no longer used by the site** |
| `/workspace/patyfy/ref/logo/` | Official logo masters |
| `/workspace/patyfy/ref/menu/` | Official menu stills, compares, v2 |
| `/workspace/for-miles/burger-2026-12-01/` | Source 01–07 PNGs + `burger-video.mp4` |
| `/workspace/patyfy/ref/reel-frames`, `reel-10fps` | Frames from that video (see gaps: it is a laptop screen recording) |
| `/workspace/outputs/patyfy/` | Prior key screenshots (key8–key11) and this handover copy |

- **Watermark removal:** OpenCV Telea / Navier–Stokes inpaint on Gemini watermarks. Official Patyfy marks were not retouched.
- **Background cutouts:** rembg with the existing `isnet-general-use` model only.
- **Upscaling:** Real-ESRGAN only when a crop is under 1440 px wide (used earlier for smash and fries). Do not over-zoom upscaled low-res regions.
- **Encode:** lineup stills via `scripts/prepare-images.py` (AVIF q68 4:2:0, WebP q80). Film frames via `scripts/build-video-film.py` (see below). Needs ffmpeg, `avifenc`, `cwebp`, Pillow and numpy (box: `/workspace/venv_mp/bin/python`).

---

## Current UX flow

### 1. Logo / intro

Full-viewport hero (`100dvh`). Official logo, kicker “Thillai Nagar · Trichy”, cue **“Slide down to cook”**. A light smoky mood sits behind the logo. This is **not** a long scrubbed intro (the old 240vh hero pin was removed because it felt slow).

### 2. One touch plays the making film

Any single downward **touch, swipe, wheel or key** (or a short tap on the hero) starts the make. It does **not** autoplay on load. The film is the owner's AI video (`burger-ai.mp4`), baked to **145 frames at 24 fps = 6.04 s** (`FILM_FRAMES`, `FILM_FPS`, `FILM_SECONDS` in the generated `src/filmdata.ts`). Scroll is **locked** while it plays (`lenis.stop()`, `is-locked`, `is-playing`, `is-filming`). There is **no progress bar** and no video-player UI.

**Build (`scripts/build-video-film.py [video.mp4]`):**

- Extracts all 298 source frames and paints out the static bottom-right artefact (row-wise interpolation from the clean neighbouring columns, x 881–917, y ≥ 1694).
- The video is six clips joined by hard cuts (source frames 1–60 ball in hand / drop, 61–106 press down and smash, 107–149 smashed patty, 150–190 cheese, 191–239 double patty + sauce + pickles + bun pressed, 240–298 plated burger). Clips are re-timed onto the 24 fps timeline with speed-ups on the slow parts (`CLIPS`: 1.35×, 1.15×, 1.30×, 1.30×, 1.15×, 1.80×; clips 3–4 trimmed to 107–138 and 150–186). Fractional source positions are frame-blended, and each hard cut gets a baked smoothstep dissolve (`OVERLAP` = 3 / 6 / 6 / 6 / 6 frames).
- Writes `public/images/make/v/{720,540}/f_000…f_144.{avif,webp}`, key stills `k0…k6-{720,1080}`, `manifest.json` and `src/filmdata.ts` (caption start times come from `CAPTION_SRC`).
- Sizes: 720 set 3.1 MB AVIF (4.8 MB WebP); 540 set 1.9 MB AVIF (3.2 MB WebP). Only one set is downloaded.

**Player (`src/videofilm.ts`):**

- Preload: starts 2.5 s after `load` (or on the first touch / wheel / key), fetches all frames as compressed blobs (6 in parallel; AVIF if frame 0 decodes, otherwise WebP), then decodes the opening 15 frames. Play only starts once that is done (`__makeReady()`); until then the first frame is already on screen (eager, low-priority poster `k0` in the first `<figure>`, and the canvas is painted with frame 0 as soon as it decodes). A touch before the preload finishes locks scroll, shows frame 0, and starts as soon as the frames arrive.
- Memory: only a rolling window (2 behind, 14 ahead) is held as `ImageBitmap`s and older ones are `close()`d, so memory stays flat. A frame that is not decoded in time is held (counted in `__filmStats().stalls`); measured stalls are 0, also at 4× CPU throttle.
- Smoothness: every display refresh draws frame *i* plus frame *i+1* at alpha = fractional position, so 24 fps source looks smooth at 60/120 Hz. One gentle push-in (scale 1.00 → 1.04, cosine ease) runs across the film; it starts at exactly 1.0 so frame 0 matches the poster. Canvas resolution drops automatically if frames run slow (`quality`).
- Set choice (`pickDir`): the 720 set normally; the 540 set for small displays (portrait width × dpr ≤ 640), Data Saver / 2g–3g, or `deviceMemory` ≤ 2. (A 1440×900 desktop at dpr 1 therefore gets 540 — the portrait frame is only ~506 px wide.)
- Layout (`layoutFilm`, class `is-letterbox` when viewport w/h > 0.62): **phones are full-bleed cover**. Wider screens show a **centred portrait frame** (`--film-w` = height × 9/16, edges feathered with a CSS mask) over a **blurred, extended backdrop** (tiny 24×42 copy of the current frame, smoothly upscaled, 62 % opacity). Captions sit in the frame bottom on tablets, and in the left gutter when the viewport is ≥ 13:10 (landscape phones, desktop).
- Captions: `CAPTION_STARTS` = 0, 0.79, 1.38, 2.46, 3.04, 3.88, 5.08 s (Hold, Drop, Smash, Sear, Melt, Stack, Plate). While the film runs only the eyebrow + title show; the lede fades in on the plate (`.make.is-playing .make__copy .lede`).
- Fallback: if the frame sequence cannot load, the seven key stills (`<figure data-shot>`, `data-fb-src`) are hydrated and switch with the captions. `prefers-reduced-motion`: no film, the key stills stack statically.
- The old WebGL film (`src/filmgl.ts`), the 37-frame `make/seq` set, the old masters and DOM smoke / ember layers were **removed**; they are in git history before this commit.

### 3. Hard stop on the plated burger

When the film completes it **rests on the last frame** — the centred, cooked Double Smash on a plate, caption “Double Smash Burger / Taste that lingers.” Momentum cannot fling past it. After a short arming delay (~400 ms), the **next deliberate swipe** leaves to the lineup. Swipe back from the plate returns to the hero and **resets** the film so it can play again. Scrolling back to the top also resets it.

### 4. Product lineup (do not change the bounce)

Snap-paged, six items, **no Halal**. Counter `01 / 06` and dots. Each swipe advances exactly one product. Items drop in alternately from the right or left with a ~1.94 s damped spring (`bounceIn` / `exitOut` in `src/main.ts`). Swipe back works. After the last item, a swipe down goes to the story / rest of the page.

| # | Item | Source | Copy notes |
| --- | --- | --- | --- |
| 01 | Double Smash Burger | rembg cutout of the **generated** plate still (`products/smash-*`) | “Two thin patties. A taste that lingers.” |
| 02 | Chicken Loaded Cheese Fries | Official menu still, rembg, watermark removed (`products/fries-*`) | “Hot, messy, impossible to forget.” |
| 03 | Nashville Chicken | Official v2 bucket still, rembg, watermark removed (`products/nashville-*`) | “Heat that stays with you.” |
| 04 | Churros | Official menu still, rembg (`products/churros-*`) | “Crisp outside, soft inside, a thread of chocolate.” Also: *Freshly made, golden-brown churros — crispy outside, soft inside, and coated with cinnamon sugar.* |
| 05 | Milo | Official still, mute-icon leftover removed (`products/milo-*`, srcset stops at 1080) | “Pure Milo. Pure Magic.” |
| 06 | Iced Milo | Official still, watermark removed (`products/iced-milo-*`, srcset stops at 1080) | “Vitamin M” / “Milo, made better.” |

### 5. Story and visit

- Story: “Taste that lingers.” Short kitchen copy. No prices.
- Visit: **Thillai Nagar**, Salai Rd Ext, Trichy. **5 PM – 12 AM, every day.** Button to [Google Maps](https://www.google.com/maps/search/?api=1&query=Patyfy+Thillai+Nagar+Salai+Road+Tiruchirappalli). Instagram [@patyfy_](https://www.instagram.com/patyfy_/).
- Footer credits state that making stills were generated and retouched, and which lineup stills are official.

---

## Deploy

The token cannot manage Actions, so **do not add a workflow on `main`**. Production is a manual force-push of the Vite `dist` folder to the `gh-pages` branch.

```bash
cd /workspace/patyfy-cinematic
npm run build
# dist/ is gitignored on main

rm -rf /tmp/patyfy-gh-pages
mkdir -p /tmp/patyfy-gh-pages
cp -a dist/. /tmp/patyfy-gh-pages/
touch /tmp/patyfy-gh-pages/.nojekyll
rm -f /tmp/patyfy-gh-pages/CNAME          # never ship a CNAME
cd /tmp/patyfy-gh-pages
git init
git checkout -b gh-pages
git add -A
git -c user.name='riyazzen369' \
    -c user.email='337124338+riyazzen369@users.noreply.github.com' \
    commit -m "Deploy cinematic site"
git remote add origin https://github.com/riyazzen369/patyfy-cinematic.git
git push --force origin gh-pages
```

Confirm the live HTML has the new hashed assets (GitHub Pages usually updates within about 15–30 s). Main should be pushed with a **clean working tree**. Commits on this box have used `riyazzen369` / `337124338+riyazzen369@users.noreply.github.com`.

This handover only adds markdown at the repo root. `dist` does not include those files, so a `gh-pages` redeploy is not required for this change.

---

## User feedback history and decisions

Chronological. Prefer the latest decision when earlier ones conflict (the interaction model changed more than once).

### Early builds (same day, 2026-12-01)

- First cinematic pass used Lenis + GSAP ScrollTrigger, pinned 100dvh scenes, scroll-scrubbed stills (commit `77e9617`, “first build”). The user liked that **cinematic, finger-tied** feel more than later “movie slideshow” versions.
- Experiments with a long autoplay film, a two-swipe intro, and typographic Halal / Nashville cards were tried. **Nashville chicken and churros official stills were kept.** **The Halal lineup item was removed** (six items, no Halal).
- The user rejected typographic stand-ins and later rejected a **playable / scrubbable video feel**.

### t88u — “not a movie slideshow; like the initial build”

The site was loading like a slideshow. The user wanted the **initial first-build** cinematic drop: native smooth scroll, Lenis + ScrollTrigger, pinned scenes, scroll-scrubbed stills (not autoplay, not paged). Extra in-between crops were added. Lineup bounce-drop (6 items, no Halal) kept.

### t89u — centre the scene; stop on the cooked burger; bouncy lineup

Phone screenshot showed the plate **low and off-centre**, with faint title text over the wood. Asked for: every making still centred; the slide should **stop at the cooked burger**; products should come **one by one from right and left** with the previous bouncy flow. Plate hard-stop and snap-paged L/R bounce lineup shipped. Bounce is now the approved product motion.

### t90u — mobile fluidity and image clarity

Improve mobile smoothness and image quality. Image pipeline tightened (AVIF/WebP 720/1080/1440, Real-ESRGAN only when needed, official tight canvases so fries/Milo were not over-cropped). Copy and OG tags cleaned. Lighthouse mobile, measured then (before the later 33-frame film):

- Performance **72/74 → 84/84**, Accessibility **86 → 100**, Best Practices **100**, SEO **92 → 100**
- LCP **15.5/7.7 s → 4.6 s**, TBT **200/150 ms → 60/30 ms**, CLS **0.001 → 0**, transfer **~8.6/4.5 MB → 2.5 MB**

Re-measure if you change the film payload (33 extra frames).

### t91u — “fast and smooth like the first build”; off-centre stills

Phone screenshot of **‘06 · THE STACK’** was an extreme, blurry close-up of a bun edge — not recognisable as a burger. Cause: 128% overscan plus over-zoomed in-between crops (especially `06b-stack-crown`). User also wanted the make **faster**, like the first build, and said **“Bouncy products review are great.”**

Decision: **drop all seven bridge crops** from the playable sequence; keep the seven centred masters; first-build 100% cover framing; shorten the pin from **15.9 vh / 14.9 vh makeSpan** to **4.8 / 3.8 vh**. Lineup bounce untouched. Unused `01b`–`07b` files may still sit under `public/images/make/` but must not be referenced.

### t92u / t93u — “last time I’m telling this”: automatic cinematic movie, not a scrub bar

User was frustrated. Screenshot showed **‘02 · THE DROP’** with the **red progress bar** partly filled. Words: the burger-making should be a **fast automatic slide, smooth and cinematic**, “not playable video where down bar moves and load to finish the video. Can’t wait that long and see.”

Decision: **replace scroll-scrub with one-touch autoplay**; **remove the progress bar**; lock scroll during play; end on the plate; next swipe to the existing lineup; preload/decode all stills; reset on return to top. Target length was first ~3.9 s for seven stills, then (t93u) match the reference reel’s cuts, push-ins, steam and smoke. **No more screenshots** — report the live URL and commits only.

The file `/workspace/for-miles/burger-2026-12-01/burger-video.mp4` was used as **pacing and camera reference only**. It is a **screen recording of a laptop** showing a concept site (UI, typography, “Client: I don’t want basic website” overlay), not raw kitchen footage. Do not crop those frames in as making stills.

### t94u — “should not feel like a slideshow”

The seven-still autoplay still felt like slides. User asked for fluid transitions and more in-between images if they looked better.

Decision: **33-frame canvas flipbook, 5.5 s**, continuous crossfades, one unbroken push-in, persistent smoke, optical-flow / dissolve bridges plus mild centred push-ins from the masters. One-touch autoplay, no bar, plate stop, and lineup bounce **unchanged**. (Later extended with a WebGL key-still film; both are now superseded by the AI-video film below.)

### t96u — replace the opening with the owner's AI video (2026-12-03)

The owner supplied `burger-ai.mp4` (1080×1920, 30 fps, 10 s, gloved hand → ball drop → smash press → patty → cheese → stack → bun → plated burger) and asked for the opening to use it: very photorealistic and smooth, same one-touch autoplay, enough frames to look like film (24–30 fps over ~5–7 s), a desktop/landscape treatment, AVIF/WebP with a lighter mobile set, watermark / AI-text check, first frame immediately visible. Rules unchanged (no offers/prices, logo untouched, no audio since the site has none).

Decision / what was done: baked the video into **145 frames at 24 fps (6.04 s)** with speed-ups and baked dissolves over the hard cuts; played on a 2D canvas with a rolling decode window and refresh-rate blending (see section 2). **Watermark / text check:** all four corners and the full frame were reviewed across the whole clip; no watermark or AI-rendered text was found, but a **static pale vertical bar** sat in the bottom-right of every frame (x≈887–912, y≥1700) — it is painted out in every frame by the build script. One-touch autoplay, scroll lock, plate stop, reset-on-top and the lineup bounce are unchanged. Tested with Playwright at 360, 390, 412, landscape 844×390, tablet and desktop 1440×900 (all pass; 6.02 s, picture changes at ~60 Hz, max gap 17–33 ms, 0 stalls; 4× CPU throttle still ≥ 30 fps with 0 stalls).

### What they rejected (do not bring back)

- Playable / scrubbable **video-player** feel
- The **bottom red progress bar** (or any loading/timeline bar)
- A **slideshow** or “movie slideshow” of hard cuts
- **Slow scroll-scrub** that makes them keep swiping to finish the cook
- **Over-zoomed, off-centre crops** (the Stack bun-edge close-up, 128% overscan, tight macros)
- A **Halal** product in the lineup
- Prices, offers, invented official kitchen photos, a CNAME, logo redraws

### What they liked

- The **bouncy lineup** (right/left drop, one item per swipe) — protect this
- Official **Nashville chicken** and **churros** stills
- A **fast, smooth, cinematic** cook, in the spirit of the first build, but **automatic after one touch**
- **Centred, fully legible** burger frames
- Getting a **live link** quickly

### Working preferences

- Report times in **IST (Asia/Calcutta)**.
- Prefer a **live URL + commit hashes**. They asked to **skip screenshots** and do not want **walkthrough videos**.
- Keep a clean git tree when pushing `main`. Force-push only `gh-pages`.
- Target ETAs were tight (often ~30–40 minutes); stay scoped.

---

## Known gaps and next ideas

- **The making film and the lineup's Double Smash plate are AI-generated** (video / Gemini still), not photographs of the Patyfy kitchen. Real kitchen photography would be a large quality jump — only if the client provides it. Do not invent “official” kitchen shots.
- **The reference reel is a screen recording** of a concept website on a laptop, not usable as photoreal making frames. Pacing/camera only.
- **Lighthouse scores above are from t90u**, before the film work. The AI-video film adds 1.9–3.1 MB (AVIF) fetched 2.5 s after load (or on first touch) plus a ~20 KB low-priority poster at load. Re-run mobile Lighthouse if performance work is requested.
- The old masters and the over-zoomed **01b–07b** crops were deleted from `public/` in the AI-video commit (still in git history). Do not put them back in the playable sequence.
- `src/main.ts` is one file (~1.1k lines) holding the make timeline, plate hold, lineup, and Lenis (the film player is `src/videofilm.ts`). Splitting into modules is fine if the **lineup bounce math is copied unchanged**.
- The opening film is **AI-generated video**, not footage of the Patyfy kitchen. Do not describe it as official.
- The AI video has no baked captions or text; the site's own captions (Hold … Plate) are DOM text. If the owner sends a new cut, re-run `scripts/build-video-film.py` and re-check the clip boundaries (`CLIPS`, `OVERLAP`, `CAPTION_SRC`, `KEYS`) and the artefact box.
- Official **Milo / Iced Milo** canvases are narrower; srcset stops at 1080. Do not upscale them into mushy 1440s.
- `docs/pages-workflow.yml` stays gitignored until a token with `workflow` scope exists.

---

## How to continue in Claude

Start a new Claude Code session in this repo (it will pick up `CLAUDE.md` automatically). Paste something like this, then add the new user request:

```text
You are continuing the Patyfy cinematic site.

Read CLAUDE.md (or HANDOVER.md) at the repo root before changing anything.

Repo: https://github.com/riyazzen369/patyfy-cinematic
Live: https://riyazzen369.github.io/patyfy-cinematic/
Local path if present: /workspace/patyfy-cinematic

Hard rules: no prices or offers; do not redraw or alter the official logo;
no CNAME; never commit or print secrets (including HF_TOKEN); do not change
the product lineup bounce (bounceIn/exitOut, 6 items, no Halal) unless I
explicitly ask. Do not invent official kitchen photos. Do not put the red
progress bar or a video-player scrub UI back. Do not resurrect the over-zoomed
01b–07b crops. Deploy by building and force-pushing dist to gh-pages with
.nojekyll (the token cannot push Actions workflows).

Current UX: logo intro → one touch plays the owner's AI video as a 145-frame,
6 s, 24 fps canvas film (full-bleed on phones, centred frame + blurred
backdrop on wide screens) → hard stop on the centred plated Double Smash →
next swipe is the bouncy lineup → story and visit (Thillai Nagar, Salai Rd Ext,
Trichy, 5 PM–12 AM).

Report times in IST. When you ship, give me the live URL and the main +
gh-pages commit hashes. Do not add walkthrough videos. Do not add
screenshots unless I ask.

My next request:
[paste the user's latest feedback here]
```

If you are not on the original box, clone the repo, run `npm install` and `npx playwright install chromium`, and note that clean making masters and official menu stills live under `/workspace/patyfy/ref/` on that box — they are not all inside the git repo. Official logo assets in `public/images/logo*` are enough to avoid redrawing the badge. Regenerate film frames with `scripts/build-video-film.py` (needs ffmpeg, `avifenc`, `cwebp`, Pillow + numpy, and the source video at `/workspace/for-miles/burger-ai-2026-12-03/burger-ai.mp4`; pass another path as the first argument).
