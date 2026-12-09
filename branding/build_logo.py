"""Builds the final Chef Shield logo set (concept B) as SVG into branding/final/.

Text is converted to outlines from Lilita One (SIL OFL, fonts/LilitaOne-OFL.txt), so the SVGs need no font.
Usage: python build_logo.py [--name "SNACK HERO"] [--tagline "IDLE FOOD TYCOON"]
"""
import argparse
import os

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "final")
FONT = TTFont(os.path.join(HERE, "fonts", "LilitaOne-Regular.ttf"))

INK = "#3B1F0E"
YELLOW = "#FFC83D"
RED = "#E8452C"
TEAL = "#2BB3A3"
STEEL = "#E6EBF0"


# ---------- text -> outlines ----------
def text_path(text, size, x, baseline, tracking=0.0):
    """Return (svg path d, advance width) for `text` set at `size` px with its baseline at `baseline`."""
    glyph_set = FONT.getGlyphSet()
    cmap = FONT.getBestCmap()
    scale = size / FONT["head"].unitsPerEm
    pen = SVGPathPen(glyph_set)
    cursor = 0.0
    for ch in text:
        name = cmap.get(ord(ch))
        if name is None:
            continue
        # font units are y-up; flip into SVG's y-down space
        glyph_set[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x + cursor, baseline)))
        cursor += glyph_set[name].width * scale + tracking * size
    return pen.getCommands(), cursor - tracking * size


