# Patyfy cinematic — Claude handover

Last updated: 2026-12-01, 12:55 IST (Asia/Calcutta)  
Head at handover: `a84abe5af80459deda1f32bbbaf802e0f7a4dc9d` (33-frame canvas film)  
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
10. **The raw-ball still is permanent.** The gloved-hand-over-raw-ball image (`scripts/sources/02c-ball.jpg`, film frames f_08–f_13) must always stay in the making film, right before the press (Smash beat). Its corner generator watermark must stay removed; never ship the original watermarked file. If the film is rebuilt or re-timed, keep this beat in the same place.

---

## Tech stack and setup

| Piece | Version / notes |
| --- | --- |
| Runtime | Node **24.22.1**, npm **11.21.1** (no `engines` field in `package.json`; this is what the box used) |
| App | Vite **8.4** vanilla TypeScript (**TS ~7**), `base: "./"` |
| Motion | GSAP **3.15** + ScrollTrigger, Lenis **1.3** |
| Tests | Playwright **1.65.1** |
| Images | AVIF (`avifenc` q68, 4:2:0) + WebP (`cwebp` q80), srcset 720 / 1080 (and 1440 on some older stills) |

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

The important interaction test is in `tests/touch.spec.ts`: one Android swipe starts the make, it finishes on the plate in under 7 s, then a swipe enters the lineup. Lineup swipe-forward / swipe-back is also covered. Key9–key11 screenshot tests are project-gated (android-390 only) and can stay skipped for other projects. The user currently prefers **no new screenshots**.

Useful `window` hooks (set in `src/main.ts`, for tests and debugging):

- `__makeReady()`, `__playMake()`, `__makePlaying()`, `__makeDone()`, `__makeDuration` (6.5), `__makeFrames()` (8 key stills on WebGL, 37 baked frames on the 2D fallback), `__filmAt(t)` (debug: draw film second `t`; call `__holdPlate()` first)
- `__holdPlate()`, `__plateHeld()`, `__seekMakeShot(index)`, `__chapter()`
- `__enterLineup(i?, immediate?)`, `__lineup` `{ go, index, count, busy }`
- `__goVisit()`, `__goRest()`, `__lenis`

### Folder structure

```
patyfy-cinematic/
  index.html                 # markup: hero, make (7 figures + film canvas), lineup, story, visit
  src/main.ts                # ALL motion: Lenis, film canvas player, plate hold, lineup bounce
  src/styles.css             # 9:16 typography, film/lineup/visit, reduced-motion
  scripts/build-film-seq.py  # builds the 33-frame make sequence (push-ins + optical flow)
  scripts/prepare-images.py  # stills / lineup encode: denoise, optional Real-ESRGAN, AVIF+WebP
  tests/*.spec.ts
  public/images/logo*.webp   # official cropped badge — do not redraw
  public/images/make/        # 7 masters (+ unused 01b–07b bridges) at 720/1080/1440
  public/images/make/seq/    # 37 film frames, f_00…f_36 at 720 and 1080, AVIF+WebP + manifest.json
  public/images/products/    # 6 lineup cutouts
  public/images/overlays/    # smoke, steam, grain, leak, ember sequences
  public/fonts/              # Oswald + Outfit (self-hosted)
  docs/                      # gitignored local Pages workflow copy — do not push
```

**There is no separate film module or lineup module file.** Both live in `src/main.ts`:

- Film canvas: `FILM_COUNT` / `FILM_DURATION` / `FILM_BEATS`, `decodeShots()`, `renderFilm()`, `buildMakeTimeline()`, `startMake()`, `holdPlate()`. Canvas: `[data-make-film]`.
- Lineup: `bounceIn()`, `exitOut()`, `goProduct()`, `enterLineup()`, `intent()`. Markup: `[data-showcase]`, `[data-drop]`.
- Lenis is created at the top of `initMotion()` (touch lerp 0.1, `syncTouch`, `touchMultiplier` 1.4). GSAP ticker drives `lenis.raf`. The make is **no longer scroll-scrubbed**.

`prefers-reduced-motion` skips `initMotion()`, adds `html.is-reduced`, and stacks the seven master beats statically (logo, hold, plate and visit still show).

### Asset pipeline (outside the git repo, on this box)

Masters and tooling live next to the repo, not in it:

| Path | What |
| --- | --- |
| `/workspace/patyfy/ref/burger/` | Clean 1536×2752 making masters: `01-hold.png` … `07-plate.png` |
| `/workspace/patyfy/ref/logo/` | Official logo masters |
| `/workspace/patyfy/ref/menu/` | Official menu stills, compares, v2 |
| `/workspace/for-miles/burger-2026-12-01/` | Source 01–07 PNGs + `burger-video.mp4` |
| `/workspace/patyfy/ref/reel-frames`, `reel-10fps` | Frames from that video (see gaps: it is a laptop screen recording) |
| `/workspace/outputs/patyfy/` | Prior key screenshots (key8–key11) and this handover copy |

- **Watermark removal:** OpenCV Telea / Navier–Stokes inpaint on Gemini watermarks. Official Patyfy marks were not retouched.
- **Background cutouts:** rembg with the existing `isnet-general-use` model only.
- **Upscaling:** Real-ESRGAN only when a crop is under 1440 px wide (used earlier for smash and fries). Do not over-zoom upscaled low-res regions.
- **Encode:** `scripts/prepare-images.py` and `scripts/build-film-seq.py`. AVIF q68 4:2:0, WebP q80. Film frames: 720×1290 and 1080×1936.

---

## Current UX flow

### 1. Logo / intro

