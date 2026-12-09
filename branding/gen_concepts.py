"""Generates the round-1 logo concepts (symbol + horizontal lockup) as SVG into branding/concepts/."""
import os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "concepts")
os.makedirs(OUT, exist_ok=True)

INK = "#3B1F0E"      # outline brown
CREAM = "#FFF4DC"
YELLOW = "#FFC83D"
ORANGE = "#FFB327"
RED = "#E8452C"
TEAL = "#2BB3A3"
NAME = ("SNACK", "HERO")
TAGLINE = "IDLE FOOD TYCOON"


def svg(w, h, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n'
            f"{body}\n</svg>\n")


def tile(color):
    return f'<rect x="8" y="8" width="240" height="240" rx="56" fill="{color}"/>'


def outlined(shapes, fill, w=8):
    """Draw shapes with a thick ink underlay, then the fill on top: one clean outer outline even where shapes overlap."""
    under = "".join(s.replace("/>", f' fill="{INK}" stroke="{INK}" stroke-width="{w * 2}" stroke-linejoin="round"/>') for s in shapes)
    top = "".join(s.replace("/>", f' fill="{fill}"/>') for s in shapes)
    return under + top


def sparkle(cx, cy, r, color=YELLOW):
    k = r * 0.28
    return (f'<path d="M{cx} {cy - r} Q{cx + k} {cy - k} {cx + r} {cy} Q{cx + k} {cy + k} {cx} {cy + r} '
            f'Q{cx - k} {cy + k} {cx - r} {cy} Q{cx - k} {cy - k} {cx} {cy - r} Z" fill="{color}"/>')


def star(cx, cy, r, color=YELLOW):
    import math
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.45
        pts.append(f"{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{color}" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/>'


# --- A. Cloche Hero: the silver serving dome wears a hero's mask and cape.
dome_clip = '<clipPath id="dome"><path d="M52 176 A76 76 0 0 1 204 176 Z"/></clipPath>'
A = svg(256, 256, f"""<defs>{dome_clip}</defs>
{tile(ORANGE)}
<path d="M150 104 C196 104 226 140 230 212 C214 196 200 198 186 210 C178 192 166 186 150 190 Z" fill="{RED}" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>
<path d="M58 140 L30 124 L36 146 L26 162 L60 154 Z" fill="{RED}" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>
<circle cx="128" cy="92" r="13" fill="#DDE3EA" stroke="{INK}" stroke-width="8"/>
<path d="M52 176 A76 76 0 0 1 204 176 Z" fill="#F4F6F8"/>
<g clip-path="url(#dome)">
  <path d="M40 124 Q128 108 216 124 L216 156 Q128 140 40 156 Z" fill="{RED}"/>
  <path d="M40 176 L216 176 L216 166 Q150 172 40 160 Z" fill="#DDE3EA"/>
</g>
<path d="M52 176 A76 76 0 0 1 204 176 Z" fill="none" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>
<path d="M76 118 A60 60 0 0 1 104 106" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
<ellipse cx="104" cy="138" rx="14" ry="10" fill="#fff" stroke="{INK}" stroke-width="5"/>
<ellipse cx="152" cy="138" rx="14" ry="10" fill="#fff" stroke="{INK}" stroke-width="5"/>
<circle cx="107" cy="139" r="5" fill="{INK}"/><circle cx="149" cy="139" r="5" fill="{INK}"/>
<rect x="34" y="172" width="188" height="22" rx="11" fill="#fff" stroke="{INK}" stroke-width="8"/>
{sparkle(206, 62, 16)}""")

# --- B. Chef Shield: a hero's crest carrying a chef's hat, with fork and knife crossed behind like swords.
fork = [
    '<rect x="106" y="22" width="8" height="46" rx="4"/>', '<rect x="118" y="22" width="8" height="46" rx="4"/>',
    '<rect x="130" y="22" width="8" height="46" rx="4"/>', '<rect x="142" y="22" width="8" height="46" rx="4"/>',
    '<rect x="104" y="58" width="48" height="30" rx="12"/>', '<rect x="120" y="80" width="16" height="152" rx="8"/>',
]
knife = ['<path d="M120 22 Q152 40 142 132 L120 132 Z"/>', '<rect x="117" y="128" width="24" height="104" rx="10"/>']
shield = ['<path d="M128 50 L198 76 L192 150 Q182 198 128 224 Q74 198 64 150 L58 76 Z"/>']
hat = ['<circle cx="104" cy="120" r="22"/>', '<circle cx="128" cy="106" r="27"/>', '<circle cx="152" cy="120" r="22"/>',
       '<rect x="100" y="120" width="56" height="40" rx="6"/>']
B = svg(256, 256, f"""{tile(TEAL)}
<g transform="rotate(-38 128 128)">{outlined(fork, "#E6EBF0")}</g>
<g transform="rotate(38 128 128)">{outlined(knife, "#E6EBF0")}</g>
{outlined(shield, RED)}
<path d="M128 66 L184 86 L179 148 Q171 186 128 208" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="6" stroke-linecap="round"/>
{outlined(hat, "#fff", 6)}
<line x1="104" y1="146" x2="152" y2="146" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>
{star(128, 184, 15)}""")

# --- C. Bolt Fork: a fork whose handle is a lightning bolt, for the hero who serves at full speed.
fork_c = [
    '<rect x="92" y="26" width="18" height="56" rx="9"/>', '<rect x="119" y="26" width="18" height="56" rx="9"/>',
    '<rect x="146" y="26" width="18" height="56" rx="9"/>',
    '<path d="M92 66 H164 V86 C164 106 156 118 144 118 L130 160 L158 160 L108 238 L122 180 L94 180 L112 118 C100 118 92 106 92 86 Z"/>',
]
C = svg(256, 256, f"""{tile(RED)}
{outlined(fork_c, CREAM)}
<path d="M130 160 L158 160 L108 238 L122 180 L94 180 L112 118 L144 118 Z" fill="{YELLOW}"/>
<path d="M144 118 L130 160 L158 160 L108 238 L122 180 L94 180 L112 118" fill="none" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>
<line x1="98" y1="96" x2="98" y2="80" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
{sparkle(196, 74, 18)}{sparkle(62, 196, 12)}""")


def lockup(symbol_svg, key):
    """Symbol on the left, two-line game title + tagline on the right. Uses <text> for exploration only."""
    inner = symbol_svg.split(">", 1)[1].rsplit("</svg>", 1)[0].replace('id="dome"', f'id="{key}-dome"').replace("url(#dome)", f"url(#{key}-dome)")
    font = "'Arial Black','Segoe UI Black',Impact,sans-serif"
    t = f'font-family="{font}" font-weight="900" stroke="{INK}" stroke-linejoin="round" paint-order="stroke"'
    return svg(800, 256, f"""<g>{inner}</g>
<text x="280" y="118" font-size="98" fill="{YELLOW}" stroke-width="16" {t}>{NAME[0]}</text>
<text x="280" y="212" font-size="98" fill="{RED if key != 'c' else ORANGE}" stroke-width="16" {t}>{NAME[1]}</text>
<text x="284" y="248" font-size="24" fill="{INK}" letter-spacing="5" font-family="{font}" font-weight="900">{TAGLINE}</text>""")


for key, s in (("a", A), ("b", B), ("c", C)):
    with open(os.path.join(OUT, f"{key}-symbol.svg"), "w", encoding="utf-8") as f:
        f.write(s)
    with open(os.path.join(OUT, f"{key}-lockup.svg"), "w", encoding="utf-8") as f:
        f.write(lockup(s, key))
print("written to", OUT)
