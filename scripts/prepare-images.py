#!/usr/bin/env python3
"""Regenerate make stills and lineup cutouts: native crops, Real-ESRGAN when short, light denoise/sharpen, AVIF+WebP."""
from __future__ import annotations

import math
import shutil
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

ROOT = Path("/workspace/patyfy-cinematic")
PUBLIC = ROOT / "public" / "images"
BURGER = Path("/workspace/patyfy/ref/burger")
OUT_MAKE = PUBLIC / "make"
OUT_PROD = PUBLIC / "products"
WORK = Path("/tmp/patyfy-key10/work")
MODEL = Path("/tmp/patyfy-key10/models/realesrgan-x2plus-fp16.onnx")
WORK.mkdir(parents=True, exist_ok=True)

# Recovered from the live 1536 webps vs full-res masters (refined below).
BRIDGES = {
    "01b-hold-macro": ("01-hold.png", 364, 200, 880, 1580),
    "02b-drop-fall": ("02-drop.png", 308, 276, 920, 1648),
    "03b-smash-press": ("03-smash.png", 284, 244, 960, 1720),
    "04b-sear-crust": ("04-sear.png", 356, 532, 880, 1580),
    "05b-melt-drip": ("05-melt.png", 132, 624, 844, 1512),
    "06b-stack-crown": ("06-stack.png", 308, 8, 920, 1648),
    "07b-plate-close": ("07-plate.png", 268, 376, 996, 1788),
}

FULL = {
    "01-hold": "01-hold.png",
    "02-drop": "02-drop.png",
    "03-smash": "03-smash.png",
    "04-sear": "04-sear.png",
    "05-melt": "05-melt.png",
    "06-stack": "06-stack.png",
    "07-plate": "07-plate.png",
}

# Target long-side widths. Aspect preserved from each source.
WIDTHS = (720, 1080, 1440)
WEBP_Q = 85
AVIF_Q = 83
MIN_NATIVE = 1440
_session = None


def refine_box(master: np.ndarray, x: int, y: int, w: int, h: int, existing_webp: Path) -> tuple[int, int, int, int]:
    """Nudge the coarse 4px-grid box by a small full-res search if a reference still exists."""
    if not existing_webp.exists():
        return x, y, w, h
    crop = cv2.imread(str(existing_webp), cv2.IMREAD_COLOR)
    if crop is None:
        return x, y, w, h
    mh, mw = master.shape[:2]
    best = (x, y, w, h, -1.0)
    for dw in (-8, 0, 8):
        for dh in (-8, 0, 8):
            ww, hh = w + dw, h + dh
            if ww < 32 or hh < 32:
                continue
            templ = cv2.resize(crop, (ww, hh), interpolation=cv2.INTER_AREA)
            tg = cv2.cvtColor(templ, cv2.COLOR_BGR2GRAY)
            for ox in range(-16, 17, 8):
                for oy in range(-16, 17, 8):
                    xx, yy = x + ox, y + oy
                    if xx < 0 or yy < 0 or xx + ww > mw or yy + hh > mh:
                        continue
                    patch = cv2.cvtColor(master[yy : yy + hh, xx : xx + ww], cv2.COLOR_BGR2GRAY)
                    # Downsample both for speed
                    p = cv2.resize(patch, (160, 160), interpolation=cv2.INTER_AREA)
                    t = cv2.resize(tg, (160, 160), interpolation=cv2.INTER_AREA)
                    num = (p.astype(np.float32) - p.mean()) * (t.astype(np.float32) - t.mean())
                    den = p.std() * t.std() * p.size
                    score = float(num.sum() / den) if den else -1
                    if score > best[4]:
                        best = (xx, yy, ww, hh, score)
    print(f"  refine {existing_webp.name}: ({x},{y},{w},{h}) -> {best[:4]} score={best[4]:.3f}")
    return best[0], best[1], best[2], best[3]


def session():
    global _session
    if _session is None:
        import onnxruntime as ort
        so = ort.SessionOptions()
        so.intra_op_num_threads = 4
        so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        _session = ort.InferenceSession(str(MODEL), so, providers=["CPUExecutionProvider"])
    return _session


