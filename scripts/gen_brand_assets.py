"""Generates EDURA launcher icons, splash screens and Google Play graphics (navy #0B1B3A, blue #2563EB).
Usage: python3 scripts/gen_brand_assets.py   (needs Pillow). Replace the output with your final artwork whenever you have it."""
import glob, os
from PIL import Image, ImageDraw, ImageFont

NAVY, BLUE, WHITE = (0, 0, 0), (37, 99, 235), (255, 255, 255)
FONTS = ['/usr/share/fonts/truetype/google-fonts/Inter[opsz,wght].ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']
def font(px):
    for f in FONTS:
        if os.path.exists(f):
            try:
                ft = ImageFont.truetype(f, px)
                try: ft.set_variation_by_name('Bold')
                except Exception: pass
                return ft
            except Exception: continue
    return ImageFont.load_default()
def centered(d, text, cx, cy, ft, fill, spacing=0):
    widths = [d.textlength(c, font=ft) for c in text]; total = sum(widths) + spacing * (len(text) - 1); x = cx - total / 2
    asc, desc = ft.getmetrics(); y = cy - (asc + desc) / 2
    for c, w in zip(text, widths): d.text((x, y), c, font=ft, fill=fill); x += w + spacing
    return total
def mark(size, bg=None, shape='square'):
    """The 'E' mark: white letter with a blue underline bar."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if bg:
        if shape == 'round': d.ellipse((0, 0, size - 1, size - 1), fill=bg)
        else: d.rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * .22), fill=bg)
    art = Image.open('scripts/logo-mark.png'); s = int(size * (.78 if bg else 1)); art = art.resize((s, round(s * art.height / art.width)), Image.LANCZOS)
    im.alpha_composite(art, ((size - art.width) // 2, (size - art.height) // 2))
    return im
res = 'android/app/src/main/res'
dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for name, k in dens.items():
    legacy, adaptive = int(48 * k), int(108 * k)
    mark(legacy * 4, NAVY, 'square').resize((legacy, legacy), Image.LANCZOS).save(f'{res}/mipmap-{name}/ic_launcher.png')
    mark(legacy * 4, NAVY, 'round').resize((legacy, legacy), Image.LANCZOS).save(f'{res}/mipmap-{name}/ic_launcher_round.png')
    fg = Image.new('RGBA', (adaptive * 2, adaptive * 2), (0, 0, 0, 0)); inner = mark(int(adaptive * 2 * .62)); fg.paste(inner, ((adaptive * 2 - inner.width) // 2,) * 2, inner)  # keep inside the 66% safe zone
    fg.resize((adaptive, adaptive), Image.LANCZOS).save(f'{res}/mipmap-{name}/ic_launcher_foreground.png')
open(f'{res}/values/ic_launcher_background.xml', 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#000000</color>\n</resources>\n')
for p in glob.glob(f'{res}/drawable*/splash.png'):
    w, h = Image.open(p).size; im = Image.new('RGB', (w, h), NAVY); art = Image.open('scripts/logo-full.png')
    art.thumbnail((int(min(w, h) * .6),) * 2, Image.LANCZOS); im.paste(art, ((w - art.width) // 2, (h - art.height) // 2), art); im.save(p)
os.makedirs('store/assets', exist_ok=True)
big = mark(2048, NAVY, 'square'); full = Image.new('RGB', (512, 512), NAVY); inner = big.resize((512, 512), Image.LANCZOS); full.paste(inner, (0, 0), inner); full.save('store/assets/play-icon-512.png')
g = Image.new('RGB', (1024, 500), NAVY); art = Image.open('scripts/logo-full.png'); art.thumbnail((600, 380), Image.LANCZOS)
g.paste(art, ((1024 - art.width) // 2, (500 - art.height) // 2), art); g.save('store/assets/play-feature-graphic-1024x500.png')
print('assets written')
