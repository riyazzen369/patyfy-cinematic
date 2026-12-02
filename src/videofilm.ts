/**
 * Opening film: the owner's AI video, baked to a 24 fps AVIF/WebP frame sequence
 * (scripts/build-video-film.py) and played on a 2D canvas.
 *
 * - every frame is fetched as a compressed blob up front; only a small rolling window is
 *   decoded into ImageBitmaps (off the main thread), so memory stays flat on phones
 * - draw(t) cross-blends neighbouring frames, so 24 fps source looks smooth on 60/120 Hz screens
 * - portrait screens: full-bleed cover. Wide screens: centred portrait frame (feathered edges)
 *   over a blurred, extended copy of the same film
 */

type Variant = { dir: "720" | "540"; ext: "avif" | "webp" };

const AHEAD = 14; // frames decoded ahead of the playhead (~0.6 s)
const BEHIND = 2;
const BASE = "./images/make/v";

export class VideoFilm {
  ready = false;
  failed = false;
  /** Frames that were not decoded in time and were held instead (should stay ~0). */
  stalls = 0;
  quality = 1;

  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly bgCtx: CanvasRenderingContext2D | null;
  private readonly mini: HTMLCanvasElement;
  private readonly miniCtx: CanvasRenderingContext2D | null;
  private blobs: Array<Blob | null>;
  private bitmaps: Array<ImageBitmap | null>;
  private pending = new Map<number, Promise<void>>();
  private variant: Variant = { dir: "720", ext: "avif" };
  private loadPromise: Promise<void> | null = null;
  private cssW = 0;
  private cssH = 0;
  private lastBgFrame = -1;
  private seekTarget = -1;
  private lastTs = 0;
  private ema = 16.7;
  private slow = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly bg: HTMLCanvasElement | null;
  private readonly frames: number;
  private readonly fps: number;
  private readonly seconds: number;