def esrgan_x2(bgr: np.ndarray, tile: int = 192, overlap: int = 16) -> np.ndarray:
    """Real-ESRGAN x2plus, tiled, RGB 0-1 NCHW float32."""
    sess = session()
    h, w = bgr.shape[:2]
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    pad_y = (tile - ((h - overlap) % (tile - overlap))) % (tile - overlap)
    pad_x = (tile - ((w - overlap) % (tile - overlap))) % (tile - overlap)
    # simpler: pad to tile multiples with reflect
    pad_h = (math.ceil(h / (tile - overlap)) * (tile - overlap) + overlap) if h > tile else max(tile, h)
    # even simpler tiling loop
    step = tile - overlap
    out = np.zeros((h * 2, w * 2, 3), dtype=np.float32)
    weight = np.zeros((h * 2, w * 2, 1), dtype=np.float32)
    ys = list(range(0, max(1, h - overlap), step))
    xs = list(range(0, max(1, w - overlap), step))
    if not ys:
        ys = [0]
    if not xs:
        xs = [0]
    # ensure last tile covers the end
    if ys[-1] + tile < h:
        ys.append(h - tile)
    if xs[-1] + tile < w:
        xs.append(w - tile)
    ys = [max(0, min(y, max(0, h - tile))) for y in ys]
    xs = [max(0, min(x, max(0, w - tile))) for x in xs]
    # unique
    ys = list(dict.fromkeys(ys))
    xs = list(dict.fromkeys(xs))
    total = len(ys) * len(xs)
    n = 0
    for y in ys:
        th = min(tile, h - y)
        for x in xs:
            tw = min(tile, w - x)
            # pad small edge tiles to at least 16
            patch = rgb[y : y + th, x : x + tw]
            ph, pw = patch.shape[:2]
            pad_b = (16 - ph % 16) % 16
            pad_r = (16 - pw % 16) % 16
            if pad_b or pad_r:
                patch = np.pad(patch, ((0, pad_b), (0, pad_r), (0, 0)), mode="reflect")
            inp = np.transpose(patch, (2, 0, 1))[None]
            outp = sess.run(["output"], {"input": inp})[0][0]
            outp = np.transpose(outp, (1, 2, 0))
            oh, ow = ph * 2, pw * 2
            outp = outp[:oh, :ow]
            yy, xx = y * 2, x * 2
            # linear fade in overlap
            mask = np.ones((oh, ow, 1), dtype=np.float32)
            fade = overlap * 2
            if fade > 0:
                for i in range(min(fade, oh)):
                    mask[i, :, 0] *= (i + 1) / fade
                    mask[oh - 1 - i, :, 0] *= (i + 1) / fade
                for i in range(min(fade, ow)):
                    mask[:, i, 0] *= (i + 1) / fade
                    mask[:, ow - 1 - i, 0] *= (i + 1) / fade
            out[yy : yy + oh, xx : xx + ow] += outp * mask
            weight[yy : yy + oh, xx : xx + ow] += mask
            n += 1
            if n % 4 == 0 or n == total:
                print(f"    esrgan {n}/{total}  tile {tw}x{th} at {x},{y}", flush=True)
    weight = np.maximum(weight, 1e-6)
    rgb2 = np.clip(out / weight, 0, 1)
    bgr2 = cv2.cvtColor((rgb2 * 255).astype(np.uint8), cv2.COLOR_RGB2BGR)
    return bgr2


def denoise_sharpen(bgr: np.ndarray) -> np.ndarray:
    # Light chroma-aware denoise, then a gentle unsharp.
    h, w = bgr.shape[:2]
    h_param = 2.4 if min(h, w) >= 1000 else 2.0
    clean = cv2.fastNlMeansDenoisingColored(bgr, None, h_param, h_param, 7, 21)
    blur = cv2.GaussianBlur(clean, (0, 0), 0.9)
    sharp = cv2.addWeighted(clean, 1.28, blur, -0.28, 0)
    return sharp


def encode_still(bgr: np.ndarray, dest_stem: Path, widths=WIDTHS) -> None:
    """Write -720/1080/1440 webp + avif from a BGR uint8 full-res image."""
    dest_stem.parent.mkdir(parents=True, exist_ok=True)
    h, w = bgr.shape[:2]
    for tw in widths:
        if w >= h:
            nh = max(1, round(h * (tw / w)))
            nw = tw
        else:
            nw = tw
            nh = max(1, round(h * (tw / w)))
        # never upscale for encode; if source is smaller, cap
        if tw > w:
            nw, nh = w, h
            # still write under the requested name only if we have at least this width,
            # otherwise skip this width
            if w < tw - 8:
                print(f"  skip {dest_stem.name}-{tw}: source only {w}px")
                continue
        interp = cv2.INTER_AREA if (nw < w or nh < h) else cv2.INTER_CUBIC
        resized = cv2.resize(bgr, (nw, nh), interpolation=interp) if (nw, nh) != (w, h) else bgr
        rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB)
        png = WORK / f"{dest_stem.name}-{tw}.png"
        Image.fromarray(rgb).save(png, format="PNG")
        webp = Path(str(dest_stem) + f"-{tw}.webp")
        avif = Path(str(dest_stem) + f"-{tw}.avif")
        subprocess.check_call(
            ["cwebp", "-q", str(WEBP_Q), "-m", "6", "-sharp_yuv", "-quiet", str(png), "-o", str(webp)]
        )
        subprocess.check_call(
            ["avifenc", "-q", str(AVIF_Q), "-s", "4", "-y", "444", str(png), str(avif)],
            stdout=subprocess.DEVNULL,
        )
        png.unlink(missing_ok=True)
        print(f"  wrote {webp.name} {webp.stat().st_size//1024}K  {avif.name} {avif.stat().st_size//1024}K  {nw}x{nh}")


