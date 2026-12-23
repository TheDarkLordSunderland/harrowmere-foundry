"""Top-down textures for the wooden defences players can place (100 px per 5 ft square)."""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/user/harrowmere-foundry/assets/defences'
os.makedirs(OUT, exist_ok=True)
S = 100
rnd = random.Random(5)
WOODS = [(150, 104, 62), (138, 96, 58), (164, 118, 72), (126, 88, 52)]

def grain(w, h, base, vertical=False, knots=True):
    img = Image.new('RGBA', (w, h), base + (255,))
    d = ImageDraw.Draw(img)
    n = (w if vertical else h)
    for i in range(0, n, 3):
        c = tuple(max(0, min(255, v + rnd.randint(-14, 10))) for v in base) + (255,)
        if vertical: d.line([(i, 0), (i + rnd.randint(-2, 2), h)], fill=c, width=2)
        else: d.line([(0, i), (w, i + rnd.randint(-2, 2))], fill=c, width=2)
    if knots:
        for _ in range(max(1, w * h // 9000)):
            x, y = rnd.randint(5, w - 6), rnd.randint(5, h - 6)
            d.ellipse([x - 4, y - 2, x + 4, y + 2], outline=(80, 52, 30, 255), width=2)
    return img

def planks(w, h, n, vertical=False, gap=3):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    size = (w if vertical else h) / n
    for i in range(n):
        a, b = int(i * size), int((i + 1) * size) - gap
        pw, ph = (b - a, h) if vertical else (w, b - a)
        p = grain(pw, ph, rnd.choice(WOODS), vertical=vertical)
        ImageDraw.Draw(p).rectangle([0, 0, pw - 1, ph - 1], outline=(58, 38, 22, 255), width=3)
        img.alpha_composite(p, (a, 0) if vertical else (0, a))
    return img

def shadowed(img, pad=10):
    W, H = img.size
    out = Image.new('RGBA', (W + pad * 2, H + pad * 2), (0, 0, 0, 0))
    sh = Image.new('RGBA', out.size, (0, 0, 0, 0))
    sh.paste((0, 0, 0, 110), (pad + 5, pad + 7), img.split()[3])
    out.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5)))
    out.alpha_composite(img, (pad, pad))
    return out

def nails(img, pts):
    d = ImageDraw.Draw(img)
    for x, y in pts: d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(60, 60, 62, 255))
    return img

def save(name, img, cells):
    w, h = cells
    canvas = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
    img = shadowed(img)
    img.thumbnail((w * S, h * S))
    canvas.alpha_composite(img, ((w * S - img.width) // 2, (h * S - img.height) // 2))
    canvas.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=90)

# a plain wooden block, beams of 2 and 3
save('block', nails(planks(80, 80, 3), [(12, 12), (68, 12), (12, 68), (68, 68)]), (1, 1))
save('beam-2', planks(190, 70, 2), (2, 1))
save('beam-3', planks(290, 70, 2), (3, 1))
# a crate with cross braces
c = planks(80, 80, 4)
d = ImageDraw.Draw(c); d.rectangle([0, 0, 79, 79], outline=(58, 38, 22, 255), width=7)
d.line([(6, 6), (73, 73)], fill=(110, 74, 42, 255), width=9); d.line([(6, 6), (73, 73)], fill=(58, 38, 22, 255), width=2)
save('crate', c, (1, 1))
# a barrel from above
b = Image.new('RGBA', (80, 80), (0, 0, 0, 0)); d = ImageDraw.Draw(b)
d.ellipse([2, 2, 77, 77], fill=(132, 92, 54, 255), outline=(50, 50, 52, 255), width=6)
for r in (24, 14): d.ellipse([40 - r, 40 - r, 40 + r, 40 + r], outline=(96, 64, 36, 255), width=2)
for x in range(12, 70, 9): d.line([(x, 12), (x, 68)], fill=(110, 76, 44, 255), width=1)
d.ellipse([2, 2, 77, 77], outline=(50, 50, 52, 255), width=6)
save('barrel', b, (1, 1))
# a plank wall: upright planks on a rail
save('plank-wall', nails(planks(290, 46, 9, vertical=True, gap=2), [(x, 23) for x in range(16, 290, 32)]), (3, 1))
# a row of sharpened stakes on a log
st = Image.new('RGBA', (290, 90), (0, 0, 0, 0)); d = ImageDraw.Draw(st)
d.rounded_rectangle([0, 34, 289, 56], 10, fill=(112, 80, 48, 255), outline=(58, 38, 22, 255), width=3)
for x in range(10, 285, 24):
    d.polygon([(x - 6, 50), (x + 6, 50), (x + 14, 4)], fill=(150, 112, 70, 255), outline=(58, 38, 22, 255))
    d.polygon([(x - 6, 40), (x + 6, 40), (x + 14, 86)], fill=(150, 112, 70, 255), outline=(58, 38, 22, 255))
save('stakes', st, (3, 1))
# an overturned cart: bed of planks, two wheels on edge
ct = Image.new('RGBA', (200, 100), (0, 0, 0, 0))
ct.alpha_composite(planks(180, 76, 4), (10, 12))
d = ImageDraw.Draw(ct)
for x in (40, 150):
    d.rounded_rectangle([x - 22, 0, x + 22, 12], 4, fill=(84, 58, 34, 255), outline=(40, 28, 16, 255), width=2)
    d.rounded_rectangle([x - 22, 88, x + 22, 99], 4, fill=(84, 58, 34, 255), outline=(40, 28, 16, 255), width=2)
d.rectangle([0, 44, 12, 54], fill=(84, 58, 34, 255))
save('cart', ct, (2, 1))
# a table tipped on its side
tb = planks(190, 40, 1)
ImageDraw.Draw(tb).rectangle([0, 0, 189, 39], outline=(58, 38, 22, 255), width=4)
t2 = Image.new('RGBA', (190, 80), (0, 0, 0, 0)); t2.alpha_composite(tb, (0, 0))
d = ImageDraw.Draw(t2)
for x in (14, 168): d.rectangle([x, 40, x + 10, 76], fill=(110, 76, 44, 255), outline=(58, 38, 22, 255), width=2)
save('table', t2, (2, 1))
print('ok', sorted(os.listdir(OUT)))
