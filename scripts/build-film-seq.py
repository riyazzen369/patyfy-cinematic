#!/usr/bin/env python3
"""Build a 30-ish frame cinematic make sequence from the 7 masters.

Intra-shot frames are mild centred push-ins from the 1536 masters (LANCZOS).
Inter-shot frames are DIS optical-flow blends, falling back to a soft dissolve
when the warp would smear. Encodes AVIF (q68, 4:2:0) and WebP at 720 and 1080.
"""
from __future__ import annotations

import json
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

BURGER = Path("/workspace/patyfy/ref/burger")
WORK = Path("/tmp/patyfy-film")
PNG = WORK / "png"
SHEET = WORK / "contact.jpg"
OUT = Path("/workspace/patyfy-cinematic/public/images/make/seq")
MANIFEST = OUT / "manifest.json"

SHOTS = [
    "01-hold",
    "02-drop",
    "03-smash",
    "04-sear",
    "05-melt",
    "06-stack",
    "07-plate",
]
# Mild push-ins; the plate stays almost full-frame so the burger stays legible.
ZOOMS = [
    (1.00, 1.04, 1.08),
    (1.02, 1.06, 1.10),
    (1.02, 1.07, 1.10),
    (1.02, 1.06, 1.10),
    (1.02, 1.06, 1.09),
    (1.00, 1.04, 1.08),
    (1.00, 1.03, 1.05),
]
FX, FY = 0.50, 0.48
W1080, H1080 = 1080, 1936
W720, H720 = 720, 1290
AVIF_Q = 68
WEBP_Q = 80


def cover_zoom(im: Image.Image, z: float, out_w: int, out_h: int) -> Image.Image:
    w, h = im.size
    cw, ch = w / z, h / z
    # Match the output aspect by expanding the crop on the shorter side of the ratio.
    src_aspect = cw / ch
    dst_aspect = out_w / out_h
    if src_aspect > dst_aspect:
        cw = ch * dst_aspect
    else:
        ch = cw / dst_aspect
    cx, cy = FX * w, FY * h
    x0 = max(0.0, min(w - cw, cx - cw / 2))
    y0 = max(0.0, min(h - ch, cy - ch / 2))
    crop = im.crop((x0, y0, x0 + cw, y0 + ch))
    out = crop.resize((out_w, out_h), Image.Resampling.LANCZOS)
    out = ImageEnhance.Contrast(out).enhance(1.02)
    out = ImageEnhance.Sharpness(out).enhance(1.06)
    return out


def to_bgr(im: Image.Image) -> np.ndarray:
    return cv2.cvtColor(np.asarray(im.convert("RGB")), cv2.COLOR_RGB2BGR)


def to_pil(bgr: np.ndarray) -> Image.Image:
    return Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))


def smear_score(img: np.ndarray) -> float:
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    lap = cv2.Laplacian(gray, cv2.CV_32F)
    return float(lap.var())


def flow_blend(a: np.ndarray, b: np.ndarray, t: float) -> np.ndarray:
    h, w = a.shape[:2]
    scale = 480 / w
    sw, sh = int(w * scale), int(h * scale)
    a_s = cv2.resize(a, (sw, sh), interpolation=cv2.INTER_AREA)
    b_s = cv2.resize(b, (sw, sh), interpolation=cv2.INTER_AREA)
    ga = cv2.cvtColor(a_s, cv2.COLOR_BGR2GRAY)
    gb = cv2.cvtColor(b_s, cv2.COLOR_BGR2GRAY)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    fw = dis.calc(ga, gb, None)
    bw = dis.calc(gb, ga, None)
    # upsample flow to full res
    fw = cv2.resize(fw, (w, h), interpolation=cv2.INTER_LINEAR) / scale
    bw = cv2.resize(bw, (w, h), interpolation=cv2.INTER_LINEAR) / scale
    grid_x, grid_y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    wa = cv2.remap(
        a,
        grid_x + fw[:, :, 0] * t,
        grid_y + fw[:, :, 1] * t,
        interpolation=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT,
    )
    wb = cv2.remap(
        b,
        grid_x + bw[:, :, 0] * (1.0 - t),
        grid_y + bw[:, :, 1] * (1.0 - t),
        interpolation=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT,
    )
    # occlusion-ish: prefer the sharper of the two, still mixed by t
    mixed = wa * (1.0 - t) + wb * t
    return np.clip(mixed, 0, 255).astype(np.uint8)


def dissolve(a: np.ndarray, b: np.ndarray, t: float) -> np.ndarray:
    return np.clip(a * (1.0 - t) + b * t, 0, 255).astype(np.uint8)