  constructor(canvas: HTMLCanvasElement, bg: HTMLCanvasElement | null, frames: number, fps: number, seconds: number) {
    this.canvas = canvas;
    this.bg = bg;
    this.frames = frames;
    this.fps = fps;
    this.seconds = seconds;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.bgCtx = bg ? bg.getContext("2d", { alpha: false }) : null;
    this.mini = document.createElement("canvas");
    this.mini.width = 24;
    this.mini.height = 42;
    this.miniCtx = this.mini.getContext("2d", { alpha: false });
    this.blobs = new Array(frames).fill(null);
    this.bitmaps = new Array(frames).fill(null);
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver((entries) => {
        const r = entries[0]?.contentRect;
        if (r) {
          this.cssW = r.width;
          this.cssH = r.height;
        }
      }).observe(canvas);
    }
  }

  /** Smaller set for small / constrained devices; otherwise the sharp 720x1280 set. */
  private pickDir(): "720" | "540" {
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    const c = nav.connection;
    const slowNet = !!c && (!!c.saveData || /(^|-)2g|3g/.test(c.effectiveType ?? ""));
    const lowMem = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const eff = dpr * Math.min(window.innerWidth, window.innerHeight * 0.5625);
    return slowNet || lowMem || eff <= 640 ? "540" : "720";
  }

  private url(i: number, v = this.variant) {
    return `${BASE}/${v.dir}/f_${String(i).padStart(3, "0")}.${v.ext}`;
  }

  private async fetchBlob(i: number): Promise<Blob> {
    const res = await fetch(this.url(i));
    if (!res.ok) throw new Error(`film frame ${i}`);
    return res.blob();
  }

  private decode(i: number): Promise<void> {
    const inflight = this.pending.get(i);
    if (inflight) return inflight;
    const blob = this.blobs[i];
    if (this.bitmaps[i] || !blob) return Promise.resolve();
    const job = createImageBitmap(blob, { colorSpaceConversion: "none" })
      .then((bmp) => {
        // The playhead may have moved on (or the film reset) while this was decoding.
        if (this.bitmaps[i]) bmp.close();
        else this.bitmaps[i] = bmp;
      })
      .catch(() => {
        /* the frame stays undecoded; draw() holds the previous one */
      })
      .finally(() => {
        this.pending.delete(i);
      });
    this.pending.set(i, job);
    return job;
  }

  /** Fetch every frame (compressed) and decode the opening window. Safe to call repeatedly. */
  load(): Promise<void> {
    if (!this.loadPromise) this.loadPromise = this.doLoad();
    return this.loadPromise;
  }

  private async doLoad() {
    const dir = this.pickDir();
    try {
      // Frame 0 first: AVIF if the browser can decode it, otherwise WebP.
      let v: Variant = { dir, ext: "avif" };
      let first: Blob;
      try {
        first = await this.fetchBlob0(v);
        const probe = await createImageBitmap(first, { colorSpaceConversion: "none" });
        this.bitmaps[0] = probe;
      } catch {
        v = { dir, ext: "webp" };
        first = await this.fetchBlob0(v);
        this.bitmaps[0] = await createImageBitmap(first, { colorSpaceConversion: "none" });
      }
      this.variant = v;
      this.blobs[0] = first;
      this.paintStill(0);
      let next = 1;
      const worker = async () => {
        while (next < this.frames) {
          const i = next++;
          this.blobs[i] = await this.fetchBlob(i);
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      await this.prime(0);
      this.ready = true;
    } catch {
      this.failed = true;
    }
  }

  private async fetchBlob0(v: Variant): Promise<Blob> {
    const res = await fetch(this.url(0, v));
    if (!res.ok) throw new Error("film frame 0");
    return res.blob();
  }

  /** Decode the window starting at frame i and wait for it (called before play starts). */
  async prime(i: number): Promise<void> {
    const end = Math.min(this.frames - 1, i + AHEAD);
    const jobs: Promise<void>[] = [];
    for (let k = i; k <= end; k++) jobs.push(this.decode(k));
    await Promise.all(jobs);
  }

  private pickBitmap(i: number): ImageBitmap | null {
    const exact = this.bitmaps[i];
    if (exact) return exact;
    this.stalls++;
    for (let k = i - 1; k >= Math.max(0, i - 10); k--) if (this.bitmaps[k]) return this.bitmaps[k];
    for (let k = i + 1; k < Math.min(this.frames, i + 10); k++) if (this.bitmaps[k]) return this.bitmaps[k];
    return null;
  }

  private slide(i: number) {
    const lo = i - BEHIND;
    const hi = i + AHEAD;
    for (let k = 0; k < this.frames; k++) {
      if (k < lo || k > hi + 8) {
        const b = this.bitmaps[k];
        if (b) {
          b.close();
          this.bitmaps[k] = null;
        }
      } else if (k <= hi && !this.bitmaps[k] && !this.pending.has(k)) {
        void this.decode(k);
      }
    }
  }

  /** Back to the opening frame (decoding window re-primed in the background). */
  reset() {
    this.lastBgFrame = -1;
    this.slide(0);
    if (this.ready) this.draw(0, false);
  }

  private paintStill(i: number) {
    const b = this.bitmaps[i];
    if (!b || !this.ctx) return;
    this.size();
    this.cover(this.ctx, this.canvas, b, 1, 1);
  }

  private size(live = false) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    // Live frames use the ResizeObserver size (no layout reads); stills measure once.
    const cssW = (live ? this.cssW || this.canvas.clientWidth : this.canvas.clientWidth || this.cssW) || window.innerWidth;
    const cssH = (live ? this.cssH || this.canvas.clientHeight : this.canvas.clientHeight || this.cssH) || window.innerHeight;
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private cover(ctx: CanvasRenderingContext2D, cv: HTMLCanvasElement, b: ImageBitmap, alpha: number, scale: number) {
    const w = cv.width;
    const h = cv.height;
    const r = Math.max(w / b.width, h / b.height) * scale;
    const dw = b.width * r;
    const dh = b.height * r;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = r < 0.75 ? "high" : "low";
    ctx.globalAlpha = alpha;
    ctx.drawImage(b, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
  }

  private adapt() {
    const now = performance.now();
    if (this.lastTs) {
      const d = now - this.lastTs;
      if (d < 100) this.ema = this.ema * 0.9 + d * 0.1;
    }
    this.lastTs = now;
    if (this.ema > 26 && this.quality > 0.6) {
      if (++this.slow >= 20) {
        this.quality = Math.max(0.6, this.quality * 0.85);
        this.slow = 0;
        this.ema = 16.7;
      }
    } else this.slow = 0;
  }

  /** Seek to time t: shows the nearest decoded frame now, then the exact frame once its window is decoded. */
  show(t: number) {
    this.draw(t, false);
    const i = Math.min(this.frames - 1, Math.max(0, Math.floor(t * this.fps)));
    const jobs: Promise<void>[] = [];
    for (let k = Math.max(0, i - 1); k <= Math.min(this.frames - 1, i + 2); k++) jobs.push(this.decode(k));
    void Promise.all(jobs).then(() => {
      if (this.seekTarget === t) this.draw(t, false);
    });
    this.seekTarget = t;
  }

  /** Draw the film at time t (seconds). live=true while playing (decode-ahead + adaptive quality). */
  draw(t: number, live = false) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (live) {
      this.seekTarget = -1; // a pending seek must never repaint over live playback
      this.adapt();
    } else this.lastTs = 0;
    const f = Math.min(this.frames - 1, Math.max(0, t * this.fps));
    const i = Math.min(this.frames - 1, Math.floor(f));
    const blend = f - i;
    this.slide(i);
    const a = this.pickBitmap(i);
    if (!a) return;
    this.size(live);
    // One gentle push-in across the whole film (starts at exactly 1.0, so frame 0 matches the poster).
    const p = Math.min(1, t / this.seconds);
    const scale = 1 + 0.04 * (0.5 - 0.5 * Math.cos(Math.PI * p));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.cover(ctx, this.canvas, a, 1, scale);
    let b: ImageBitmap | null = null;
    if (blend > 0.03 && i + 1 < this.frames) {
      b = this.bitmaps[i + 1];
      if (b) this.cover(ctx, this.canvas, b, blend, scale);
    }
    ctx.globalAlpha = 1;
    if (this.bgCtx && this.bg && this.bg.offsetParent !== null && i !== this.lastBgFrame) {
      this.lastBgFrame = i;
      this.paintBackdrop(a, b, blend);
    }
  }

  /** Blurred, extended backdrop for wide screens: a tiny copy of the film, smoothly upscaled. */
  private paintBackdrop(a: ImageBitmap, b: ImageBitmap | null, blend: number) {
    const m = this.miniCtx;
    const bg = this.bgCtx;
    if (!m || !bg || !this.bg) return;
    m.globalAlpha = 1;
    m.imageSmoothingQuality = "high";
    m.drawImage(a, 0, 0, 24, 42);
    if (b) {
      m.globalAlpha = blend;
      m.drawImage(b, 0, 0, 24, 42);
      m.globalAlpha = 1;
    }
    const bw = 64;
    const bh = Math.max(24, Math.round((bw * window.innerHeight) / Math.max(1, window.innerWidth)));
    if (this.bg.width !== bw || this.bg.height !== bh) {
      this.bg.width = bw;
      this.bg.height = bh;
    }
    // cover-fit the (portrait) mini film onto the wide backdrop, smoothly upscaled
    const r = Math.max(bw / 24, bh / 42);
    bg.imageSmoothingEnabled = true;
    bg.imageSmoothingQuality = "high";
    bg.drawImage(this.mini, (bw - 24 * r) / 2, (bh - 42 * r) / 2, 24 * r, 42 * r);
  }
}
