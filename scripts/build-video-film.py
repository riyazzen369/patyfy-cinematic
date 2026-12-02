#!/usr/bin/env python3
"""Bake the opening film from the owner's AI video (burger-ai.mp4, 1080x1920, 30 fps).

* removes the static artefact (pale vertical bar, bottom right) from every frame
* retimes six clips (speed-ups on the slow parts) onto a 24 fps timeline with
  frame-blended sampling, and bakes short dissolves over the hard cuts
* exports 720x1280 and 540x960 AVIF (4:2:0) + WebP, key stills for the
  no-JS / reduced-motion beats and the generated src/filmdata.ts
No audio is used (the site has no sound).
Usage: build-video-film.py [path/to/burger-ai.mp4]
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/workspace/for-miles/burger-ai-2026-12-03/burger-ai.mp4")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/images/make/v"
FILMDATA = ROOT / "src/filmdata.ts"
FPS = 24
SRC_FPS = 30
SETS = {  # name: (width, height, avif q, webp q)
    "720": (720, 1280, 55, 76),
    "540": (540, 960, 48, 70),
}
# Clips (1-based inclusive source frames, speed-up). Hard cuts sit at 61, 107, 150, 191, 240.
CLIPS = [
    ("hold-drop", 1, 60, 1.35),
    ("smash", 61, 106, 1.15),
    ("sear", 107, 138, 1.30),
    ("melt", 150, 186, 1.30),
    ("stack", 191, 239, 1.15),
    ("plate", 240, 298, 1.80),
]
OVERLAP = [3, 6, 6, 6, 6]  # baked dissolve length (frames) entering clips 2..6
# Captions (hold, drop, smash, sear, melt, stack, plate) start at these source frames.
CAPTION_SRC = [1, 33, 61, 107, 150, 196, 248]
# Key stills (source frames) for the static beats / poster.
KEYS = [1, 40, 98, 125, 184, 216, 298]

# Static artefact: pale pointed bar, x~887-912, y>=1700 (bottom right). Fill row-wise
# from the clean neighbouring columns.
BAR_X0, BAR_X1, BAR_Y0 = 881, 917, 1694


def clean(a: np.ndarray) -> np.ndarray:
    a = a.astype(np.float32)
    left = a[BAR_Y0:, BAR_X0 - 9 : BAR_X0 - 5].mean(axis=1)
    right = a[BAR_Y0:, BAR_X1 + 5 : BAR_X1 + 9].mean(axis=1)
    for x in range(BAR_X0, BAR_X1):
        t = (x - BAR_X0 + 0.5) / (BAR_X1 - BAR_X0)
        a[BAR_Y0:, x] = left * (1 - t) + right * t
    return a


def smooth(t: float) -> float:
    return t * t * (3 - 2 * t)


def main() -> None:
    tmp = Path(tempfile.mkdtemp(prefix="patyfy-video-"))
    subprocess.check_call(["ffmpeg", "-v", "error", "-i", str(SRC), "-vsync", "0", str(tmp / "s_%03d.png")])

    @lru_cache(maxsize=12)
    def src(i: int) -> np.ndarray:  # 1-based, cleaned float32
        return clean(np.asarray(Image.open(tmp / f"s_{i:03d}.png").convert("RGB")))

    def u8(a: np.ndarray) -> np.ndarray:
        return np.clip(a + 0.5, 0, 255).astype(np.uint8)

    def sample(pos: float) -> np.ndarray:  # pos: float 1-based source position
        lo = int(np.floor(pos))
        fr = pos - lo
        if fr < 0.02:
            return src(lo)
        return src(lo) * (1 - fr) + src(min(lo + 1, 298)) * fr

    clips = []
    for name, a, b, speed in CLIPS:
        step = SRC_FPS * speed / FPS
        n = int(round((b - a) / step)) + 1
        clips.append([name, np.linspace(a, b, n)])
    # Timeline with overlaps
    frames: list[np.ndarray] = []
    starts: list[int] = []
    prev_tail: list[np.ndarray] = []
    for ci, (name, pos) in enumerate(clips):
        k = OVERLAP[ci - 1] if ci else 0
        cur = [u8(sample(p)) for p in pos]
        if ci:
            for j in range(k):
                w = smooth((j + 0.5) / k)
                o = frames[len(frames) - k + j].astype(np.float32)
                frames[len(frames) - k + j] = u8(o * (1 - w) + cur[j].astype(np.float32) * w)
            starts.append(len(frames) - k)
            frames.extend(cur[k:])
        else:
            starts.append(0)
            frames.extend(cur)
    n_frames = len(frames)
    print("frames", n_frames, "seconds", round(n_frames / FPS, 2), "clip starts", starts)

    # caption starts (seconds): map the source frame to timeline position
    def src_to_t(sf: int) -> float:
        for ci in range(len(clips) - 1, -1, -1):
            pos = clips[ci][1]
            if sf >= pos[0] - 1e-6:
                idx = int(np.argmin(np.abs(pos - sf))) if sf <= pos[-1] else len(pos) - 1
                return (starts[ci] + idx) / FPS
        return 0.0

    caption_starts = [0.0] + [round(src_to_t(s), 2) for s in CAPTION_SRC[1:]]
    print("captions", caption_starts)

    for name in SETS:
        (OUT / name).mkdir(parents=True, exist_ok=True)

    def encode(png: Path, dst_base: Path, aq: int, wq: int) -> None:
        subprocess.check_call(["avifenc", "-q", str(aq), "-s", "6", "--yuv", "420", str(png), str(dst_base) + ".avif"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.check_call(["cwebp", "-q", str(wq), "-m", "5", "-quiet", str(png), "-o", str(dst_base) + ".webp"])

    def resize(a: np.ndarray, w: int, h: int) -> Image.Image:
        im = Image.fromarray(a if a.dtype == np.uint8 else u8(a)).resize((w, h), Image.LANCZOS)
        return im.filter(ImageFilter.UnsharpMask(radius=0.8, percent=35, threshold=1))

    jobs = []
    pngdir = tmp / "out"
    pngdir.mkdir()
    with ThreadPoolExecutor(max_workers=6) as ex:
        for i, a in enumerate(frames):
            for name, (w, h, aq, wq) in SETS.items():
                p = pngdir / f"{name}_{i:03d}.png"
                resize(a, w, h).save(p)
                jobs.append(ex.submit(encode, p, OUT / name / f"f_{i:03d}", aq, wq))
        for sf, ki in zip(KEYS, range(len(KEYS))):
            a = src(sf)
            for w in (720, 1080):
                h = round(w * 16 / 9)
                p = pngdir / f"k{ki}_{w}.png"
                resize(a, w, h).save(p)
                jobs.append(ex.submit(encode, p, OUT / f"k{ki}-{w}", 52 if w == 720 else 56, 76))
        for j in jobs:
            j.result()

    sizes = {n: sum(f.stat().st_size for f in (OUT / n).glob("*.avif")) for n in SETS}
    sizes_webp = {n: sum(f.stat().st_size for f in (OUT / n).glob("*.webp")) for n in SETS}
    print("avif bytes", sizes, "webp bytes", sizes_webp)
    (OUT / "manifest.json").write_text(json.dumps({
        "frames": n_frames, "fps": FPS, "seconds": round(n_frames / FPS, 3),
        "captionStarts": caption_starts, "avifBytes": sizes, "webpBytes": sizes_webp,
        "source": SRC.name, "artefactFix": [BAR_X0, BAR_X1, BAR_Y0],
    }, indent=2))
    FILMDATA.write_text(
        "// Generated by scripts/build-video-film.py - do not edit.\n"
        f"export const FILM_FRAMES = {n_frames};\n"
        f"export const FILM_FPS = {FPS};\n"
        f"export const FILM_SECONDS = {round(n_frames / FPS, 3)};\n"
        f"export const CAPTION_STARTS = {json.dumps(caption_starts)} as const;\n"
    )
    print("done")


if __name__ == "__main__":
    main()