def midframe(a: np.ndarray, b: np.ndarray, t: float) -> np.ndarray:
    warped = flow_blend(a, b, t)
    faded = dissolve(a, b, t)
    # If the warp softens the image a lot vs the dissolve, mix in dissolve.
    sa, sw, sf = smear_score(a), smear_score(warped), smear_score(faded)
    # a and b sharpness baseline
    sb = smear_score(b)
    base = min(sa, sb)
    if sw < base * 0.45:
        # too smeared — mostly dissolve, keep a hint of warp
        out = (warped * 0.25 + faded * 0.75).astype(np.uint8)
        kind = "dissolve"
    else:
        out = warped
        kind = "flow"
    return out, kind, sw, base


def encode_one(png: Path, width: int, height: int, out_dir: Path) -> tuple[str, int, int]:
    stem = png.stem
    resized = WORK / "enc" / f"{stem}-{width}.png"
    resized.parent.mkdir(parents=True, exist_ok=True)
    if width == W1080:
        im = Image.open(png)
        # already 1080
        if im.size != (width, height):
            im = im.resize((width, height), Image.Resampling.LANCZOS)
        im.save(resized, "PNG")
    else:
        im = Image.open(png).resize((width, height), Image.Resampling.LANCZOS)
        im.save(resized, "PNG")
    avif = out_dir / f"{stem}-{width}.avif"
    webp = out_dir / f"{stem}-{width}.webp"
    subprocess.check_call(
        ["avifenc", "-q", str(AVIF_Q), "-s", "4", "--yuv", "420", str(resized), str(avif)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    subprocess.check_call(
        ["cwebp", "-q", str(WEBP_Q), "-m", "4", "-sharp_yuv", "-quiet", str(resized), "-o", str(webp)],
    )
    return stem, avif.stat().st_size, webp.stat().st_size


def contact_sheet(paths: list[Path], out: Path) -> None:
    ims = [Image.open(p).convert("RGB") for p in paths]
    tw, th = 160, int(160 * H1080 / W1080)
    cols = 8
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw, rows * th), (0, 0, 0))
    for i, im in enumerate(ims):
        sheet.paste(im.resize((tw, th), Image.Resampling.BOX), ((i % cols) * tw, (i // cols) * th))
    sheet.save(out, "JPEG", quality=86)
    print("contact", out, sheet.size)


def main() -> None:
    PNG.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    masters = [Image.open(BURGER / f"{name}.png").convert("RGB") for name in SHOTS]
    frames: list[dict] = []
    pngs: list[Path] = []

    def add(im: Image.Image, beat: int, kind: str, zoom: float | None = None) -> None:
        idx = len(frames)
        path = PNG / f"f_{idx:02d}.png"
        im.save(path, "PNG")
        frames.append({"i": idx, "beat": beat, "kind": kind, "zoom": zoom, "file": path.name})
        pngs.append(path)
        print(f"  frame {idx:02d} beat={beat} {kind} z={zoom}")

    print("building push-ins and bridges…")
    prev_last: np.ndarray | None = None
    for si, (name, zooms) in enumerate(zip(SHOTS, ZOOMS)):
        shot_frames = [cover_zoom(masters[si], z, W1080, H1080) for z in zooms]
        if prev_last is not None:
            nxt = to_bgr(shot_frames[0])
            for t in (0.32, 0.68):
                mid, kind, sw, base = midframe(prev_last, nxt, t)
                add(to_pil(mid), si - 1 if t < 0.5 else si, f"bridge-{kind}", None)
                print(f"    smear warp={sw:.1f} base={base:.1f}")
        for z, im in zip(zooms, shot_frames):
            add(im, si, "shot", z)
        prev_last = to_bgr(shot_frames[-1])

    contact_sheet(pngs, SHEET)

    print("encoding…")
    sizes: dict[str, dict] = {}
    jobs = []
    with ThreadPoolExecutor(max_workers=4) as ex:
        for png in pngs:
            for w, h in ((W720, H720), (W1080, H1080)):
                jobs.append(ex.submit(encode_one, png, w, h, OUT))
        for fut in as_completed(jobs):
            stem, av, wp = fut.result()
            sizes.setdefault(stem, {})["avif"] = sizes.get(stem, {}).get("avif", 0) + av
            # just log
            print(f"  encoded {stem} avif={av} webp={wp}")

    manifest = {
        "count": len(frames),
        "duration": 5.5,
        "width": W1080,
        "height": H1080,
        "sizes": [720, 1080],
        "frames": frames,
        "beats": SHOTS,
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2))
    total = sum(p.stat().st_size for p in OUT.glob("*.avif")) + sum(p.stat().st_size for p in OUT.glob("*.webp"))
    print(f"wrote {len(frames)} frames, total encoded bytes {total/1e6:.2f} MB, manifest {MANIFEST}")


if __name__ == "__main__":
    main()