def encode_rgba(im: Image.Image, dest_stem: Path, widths=WIDTHS) -> None:
    dest_stem.parent.mkdir(parents=True, exist_ok=True)
    w, h = im.size
    for tw in widths:
        if w >= h:
            nh = max(1, round(h * (tw / w)))
            nw = tw
        else:
            nw = tw
            nh = max(1, round(h * (tw / w)))
        if tw > w:
            if w < tw - 8:
                print(f"  skip {dest_stem.name}-{tw}: source only {w}px")
                continue
            nw, h_ = w, h
            nh = h
        resized = im.resize((nw, nh), Image.Resampling.LANCZOS) if (nw, nh) != (w, h) else im
        # slight sharpen
        resized = resized.filter(ImageFilter.UnsharpMask(radius=0.9, percent=28, threshold=2))
        png = WORK / f"{dest_stem.name}-{tw}.png"
        resized.save(png, format="PNG")
        webp = Path(str(dest_stem) + f"-{tw}.webp")
        avif = Path(str(dest_stem) + f"-{tw}.avif")
        subprocess.check_call(
            ["cwebp", "-q", str(WEBP_Q), "-m", "6", "-alpha_q", "95", "-sharp_yuv", "-quiet", str(png), "-o", str(webp)]
        )
        subprocess.check_call(
            ["avifenc", "-q", str(AVIF_Q), "-s", "4", str(png), str(avif)],
            stdout=subprocess.DEVNULL,
        )
        png.unlink(missing_ok=True)
        print(f"  wrote {webp.name} {webp.stat().st_size//1024}K  {avif.name} {avif.stat().st_size//1024}K  {nw}x{nh}")


def defringe(im: Image.Image) -> Image.Image:
    """Tighten semi-transparent edges and spill light fringes (halos)."""
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    arr = np.array(im)
    rgb = arr[:, :, :3].astype(np.int16)
    a = arr[:, :, 3]
    # contract alpha 1px to drop leftover halo
    k = np.ones((3, 3), np.uint8)
    a2 = cv2.erode(a, k, iterations=1)
    # for remaining fringe, despill toward premultiplied (kill light fringe)
    fringe = (a2 > 8) & (a2 < 250)
    lum = rgb.max(axis=2)
    # if a fringe pixel is brighter than a nearby opaque pixel, pull it down
    opaque = a2 >= 250
    if opaque.any():
        # slight darken of bright fringe
        rgb[fringe & (lum > 180)] = (rgb[fringe & (lum > 180)] * 0.82).astype(np.int16)
    # zero rgb where fully transparent
    rgb[a2 < 8] = 0
    a2[a2 < 8] = 0
    out = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), a2])
    return Image.fromarray(out, "RGBA")


def bbox_tight(im: Image.Image, pad: int = 8) -> Image.Image:
    if im.mode != "RGBA":
        return im
    a = im.getchannel("A")
    box = a.getbbox()
    if not box:
        return im
    l, t, r, b = box
    l = max(0, l - pad)
    t = max(0, t - pad)
    r = min(im.width, r + pad)
    b = min(im.height, b + pad)
    return im.crop((l, t, r, b))


def process_full():
    for name, src_name in FULL.items():
        src = BURGER / src_name
        print(f"\n== full {name} ==")
        bgr = cv2.imread(str(src), cv2.IMREAD_COLOR)
        bgr = denoise_sharpen(bgr)
        encode_still(bgr, OUT_MAKE / name)


def process_bridges():
    for name, (src_name, x, y, w, h) in BRIDGES.items():
        src = BURGER / src_name
        print(f"\n== bridge {name} ==")
        master = cv2.imread(str(src), cv2.IMREAD_COLOR)
        existing = OUT_MAKE / f"{name}-1536.webp"
        # refine skipped; boxes recovered at ~4px from live stills
        mh, mw = master.shape[:2]
        x = max(0, min(x, mw - 8))
        y = max(0, min(y, mh - 8))
        w = min(w, mw - x)
        h = min(h, mh - y)
        # keep 9:16-ish of the master (1536/2752)
        aspect = 1536 / 2752
        # snap height from width
        target_h = int(round(w / aspect))
        if y + target_h <= mh:
            h = target_h
        elif y + h > mh:
            h = mh - y
        crop = master[y : y + h, x : x + w]
        print(f"  crop {w}x{h} at {x},{y} from {src_name}")
        if w < MIN_NATIVE:
            print(f"  native {w}px < {MIN_NATIVE}, Real-ESRGAN x2")
            crop = esrgan_x2(crop)
            print(f"  upscaled to {crop.shape[1]}x{crop.shape[0]}")
        crop = denoise_sharpen(crop)
        encode_still(crop, OUT_MAKE / name)