def title_text(text, size, x, baseline, fill, stroke_w, tracking=0.02):
    d, w = text_path(text, size, x, baseline, tracking)
    # ink stroke under the fill (two passes = clean outline, no paint-order dependency)
    return (f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="{stroke_w}" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="{fill}"/>'), w


# ---------- symbol ----------
def outlined(shapes, fill, w=8):
    under = "".join(s.replace("/>", f' fill="{INK}" stroke="{INK}" stroke-width="{w * 2}" stroke-linejoin="round"/>') for s in shapes)
    top = "".join(s.replace("/>", f' fill="{fill}"/>') for s in shapes)
    return under + top


def star(cx, cy, r, color=YELLOW, sw=6):
    import math
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append(f"{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{color}" stroke="{INK}" stroke-width="{sw}" stroke-linejoin="round"/>'


# Utensils are drawn upright around x=128 (y 36..222), then rotated ±40° about the shield centre.
FORK = [
    '<rect x="107" y="14" width="8" height="42" rx="4"/>', '<rect x="119" y="14" width="8" height="42" rx="4"/>',
    '<rect x="131" y="14" width="8" height="42" rx="4"/>', '<rect x="143" y="14" width="8" height="42" rx="4"/>',
    '<rect x="105" y="46" width="48" height="28" rx="12"/>', '<rect x="121" y="68" width="16" height="174" rx="8"/>',
]
KNIFE = ['<path d="M120 14 Q154 34 143 120 L120 120 Z"/>', '<rect x="117" y="116" width="24" height="126" rx="10"/>']
SHIELD = ['<path d="M128 52 L196 77 L190 148 Q181 194 128 220 Q75 194 66 148 L60 77 Z"/>']
HAT = ['<circle cx="105" cy="121" r="21"/>', '<circle cx="128" cy="107" r="26"/>', '<circle cx="151" cy="121" r="21"/>',
       '<rect x="101" y="121" width="54" height="38" rx="6"/>']


def symbol_body(simple=False):
    """The mark on a transparent 256×256 canvas. simple=True drops the utensils and star for ≤48px use."""
    parts = []
    if not simple:
        parts.append(f'<g transform="rotate(-42 128 134)">{outlined(FORK, STEEL)}</g>')
        parts.append(f'<g transform="rotate(42 128 134)">{outlined(KNIFE, STEEL)}</g>')
    w = 8 if not simple else 11
    parts.append(outlined(SHIELD, RED, w))
    if not simple:
        parts.append(f'<path d="M168 82 L183 88 L178 146 Q172 176 150 196" fill="none" stroke="#fff" '
                     f'stroke-opacity=".35" stroke-width="6" stroke-linecap="round"/>')
    parts.append(outlined(HAT, "#fff", 6 if not simple else 8))
    parts.append(f'<line x1="104" y1="146" x2="152" y2="146" stroke="{INK}" stroke-width="{5 if not simple else 7}" stroke-linecap="round"/>')
    if not simple:
        parts.append(star(128, 182, 15))
    # Centre the bbox (measured with svg_audit), nudged slightly above geometric centre for optical balance.
    if simple:
        return f'<g transform="translate(128 126) scale(1.18) translate(-128 -136)">{"".join(parts)}</g>'
    return f'<g transform="translate(9.1 0.5)">{"".join(parts)}</g>'


def svg(w, h, body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'
            f"<title>{title}</title>\n{body}\n</svg>\n")


def tile(body, shape="rounded", scale=0.80):
    """Mark on a teal tile (app-store / launcher icon)."""
    bg = ('<rect width="256" height="256" rx="56" fill="%s"/>' if shape == "rounded" else
          '<circle cx="128" cy="128" r="128" fill="%s"/>') % TEAL
    off = 128 * (1 - scale)
    return f'{bg}<g transform="translate({off:.2f} {off - 4:.2f}) scale({scale})">{body}</g>'


def adaptive_foreground(body):
    """Android adaptive-icon foreground: 108dp canvas, keep the mark inside the 66dp safe circle."""
    scale = 0.64  # utensil tips land on the 66dp safe circle; shield fills most of it
    off = 128 * (1 - scale)
    return f'<g transform="translate({off:.2f} {off - 3:.2f}) scale({scale})">{body}</g>'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="SNACK HERO")
    ap.add_argument("--tagline", default="IDLE FOOD TYCOON")
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    words = a.name.split()
    line1, line2 = (words[0], " ".join(words[1:])) if len(words) > 1 else (a.name, "")
    title = f"{a.name.title()} logo"

    files = {
        "symbol": svg(256, 256, symbol_body(), title),
        "symbol-small": svg(256, 256, symbol_body(simple=True), title),
        "app-icon": svg(256, 256, tile(symbol_body()), title),
        "app-icon-round": svg(256, 256, tile(symbol_body(), "round", 0.74), title),
        "adaptive-foreground": svg(256, 256, adaptive_foreground(symbol_body()), title),
    }

    # Horizontal lockup: symbol left, two-line name right.
    t1, w1 = title_text(line1, 108, 270, 120, YELLOW, 16)
    t2, w2 = title_text(line2, 108, 270, 218, RED, 16)
    tag_d, tag_w = text_path(a.tagline, 26, 274, 252, tracking=0.18)
    width = int(270 + max(w1, w2, tag_w) + 24)
    files["horizontal"] = svg(width, 264, f'<g transform="translate(0 4)">{symbol_body()}</g>{t1}{t2}'
                                          f'<path d="{tag_d}" fill="{INK}"/>', title)

    # Stacked lockup: symbol on top, name centred below (splash / store banner).
    # one line: first word yellow, rest red (same colour split as the horizontal lockup)
    _, wa = text_path(line1 + " ", 104, 0, 0, 0.02)
    _, wb = text_path(line2, 104, 0, 0, 0.02)
    sw1 = wa + wb
    tag2_d, tag2_w = text_path(a.tagline, 28, 0, 0, tracking=0.18)
    W = int(max(sw1, tag2_w) + 48)
    name_x, tag_x = (W - sw1) / 2, (W - tag2_w) / 2
    s1a, _ = title_text(line1, 104, name_x, 354, YELLOW, 16)
    s1b, _ = title_text(line2, 104, name_x + wa, 354, RED, 16) if line2 else ("", 0)
    s1 = s1a + s1b
    tag2_d, _ = text_path(a.tagline, 28, tag_x, 398, tracking=0.18)
    files["stacked"] = svg(W, 416, f'<g transform="translate({(W - 256) / 2:.1f} 0)">{symbol_body()}</g>{s1}'
                                   f'<path d="{tag2_d}" fill="{INK}"/>', title)
    # Same, reversed for dark / teal backgrounds: tagline in white.
    files["stacked-on-teal"] = files["stacked"].replace(f'<path d="{tag2_d}" fill="{INK}"/>',
                                                         f'<path d="{tag2_d}" fill="#fff"/>')

    for k, v in files.items():
        with open(os.path.join(OUT, f"snack-hero-{k}.svg"), "w", encoding="utf-8") as f:
            f.write(v)
    print("wrote", len(files), "SVGs to", OUT)


if __name__ == "__main__":
    main()
