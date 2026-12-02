#!/usr/bin/env python3
"""Insert the "gloved hand over the raw ball" still into the make film, right
before the smash (the ball being pressed).

Works on the already-built sequence in public/images/make/seq so it does not
need the 1536 masters. It:
  1. removes the corner generator watermark from the supplied still (inpaint),
  2. drops the two old drop->smash bridge frames (f_08, f_09),
  3. inserts 6 frames: dissolve in, 4 mild centred push-ins, dissolve out,
  4. renumbers everything after, and rewrites manifest.json.

Run once:  python3 scripts/insert-ball-beat.py path/to/original.jpg
Needs: Pillow (with AVIF + WebP), numpy, opencv-python-headless.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
SEQ = ROOT / "public/images/make/seq"
CLEAN = ROOT / "scripts/sources/02c-ball.jpg"
MANIFEST = SEQ / "manifest.json"

W1080, H1080 = 1080, 1936
W720, H720 = 720, 1290
ZOOMS = (1.00, 1.03, 1.06, 1.09)
FX, FY = 0.52, 0.52          # keeps hand and ball both in frame while pushing in
OLD_DROP_LAST = 7            # last Drop master frame
OLD_SMASH_FIRST = 10         # first Smash master frame
OLD_BRIDGES = (8, 9)         # drop->smash blends being replaced
NEW_FRAMES = 6
SHIFT = NEW_FRAMES - len(OLD_BRIDGES)   # +4 for everything from the smash on


def clean_watermark(src: Path) -> Image.Image:
    im = Image.open(src).convert("RGB")
    bgr = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2BGR)
    h, w = bgr.shape[:2]
    mask = np.zeros((h, w), np.uint8)
    x0, y0 = int(w * 0.89), int(h * 0.965)
    region = cv2.cvtColor(bgr[y0:, x0:], cv2.COLOR_BGR2GRAY)
    bg = float(np.median(region))
    mask[y0:, x0:] = (region > bg + 18).astype(np.uint8) * 255
    mask = cv2.dilate(mask, np.ones((7, 7), np.uint8), iterations=2)
    out = cv2.inpaint(bgr, mask, 5, cv2.INPAINT_TELEA)
    return Image.fromarray(cv2.cvtColor(out, cv2.COLOR_BGR2RGB))


def cover_zoom(im: Image.Image, z: float) -> Image.Image:
    w, h = im.size
    cw, ch = w / z, h / z
    dst = W1080 / H1080
    if cw / ch > dst:
        cw = ch * dst
    else:
        ch = cw / dst
    cx, cy = FX * w, FY * h
    x0 = max(0.0, min(w - cw, cx - cw / 2))
    y0 = max(0.0, min(h - ch, cy - ch / 2))
    out = im.crop((x0, y0, x0 + cw, y0 + ch)).resize((W1080, H1080), Image.Resampling.LANCZOS)
    out = ImageEnhance.Contrast(out).enhance(1.02)
    return ImageEnhance.Sharpness(out).enhance(1.06)


def dissolve(a: Image.Image, b: Image.Image, t: float) -> Image.Image:
    return Image.blend(a, b, t)


def save_frame(im: Image.Image, idx: int) -> None:
    for w, h in ((W1080, H1080), (W720, H720)):
        r = im if im.size == (w, h) else im.resize((w, h), Image.Resampling.LANCZOS)
        r.save(SEQ / f"f_{idx:02d}-{w}.webp", "WEBP", quality=80, method=4)
        r.save(SEQ / f"f_{idx:02d}-{w}.avif", "AVIF", quality=68, speed=4, subsampling="4:2:0")


def main() -> None:
    meta = json.loads(MANIFEST.read_text())
    if any(str(f.get("kind", "")).startswith("ball") for f in meta["frames"]):
        sys.exit("ball beat already inserted")
    if len(sys.argv) < 2:
        sys.exit("usage: insert-ball-beat.py original.jpg")

    CLEAN.parent.mkdir(parents=True, exist_ok=True)
    ball = clean_watermark(Path(sys.argv[1]))
    ball.save(CLEAN, "JPEG", quality=92)

    drop_last = Image.open(SEQ / f"f_{OLD_DROP_LAST:02d}-{W1080}.webp").convert("RGB")
    smash_first = Image.open(SEQ / f"f_{OLD_SMASH_FIRST:02d}-{W1080}.webp").convert("RGB")
    pushes = [cover_zoom(ball, z) for z in ZOOMS]
    new = [dissolve(drop_last, pushes[0], 0.5), *pushes, dissolve(pushes[-1], smash_first, 0.5)]
    assert len(new) == NEW_FRAMES

    # 1. remove old bridges
    for i in OLD_BRIDGES:
        for p in SEQ.glob(f"f_{i:02d}-*"):
            p.unlink()
    # 2. shift everything from the smash on (descending so nothing is overwritten)
    last = meta["count"] - 1
    for i in range(last, OLD_SMASH_FIRST - 1, -1):
        for p in SEQ.glob(f"f_{i:02d}-*"):
            p.rename(SEQ / p.name.replace(f"f_{i:02d}-", f"f_{i + SHIFT:02d}-"))
    # 3. write the six new frames at f_08 .. f_13
    for k, im in enumerate(new):
        save_frame(im, OLD_BRIDGES[0] + k)

    # 4. manifest
    kinds = ["ball-dissolve-in", "ball", "ball", "ball", "ball", "ball-dissolve-out"]
    frames = [f for f in meta["frames"] if f["i"] < OLD_BRIDGES[0]]
    for k, kind in enumerate(kinds):
        i = OLD_BRIDGES[0] + k
        z = ZOOMS[k - 1] if kind == "ball" else None
        frames.append({"i": i, "beat": 1, "kind": kind, "zoom": z, "file": f"f_{i:02d}.png"})
    for f in meta["frames"]:
        if f["i"] >= OLD_SMASH_FIRST:
            i = f["i"] + SHIFT
            frames.append({**f, "i": i, "file": f"f_{i:02d}.png"})
    meta["frames"] = frames
    meta["count"] = len(frames)
    meta["duration"] = 7.9
    MANIFEST.write_text(json.dumps(meta, indent=2))
    print("frames:", len(frames), "smash now starts at", OLD_SMASH_FIRST + SHIFT)


if __name__ == "__main__":
    main()