def upscale_rgba_if_needed(im: Image.Image, min_w: int = MIN_NATIVE) -> Image.Image:
    if im.width >= min_w:
        return im
    print(f"  rgba {im.width}px < {min_w}, Real-ESRGAN x2 on RGB, keep alpha")
    rgba = np.array(im.convert("RGBA"))
    bgr = cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2BGR)
    a = rgba[:, :, 3]
    up = esrgan_x2(bgr)
    a2 = cv2.resize(a, (up.shape[1], up.shape[0]), interpolation=cv2.INTER_LINEAR)
    rgb = cv2.cvtColor(up, cv2.COLOR_BGR2RGB)
    out = np.dstack([rgb, a2])
    return Image.fromarray(out, "RGBA")


def process_products():
    # Official tight cutouts where present; smash from the generated product still.
    jobs = [
        ("smash", Path("/workspace/patyfy/ref/products/smash.png"), True),
        ("fries", Path("/workspace/patyfy/ref/menu/cutouts/fries-tight.png"), True),
        ("nashville", Path("/workspace/patyfy/ref/menu/v2/cutouts/nashville-chicken-tight.png"), False),
        ("churros", Path("/workspace/patyfy/ref/menu/v2/cutouts/churros-tight.png"), False),
        ("milo", Path("/workspace/patyfy/ref/menu/cutouts/milo-tight.png"), False),
        ("iced-milo", Path("/workspace/patyfy/ref/menu/cutouts/iced-milo-tight.png"), False),
    ]
    for name, src, maybe_up in jobs:
        print(f"\n== product {name} ==")
        im = Image.open(src).convert("RGBA")
        im = defringe(im)
        im = bbox_tight(im, pad=10)
        if maybe_up or im.width < MIN_NATIVE:
            # Only ESRGAN when the asset would be upscaled on a 3x 78vw phone.
            # Smash and fries are under 1440; others already exceed it.
            if im.width < MIN_NATIVE:
                im = upscale_rgba_if_needed(im, MIN_NATIVE)
                im = defringe(im)
        encode_rgba(im, OUT_PROD / name)


def extra_assets():
    # Smaller brand mark for the 44px header at 2x/3x
    logo = Image.open(PUBLIC / "logo-256.webp").convert("RGBA")
    small = logo.resize((128, 128), Image.Resampling.LANCZOS)
    small.save(PUBLIC / "logo-128.webp", "WEBP", quality=90, method=6)
    print("wrote logo-128.webp")

    # OG 1200x630 — official logo on black, not redrawn
    canvas = Image.new("RGB", (1200, 630), (10, 10, 11))
    mark = Image.open(PUBLIC / "logo-832.webp").convert("RGBA")
    mark = mark.resize((420, 420), Image.Resampling.LANCZOS)
    canvas.paste(mark, (90, 105), mark)
    # typographic wordmark via Pillow is not the official script; leave the logo
    # and a simple sans line using a system font if present
    try:
        from PIL import ImageDraw, ImageFont
        draw = ImageDraw.Draw(canvas)
        try:
            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 36)
            font_sm = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 22)
        except OSError:
            font = font_sm = ImageFont.load_default()
        draw.text((560, 240), "PATYFY", fill=(244, 240, 234), font=font)
        draw.text((560, 300), "Taste that lingers.", fill=(224, 168, 90), font=font_sm)
        draw.text((560, 360), "Thillai Nagar, Trichy", fill=(184, 176, 166), font=font_sm)
    except Exception as e:
        print("og text skip", e)
    og = PUBLIC / "og-1200.jpg"
    canvas.save(og, "JPEG", quality=90, optimize=True)
    print("wrote", og, og.stat().st_size // 1024, "K")


def prune_old_make():
    # Remove 1536 derivatives once 1440 exists
    for p in OUT_MAKE.glob("*-1536.webp"):
        p.unlink()
        print("removed", p.name)


def main():
    extra_assets()
    # The opening film now comes from the AI video (scripts/build-video-film.py); the old
    # make masters / bridges (process_full, process_bridges) are no longer used by the site.
    process_products()
    prune_old_make()
    print("\nDONE")


if __name__ == "__main__":
    main()
