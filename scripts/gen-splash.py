#!/usr/bin/env python3
"""Generate iOS home-screen launch images from public/logo.png.

iOS shows a black frame when launching a standalone PWA unless an
`apple-touch-startup-image` matches the device exactly, so one PNG per
supported viewport/DPR is required. Re-run after changing the logo:

    python3 scripts/gen-splash.py

Keep the SIZES list in sync with src/components/pwa/apple-splash-links.tsx.
"""

import os

from PIL import Image

# (pixel_w, pixel_h) — CSS size and DPR live in apple-splash-links.tsx.
SIZES = [
    (1320, 2868),  # iPhone 16 Pro Max
    (1206, 2622),  # 16 Pro
    (1290, 2796),  # 15/16 Plus, 14/15 Pro Max
    (1179, 2556),  # 14 Pro, 15, 16
    (1284, 2778),  # 12/13/14 Pro Max
    (1170, 2532),  # 12/13/14
    (1125, 2436),  # X, XS, 11 Pro
    (1242, 2688),  # XS Max, 11 Pro Max
    (828, 1792),   # XR, 11
    (750, 1334),   # SE 2/3, 8
    (1242, 2208),  # 8 Plus
    (640, 1136),   # SE 1
    (1536, 2048),  # iPad 9.7 / mini
    (1668, 2388),  # iPad Pro 11
    (2048, 2732),  # iPad Pro 12.9
]

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BG = (255, 255, 255, 255)  # must match manifest.ts background_color
LOGO_RATIO = 0.28  # of the shorter edge


def main() -> None:
    logo = Image.open(os.path.join(ROOT, "public/logo.png")).convert("RGBA")
    outdir = os.path.join(ROOT, "public/splash")
    os.makedirs(outdir, exist_ok=True)

    for w, h in SIZES:
        canvas = Image.new("RGBA", (w, h), BG)
        target = int(min(w, h) * LOGO_RATIO)
        mark = logo.resize((target, target), Image.LANCZOS)
        canvas.alpha_composite(mark, ((w - target) // 2, (h - target) // 2))
        path = os.path.join(outdir, f"splash-{w}x{h}.png")
        canvas.convert("RGB").save(path, "PNG", optimize=True)
        print(f"{path} ({os.path.getsize(path)} bytes)")


if __name__ == "__main__":
    main()
