"""
生成个人主页用到的位图资源：favicon、Apple 触控图标、社交分享大图、favicon.svg。

用法（需要 Pillow）：
    python tools/make-assets.py

改名字/副标题 → 改下面 NAME / NAME_CN / INITIAL / LINES 几处，再跑一次即可。
"""

import os
from PIL import Image, ImageDraw, ImageFont

NAME = "Ma Ao"
NAME_CN = "马 敖"
INITIAL = "M"          # 图标里的字母，一般取英文名首字母
SITE = "ma3501134992.github.io"
LINES = [
    ("本科生 · 智能科学与技术 · 2024 级", 30, "#b7b3aa"),
    ("湖南工商大学 · 前沿交叉与未来技术学院", 26, "#706d67"),
]

BG = "#0a0a0b"
INK = "#f4f1ea"
MUTED = "#706d67"
LINE = "#26262a"
ACCENT = "#d6553a"
PAPER = "#0a0a0b"

FONTS = r"C:\Windows\Fonts"
SERIF_BOLD = os.path.join(FONTS, "georgiab.ttf")
SANS = os.path.join(FONTS, "msyh.ttc")
MONO = os.path.join(FONTS, "consola.ttf")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "img")


def font(path, size):
    return ImageFont.truetype(path, size)


def draw_mark(draw, x, y, size, accent=ACCENT, ink=PAPER):
    """画那个图标：圆角方块 + 居中一个衬线字母。"""
    draw.rounded_rectangle(
        [x, y, x + size - 1, y + size - 1], radius=round(size * 0.235), fill=accent
    )
    f = font(SERIF_BOLD, max(8, round(size * 0.62)))
    draw.text((x + size / 2, y + size * 0.545), INITIAL, font=f, fill=ink, anchor="mm")


def make_svg(path):
    """矢量版 favicon，和位图同一套配色与字母。"""
    label = NAME.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" '
        f'role="img" aria-label="{label}">\n'
        f'  <rect width="64" height="64" rx="15" fill="{ACCENT}"/>\n'
        '  <text x="32" y="45" text-anchor="middle" '
        "font-family=\"Georgia, 'Times New Roman', serif\" font-size=\"39\" "
        f'font-weight="700" fill="{PAPER}">{INITIAL}</text>\n'
        "</svg>\n"
    )
    with open(path, "w", encoding="utf-8") as f:
        f.write(svg)


def spaced_text(draw, xy, text, f, fill, spacing=0.0):
    """逐字绘制，模拟字间距。"""
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=f, fill=fill)
        x += draw.textlength(ch, font=f) + spacing
    return x


def make_favicon(size, path):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw_mark(ImageDraw.Draw(img), 0, 0, size)
    img.save(path, "PNG", optimize=True)


def make_og(path, w=1200, h=630):
    img = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(img)
    pad = 88

    draw_mark(d, pad, pad, 60)

    d.text((pad, 196), NAME, font=font(SERIF_BOLD, 84), fill=INK)
    spaced_text(d, (pad + 2, 312), NAME_CN, font(SANS, 34), MUTED, spacing=9)

    # 分隔线 + 强调色短段
    d.line([(pad, 406), (w - pad, 406)], fill=LINE, width=2)
    d.line([(pad, 406), (pad + 116, 406)], fill=ACCENT, width=3)

    y = 446
    for text, size, color in LINES:
        d.text((pad, y), text, font=font(SANS, size), fill=color)
        y += size + 26

    f = font(MONO, 21)
    tw = d.textlength(SITE, font=f)
    d.text((w - pad - tw, h - 74), SITE, font=f, fill=MUTED)

    img.save(path, "PNG", optimize=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    make_favicon(32, os.path.join(OUT, "favicon-32.png"))
    make_favicon(180, os.path.join(OUT, "apple-touch-icon.png"))
    make_og(os.path.join(OUT, "og-image.png"))
    make_svg(os.path.join(OUT, "favicon.svg"))
    for name in ("favicon.svg", "favicon-32.png", "apple-touch-icon.png", "og-image.png"):
        p = os.path.join(OUT, name)
        print(f"{name:22} {os.path.getsize(p) / 1024:6.1f} KB")
