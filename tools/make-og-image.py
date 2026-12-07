"""Render react-app/public/og-image.png, the 1200x630 link-preview picture that
Facebook, LinkedIn, X and messaging apps show when the app's URL is pasted.

Draws Ohio's 88 counties from this app's own boundary file with one dot per
institution, coloured by control (public / private) as on the map, and the
title block on the left.

Run from the repo root (either shell):
    python tools\\make-og-image.py
Needs Pillow (pip install pillow). Re-run whenever the data, the app's look or
the tagline changes, then commit the PNG.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "react-app" / "public" / "og-image.png"
COUNTIES = ROOT / "react-app" / "public" / "boundaries" / "ohio-counties-layer.json"
INSTITUTIONS = ROOT / "react-app" / "src" / "data" / "institutions.json"

W, H = 1200, 630
SCALE = 2  # draw at 2x and downsample for smooth edges

BG = "#f0f4f8"
PANEL = "#002868"       # the app's header blue
FILL = "#dbe5f1"
EDGE = "#94a3b8"
TEXT = "#ffffff"
MUTED = "#c9d6ee"
ACCENT = "#BF0A30"      # the app's header red

# Same colours as CONTROL_COLOR in react-app/src/utils/icons.ts
CONTROL_COLOR = {"Public": "#1a56c4", "Private": "#c0392b"}

FONT_DIRS = [Path("/usr/share/fonts/truetype"), Path("C:/Windows/Fonts")]
FONT_FILES = {
    "Bold": ["lato/Lato-Bold.ttf", "dejavu/DejaVuSans-Bold.ttf", "segoeuib.ttf", "arialbd.ttf"],
    "Regular": ["lato/Lato-Regular.ttf", "dejavu/DejaVuSans.ttf", "segoeui.ttf", "arial.ttf"],
}


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    for d in FONT_DIRS:
        for f in FONT_FILES[name]:
            if (d / f).exists():
                return ImageFont.truetype(str(d / f), size)
    return ImageFont.load_default()


def rings(geom: dict):
    if geom["type"] == "Polygon":
        yield from geom["coordinates"]
    elif geom["type"] == "MultiPolygon":
        for poly in geom["coordinates"]:
            yield from poly


def main() -> None:
    feats = json.loads(COUNTIES.read_text(encoding="utf-8"))["features"]
    assert len(feats) == 88, len(feats)
    insts = json.loads(INSTITUTIONS.read_text(encoding="utf-8"))

    lons = [p[0] for f in feats for r in rings(f["geometry"]) for p in r]
    lats = [p[1] for f in feats for r in rings(f["geometry"]) for p in r]
    lon0, lon1, lat0, lat1 = min(lons), max(lons), min(lats), max(lats)
    k = math.cos(math.radians((lat0 + lat1) / 2))

    s = SCALE
    img = Image.new("RGB", (W * s, H * s), BG)
    d = ImageDraw.Draw(img)

    panel_w = 500 * s
    d.rectangle([0, 0, panel_w, H * s], fill=PANEL)
    d.rectangle([panel_w, 0, panel_w + 6 * s, H * s], fill=ACCENT)

    area_x0, area_y0 = panel_w + 40 * s, 30 * s
    area_w, area_h = W * s - area_x0 - 40 * s, H * s - 60 * s
    geo_w, geo_h = (lon1 - lon0) * k, (lat1 - lat0)
    sc = min(area_w / geo_w, area_h / geo_h)
    off_x = area_x0 + (area_w - geo_w * sc) / 2
    off_y = area_y0 + (area_h - geo_h * sc) / 2

    def px(lon: float, lat: float) -> tuple[float, float]:
        return (off_x + (lon - lon0) * k * sc, off_y + (lat1 - lat) * sc)

    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    for f in feats:
        for r in rings(f["geometry"]):
            sd.polygon([(x + 6 * s, y + 8 * s) for x, y in (px(p[0], p[1]) for p in r)], fill=(0, 40, 104, 50))
    img.paste(Image.alpha_composite(img.convert("RGBA"), shadow).convert("RGB"))
    d = ImageDraw.Draw(img)
    for f in feats:
        for r in rings(f["geometry"]):
            d.polygon([px(p[0], p[1]) for p in r], fill=FILL, outline=EDGE, width=max(1, int(1.0 * s)))

    # One dot per institution in its control colour with a white ring.
    # Branch campuses first (smaller), main institutions on top.
    for branch, rad, ring in ((True, 5.0 * s, 1.2 * s), (False, 7.0 * s, 1.6 * s)):
        for i in insts:
            if (i["type"] == "University Branch") != branch:
                continue
            x, y = px(i["lng"], i["lat"])
            d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=CONTROL_COLOR.get(i["control"], "#475569"),
                      outline="#ffffff", width=max(1, int(ring)))

    # Title block
    x = 48 * s
    y = 64 * s
    d.text((x, y - 34 * s), "OHIO LEARNING INSTITUTIONS", font=font("Bold", 19 * s), fill=MUTED)
    y += 8 * s
    f_title = font("Bold", 74 * s)
    for word in ("FIND AN", "OHIO", "COLLEGE"):
        d.text((x, y), word, font=f_title, fill=TEXT)
        y += 84 * s
    y += 22 * s
    d.rectangle([x, y, x + 90 * s, y + 5 * s], fill=ACCENT)
    y += 28 * s
    f_body = font("Regular", 25 * s)
    for line in (f"{len(insts)} colleges and universities.",
                 "Search by major, distance from",
                 "home and what you can pay."):
        d.text((x, y), line, font=f_body, fill=MUTED)
        y += 35 * s
    y += 14 * s
    f_key = font("Regular", 21 * s)
    for label, col in (("Public", CONTROL_COLOR["Public"]), ("Private", CONTROL_COLOR["Private"])):
        d.ellipse([x, y + 4 * s, x + 18 * s, y + 22 * s], fill=col, outline="#ffffff", width=2 * s)
        d.text((x + 28 * s, y), label, font=f_key, fill=TEXT)
        x += 150 * s
    x = 48 * s
    d.text((x, H * s - 60 * s), "mikecostarella.github.io/OhioLearningInstitutions", font=font("Regular", 18 * s), fill=MUTED)

    img = img.resize((W, H), Image.LANCZOS)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, optimize=True)
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
