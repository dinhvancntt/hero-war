"""Build the Google Play feature graphic (1024x500, no transparency).

Left: the horizontal Snack Hero logo on a cream panel. Right: a phone showing real gameplay.
Usage: python feature_graphic.py <gameplay-screenshot.png> [out.png]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1024, 500
TEAL = (0x2B, 0xB3, 0xA3)
TEAL_DARK = (0x1E, 0x8C, 0x80)
INK = (0x3B, 0x1F, 0x0E)
CREAM = (0xFF, 0xF4, 0xDC)
YELLOW = (0xFF, 0xC8, 0x3D)


def background() -> Image.Image:
    """Teal with a soft vertical gradient and faint polka dots."""
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        t = y / (H - 1)
        c = tuple(round(TEAL[i] * (1 - t) + TEAL_DARK[i] * t) for i in range(3))
        for x in range(W):
            px[x, y] = c
    dots = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(dots)
    for row, y in enumerate(range(-20, H + 40, 46)):
        for x in range(-20 + (row % 2) * 23, W + 40, 46):
            d.ellipse((x - 6, y - 6, x + 6, y + 6), fill=(255, 255, 255, 22))
    img.paste(dots, (0, 0), dots)
    return img


def shadow(mask: Image.Image, offset=(0, 10), blur=14, alpha=90) -> Image.Image:
    sh = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    sh.putalpha(mask.point(lambda a: a * alpha // 255))
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    out = Image.new("RGBA", (mask.width + abs(offset[0]), mask.height + abs(offset[1])), (0, 0, 0, 0))
    out.paste(sh, offset, sh)
    return out


def logo_panel(canvas: Image.Image):
    """Cream rounded panel on the left holding the trimmed horizontal logo."""
    logo = Image.open(os.path.join(HERE, "final", "png", "snack-hero-horizontal.png")).convert("RGBA")
    logo = logo.crop(logo.getbbox())
    pw, ph = 560, 300
    px, py = 40, (H - ph) // 2
    panel_mask = Image.new("L", (pw, ph), 0)
    ImageDraw.Draw(panel_mask).rounded_rectangle((0, 0, pw - 1, ph - 1), 36, fill=255)
    sh = shadow(panel_mask)
    canvas.paste(sh, (px, py), sh)
    panel = Image.new("RGBA", (pw, ph), CREAM + (255,))
    canvas.paste(panel, (px, py), panel_mask)
    ImageDraw.Draw(canvas).rounded_rectangle((px, py, px + pw - 1, py + ph - 1), 36, outline=INK, width=5)
    target_w = pw - 70
    lw, lh = target_w, round(logo.height * target_w / logo.width)
    if lh > ph - 60:
        lh = ph - 60
        lw = round(logo.width * lh / logo.height)
    logo = logo.resize((lw, lh), Image.LANCZOS)
    canvas.paste(logo, (px + (pw - lw) // 2, py + (ph - lh) // 2), logo)


def phone(canvas: Image.Image, shot_path: str):
    """Tilted phone on the right showing a gameplay screenshot (banner area cropped off)."""
    shot = Image.open(shot_path).convert("RGB")
    sw, sh_ = shot.size
    # keep the top of the screen (HUD + shop), drop the bottom banner / gap
    shot = shot.crop((0, 0, sw, round(sh_ * 0.86)))
    sx, sy = 236, 0
    sy = round(shot.height * sx / shot.width)
    screen = shot.resize((sx, sy), Image.LANCZOS)
    bezel = 12
    fw, fh = sx + bezel * 2, sy + bezel * 2
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame)
    fd.rounded_rectangle((0, 0, fw - 1, fh - 1), 34, fill=(30, 22, 18, 255))
    scr_mask = Image.new("L", (sx, sy), 0)
    ImageDraw.Draw(scr_mask).rounded_rectangle((0, 0, sx - 1, sy - 1), 24, fill=255)
    frame.paste(screen, (bezel, bezel), scr_mask)
    fd.rounded_rectangle((fw // 2 - 26, bezel + 6, fw // 2 + 26, bezel + 14), 4, fill=(30, 22, 18, 255))
    frame = frame.rotate(-7, resample=Image.BICUBIC, expand=True)
    # phone taller than the banner on purpose: it bleeds off the bottom like it's held up
    x = W - frame.width - 34
    y = 40
    sh = shadow(frame.getchannel("A"), offset=(8, 14), blur=16, alpha=110)
    canvas.paste(sh, (x, y), sh)
    canvas.paste(frame, (x, y), frame)
    return x


def food(canvas: Image.Image, phone_x: int):
    """A few colour-emoji snacks floating around the phone."""
    path = r"C:\Windows\Fonts\seguiemj.ttf"
    if not os.path.exists(path):
        return
    font = ImageFont.truetype(path, 109)  # Segoe UI Emoji bitmaps render at this size
    spots = [("\U0001F363", phone_x - 70, 40, 62, 12), ("\U0001F364", phone_x - 64, 330, 70, -14),
             ("\U0001F366", W - 92, 20, 56, 10), ("\U0001F355", W - 96, 400, 66, -8)]
    for ch, x, y, size, rot in spots:
        tile = Image.new("RGBA", (140, 140), (0, 0, 0, 0))
        ImageDraw.Draw(tile).text((70, 70), ch, font=font, embedded_color=True, anchor="mm")
        tile = tile.crop(tile.getbbox()).resize((size, size), Image.LANCZOS).rotate(rot, resample=Image.BICUBIC, expand=True)
        sh = shadow(tile.getchannel("A"), offset=(3, 5), blur=4, alpha=70)
        canvas.paste(sh, (x, y), sh)
        canvas.paste(tile, (x, y), tile)


def main():
    shot = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "final", "png", "play-feature-graphic-1024x500.png")
    canvas = background().convert("RGBA")
    px = phone(canvas, shot)
    food(canvas, px)
    logo_panel(canvas)
    canvas.convert("RGB").save(out, optimize=True)
    print("wrote", out, canvas.size)


if __name__ == "__main__":
    main()
