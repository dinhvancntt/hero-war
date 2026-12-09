"""Renders a one-page preview board of the final logo set to final-preview.png."""
import os, subprocess, sys, tempfile
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
R = os.path.join(os.environ["TEMP"], "logo-design-skill", "skills", "logo-design", "scripts", "render_png.py")
tmp = tempfile.mkdtemp()
f = lambda n: f"final/snack-hero-{n}.svg"
subprocess.run([sys.executable, R, *map(f, ["symbol", "symbol-small", "app-icon", "app-icon-round", "adaptive-foreground"]), "--out-dir", tmp, "--size", "256"], check=True, stdout=subprocess.DEVNULL)
subprocess.run([sys.executable, R, f("horizontal"), f("stacked-on-teal"), "--out-dir", tmp, "--size", "900"], check=True, stdout=subprocess.DEVNULL)
P = lambda n: Image.open(os.path.join(tmp, f"snack-hero-{n}.png")).convert("RGBA")
c = Image.new("RGB", (1400, 1060), (246, 244, 239))
x = 30
for n in ["symbol", "symbol-small", "app-icon", "app-icon-round"]:
    im = P(n); c.paste(im, (x, 30), im); x += 280
bg = Image.new("RGBA", (256, 256), (0x2B, 0xB3, 0xA3, 255)); bg.alpha_composite(P("adaptive-foreground"))
m = Image.new("L", (256, 256), 0); ImageDraw.Draw(m).ellipse((0, 0, 255, 255), fill=255)
c.paste(bg, (x, 30), m)
x = 30
for s in [48, 32, 16]:
    for n in ["app-icon", "symbol-small"]:
        im = P(n).resize((s, s), Image.LANCZOS); c.paste(im, (x, 320), im); x += s + 20
h = P("horizontal"); h = h.resize((700, int(h.height * 700 / h.width)), Image.LANCZOS); c.paste(h, (30, 420), h)
t = P("stacked-on-teal"); t = t.resize((560, int(t.height * 560 / t.width)), Image.LANCZOS)
box = Image.new("RGBA", (620, t.height + 60), (0x2B, 0xB3, 0xA3, 255)); box.alpha_composite(t, (30, 30)); c.paste(box, (760, 400))
c.save("final-preview.png"); print("final-preview.png")
