"""Renders branding/final/*.svg into PNGs and installs the Android launcher icons + splash screens.

Run after build_logo.py:  python export_android.py
"""
import glob
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
FINAL = os.path.join(HERE, "final")
RES = os.path.join(HERE, "..", "android", "app", "src", "main", "res")
RENDER = os.path.join(os.environ.get("TEMP", tempfile.gettempdir()), "logo-design-skill", "skills", "logo-design",
                      "scripts", "render_png.py")
TEAL = (0x2B, 0xB3, 0xA3)
SPLASH_SOURCE = "symbol"   # or "stacked-on-teal" (includes the game name)
SPLASH_SCALE = 0.42        # logo width as a fraction of the short side (portrait); landscape uses 80% of it

LEGACY = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
FOREGROUND = {k: round(v * 108 / 48) for k, v in LEGACY.items()}  # 108dp adaptive canvas


def render(svg, size, out_png):
    """Render one SVG to a square/width-`size` PNG at out_png."""
    tmp = tempfile.mkdtemp()
    subprocess.run([sys.executable, RENDER, svg, "--out-dir", tmp, "--size", str(size)], check=True,
                   stdout=subprocess.DEVNULL)
    produced = glob.glob(os.path.join(tmp, "*.png"))[0]
    os.makedirs(os.path.dirname(out_png), exist_ok=True)
    shutil.move(produced, out_png)
    shutil.rmtree(tmp, ignore_errors=True)


def svg_path(name):
    return os.path.join(FINAL, f"snack-hero-{name}.svg")


def main():
    png_dir = os.path.join(FINAL, "png")
    # Reference PNGs for the kit.
    for name, size in [("symbol", 1024), ("symbol-small", 256), ("app-icon", 512), ("horizontal", 1600),
                       ("stacked", 1200), ("stacked-on-teal", 1200)]:
        render(svg_path(name), size, os.path.join(png_dir, f"snack-hero-{name}.png"))
    # Play Store hi-res icon (512×512, no transparency allowed → the tile version on its own teal fills it).
    render(svg_path("app-icon"), 512, os.path.join(png_dir, "play-store-icon-512.png"))

    for dpi, px in LEGACY.items():
        d = os.path.join(RES, f"mipmap-{dpi}")
        render(svg_path("app-icon"), px, os.path.join(d, "ic_launcher.png"))
        render(svg_path("app-icon-round"), px, os.path.join(d, "ic_launcher_round.png"))
        render(svg_path("adaptive-foreground"), FOREGROUND[dpi], os.path.join(d, "ic_launcher_foreground.png"))

    with open(os.path.join(RES, "values", "ic_launcher_background.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
                '    <color name="ic_launcher_background">#2BB3A3</color>\n</resources>\n')

    # Splash screens: teal background with the logo centred. SPLASH_SOURCE "symbol" carries no game name;
    # switch to "stacked-on-teal" (symbol + name) once the name is final.
    logo = Image.open(os.path.join(png_dir, f"snack-hero-{SPLASH_SOURCE}.png")).convert("RGBA")
    for splash in glob.glob(os.path.join(RES, "drawable*", "splash.png")):
        w, h = Image.open(splash).size
        target_w = int(min(w, h) * (SPLASH_SCALE if h >= w else SPLASH_SCALE * 0.8))
        lg = logo.resize((target_w, int(logo.height * target_w / logo.width)), Image.LANCZOS)
        canvas = Image.new("RGB", (w, h), TEAL)
        canvas.paste(lg, ((w - lg.width) // 2, (h - lg.height) // 2), lg)
        canvas.save(splash)
    print("android icons + splash written under", os.path.normpath(RES))


if __name__ == "__main__":
    main()