Full-viewport hero (`100dvh`). Official logo, kicker “Thillai Nagar · Trichy”, cue **“Slide down to cook”**. A light smoky mood sits behind the logo. This is **not** a long scrubbed intro (the old 240vh hero pin was removed because it felt slow).

### 2. One touch plays the making film

Any single downward **touch, swipe, wheel or key** (or a short tap on the hero) starts the make. It does **not** autoplay on load. All 33 frames are preloaded and `decode()`d / turned into `ImageBitmap`s before play can start (`__makeReady()`). Mid-range phones (CSS width × dpr < 960) load **720** AVIF (WebP fallback); sharper screens load **1080**.

Scroll is **locked** while it plays (`lenis.stop()`, `is-locked`, `is-filming`). There is **no progress bar** and no video-player UI.

**37 baked frames (fallback); the WebGL film runs 6.5 seconds.** Frames f_08–f_13 are the gloved-hand-over-raw-ball still (generated, watermark inpainted) inserted just before the press by `scripts/insert-ball-beat.py`; do not re-run that script on the current sequence.

- Built by `scripts/build-film-seq.py` from the seven 1536 masters.
- Beats: Hold, Drop, Smash, Sear, Melt, Stack, Plate.
- Intra-shot: three mild centred push-ins per beat (LANCZOS, focal point 50% / 48%). Plate zooms stay small (1.00–1.05) so the burger stays fully legible.
- Inter-shot: two DIS optical-flow blends, falling back to a soft dissolve if the warp smears. Stored as `public/images/make/seq/f_00` … `f_32`.
- Beat starts in the sequence: `FILM_BEATS = [0, 5, 14, 19, 24, 29, 34]` (last stills are 34–36, the plated burger).
- Playback is a **real-time WebGL film** (`[data-make-film]`, `src/filmgl.ts`) built from **8 key stills** (`KEY_FRAMES` = f_00, f_05, f_09 raw ball, f_14, f_19, f_24, f_29, f_34 at 1080). Each still gets a slow continuous push-in/pan drawn live in the shader (no stepped crossfades between baked zoom levels). Between stills there is a 0.44 s **zoom-through transition**: the old shot pushes in with radial motion blur while the new one settles in through a smoke-shaped dissolve. Timing lives in `KEY_STARTS` / `TRANSITION` / `FILM_SECONDS` (6.5 s); captions follow `CAPTION_STARTS`. All textures are uploaded to the GPU before play (nothing uploads mid-film), the canvas size is cached (no per-frame layout reads), and render resolution drops automatically if frames run slow. The 37 baked frames are loaded only by the plain-2D fallback (no WebGL).
- **Live effects:** handheld drift, depth-style parallax (centre-weighted, no depth model), impact shake + flash at the press, heat shimmer, bloom, flicker, grain, and live steam / embers / sparks (GPU point sprites). Moments are timed in `MOMENTS` (ball lands 1.8 s, press 2.68 s, sear 3.58 s, stack 5.2 s). Steam thins out at the plate so the burger stays fully legible. Zero downloads: code only. DOM smoke/ember layers are hidden when GL is active (`.make.is-gl`).
- `prefers-reduced-motion`: no film; the seven masters stack statically.

The seven `<figure data-shot>` masters remain in the DOM for reduced motion, fallback, and `__seekMakeShot`.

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

Decision: **33-frame canvas flipbook, 5.5 s**, continuous crossfades, one unbroken push-in, persistent smoke, optical-flow / dissolve bridges plus mild centred push-ins from the masters. One-touch autoplay, no bar, plate stop, and lineup bounce **unchanged**. This is the current live behaviour (`a84abe5` / gh-pages `3139703`).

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

- **Making stills are AI-generated** (Gemini), inpainted, not photographs of the Patyfy kitchen. The plate in the lineup is a rembg cutout of that generated still. Real kitchen photography would be a large quality jump — only if the client provides it. Do not invent “official” kitchen shots.
- **The reference reel is a screen recording** of a concept website on a laptop, not usable as photoreal making frames. Pacing/camera only.
- **Lighthouse scores above are from t90u**, before the 33-frame sequence (~1.5–3.3 MB extra at play time, preloaded on first visit). Re-run mobile Lighthouse if performance work is requested. The film already picks 720 vs 1080 by device.
- Unused **01b–07b** over-zoomed crops are still on disk under `public/images/make/` and in `gh-pages`. They are not referenced. Safe to delete in a cleanup, but do not put them back in the playable sequence.
- `src/main.ts` is one file (~1.2k lines) holding film, plate hold, lineup, and Lenis. Splitting into modules is fine if the **lineup bounce math is copied unchanged**.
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

Current UX: logo intro → one touch plays a 33-frame, 5.5 s canvas film →
hard stop on the centred plated Double Smash → next swipe is the bouncy
lineup → story and visit (Thillai Nagar, Salai Rd Ext, Trichy, 5 PM–12 AM).

Report times in IST. When you ship, give me the live URL and the main +
gh-pages commit hashes. Do not add walkthrough videos. Do not add
screenshots unless I ask.

My next request:
[paste the user's latest feedback here]
```

If you are not on the original box, clone the repo, run `npm install` and `npx playwright install chromium`, and note that clean making masters and official menu stills live under `/workspace/patyfy/ref/` on that box — they are not all inside the git repo. Official logo assets in `public/images/logo*` are enough to avoid redrawing the badge. Regenerate film frames with `scripts/build-film-seq.py` (needs OpenCV + Pillow, and the 1536 masters at `/workspace/patyfy/ref/burger/`).
