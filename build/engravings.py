"""Round token art for Harrowmere's people from public-domain Rijksmuseum prints (CC0 images).

Each entry: actor name -> (print key, centre x, centre y, crop diameter), x/y/diameter as fractions of
the print's width (y as a fraction of height). Prints are fetched from iiif.micr.io by build/engravings.py
into a cache folder; see PRINTS for the Rijksmuseum object numbers.
"""
import json, os, re, sys, urllib.request
from PIL import Image, ImageDraw, ImageOps, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/user/harrowmere-foundry/assets/tokens/engravings'
CACHE = sys.argv[2] if len(sys.argv) > 2 else '/tmp/eng'
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
PRINTS = json.load(open(os.path.join(HERE, 'engravings-prints.json')))  # key -> {num, object, title, maker, date, iiif}

COL = {'pc': '#b8892b', 'town': '#2e5a87', 'cult': '#8a1f6b', 'holy': '#c49a1c', 'army': '#2e4a8a', 'ostrel': '#2f6f6f',
       'league': '#5f6a22', 'brandt': '#8a3a1a', 'dead': '#5a2a6b'}

M = {
 'Brother Anselm Kell': ('b42', .465, .35, .21, 'pc'), 'Greta Hollin': ('a32', .42, .33, .36, 'pc'),
 'Lady Ottilie von Harrow': ('a59', .49, .33, .30, 'pc'), 'Mira Thistle': ('b17', .73, .30, .22, 'pc'),
 'Tam Fennick': ('c16', .44, .21, .50, 'pc'), 'Wendel Marsh': ('a9', .45, .20, .50, 'pc'),
 'Villager': ('c0', .50, .45, .72, 'town'), 'Militia, town watch': ('b21', .47, .30, .45, 'town'),
 'Watch sergeant': ('b18', .50, .19, .50, 'town'), 'Townsfolk band, raw': ('c4', .50, .48, .72, 'town'),
 'Townsfolk band, drilled': ('a11', .47, .19, .55, 'town'), 'Townsfolk band, veteran': ('a0', .52, .17, .50, 'town'),
 'Refugee crowd': ('a20', .52, .17, .50, 'town'),
 'Ninefold cultist': ('c33', .55, .21, .45, 'cult'), 'Cultist': ('c33', .55, .21, .45, 'cult'),
 'Brother Adalbert, Mouth of the Nine': ('b14', .52, .13, .45, 'cult'), 'The Silver Tongue': ('b11', .38, .27, .40, 'cult'),
 'Brotherhood bandits, mob': ('c19', .45, .30, .55, 'cult'),
 'Witch-Captain Sebald Rook': ('b8', .42, .20, .50, 'holy'), 'Inquisitor Hesper Vane': ('b9', .45, .27, .32, 'holy'),
 "Witchfinder's men, four": ('c18', .48, .17, .55, 'holy'), "Witchfinder's men, band of 4": ('c18', .48, .17, .55, 'holy'),
 'Lantern knights, four': ('c24', .50, .55, .75, 'holy'), 'The leashed witch, Greet': ('b17', .33, .28, .20, 'holy'),
 'The Silent Sisters': ('b41', .48, .27, .60, 'holy'),
 'Marshal Edda von Krell': ('c44', .55, .17, .45, 'army'), 'Royal pike and shot, band of 8': ('a8', .58, .17, .50, 'army'),
 'Cuirassiers, troop of 4': ('b33', .52, .30, .35, 'army'), 'Provost Ansgar Mohl': ('c36', .47, .16, .45, 'army'),
 'The Ironsides': ('c42', .46, .17, .48, 'army'),
 'Captain Lothar Brask': ('c35', .45, .16, .50, 'ostrel'), 'Ostrel pike and shot, band': ('a7', .48, .32, .45, 'ostrel'),
 'Ostrel pike and shot, band of 8': ('a7', .48, .32, .45, 'ostrel'), 'Ostrel dragoons, four': ('b31', .48, .16, .42, 'ostrel'),
 'Ostrel bandits, four': ('b28', .48, .19, .45, 'ostrel'), 'Ostrel riders with lever rifles': ('b28', .48, .19, .45, 'ostrel'), 'Ostrel spy': ('b2', .30, .30, .38, 'ostrel'),
 "Sabine Kael, Brask's lieutenant": ('b12', .42, .27, .40, 'ostrel'), "The Margrave's Daughter": ('a54', .29, .17, .42, 'ostrel'),
 'Rebel band': ('c17', .55, .18, .50, 'league'), 'Rebel band of 8': ('c17', .55, .18, .50, 'league'),
 'Mags Thorley, rebel captain': ('b13', .205, .27, .17, 'league'), 'Old Hob the poacher': ('c5', .50, .48, .72, 'league'),
 'The peasant host': ('a24', .52, .17, .50, 'league'),
 'Liesl Brandt, 17': ('b40', .50, .42, .90, 'brandt'), 'Captain Bastian Garrow': ('c37', .50, .16, .55, 'brandt'),
 'Charmed thrall': ('a27', .50, .25, .45, 'dead'),
}
PROF = {'Smith': ('a32', .42, .33, .36), 'Priest or acolyte': ('b42', .465, .35, .21), 'Old soldier': ('a9', .45, .20, .50),
 'Herbwife or barber': ('b16', .35, .25, .18), 'Poacher or hunter': ('c16', .44, .21, .50), "Noble's child": ('b10', .57, .26, .38),
 'Miller or farmer': ('c6', .50, .48, .72), 'Innkeeper or alewife': ('c9', .65, .28, .42), 'Carpenter': ('c28', .52, .20, .55),
 'Pedlar or merchant': ('c12', .60, .31, .35), 'Shepherd or herder': ('a23', .50, .15, .45), 'Gravedigger': ('c31', .55, .18, .50),
 'Sellsword': ('b0', .22, .20, .35), 'Hedge-witch': ('b16', .73, .32, .22), 'Disgraced knight': ('c24', .50, .55, .75),
 'Duellist': ('b12', .42, .27, .40), 'Wandering friar': ('a25', .50, .16, .45), 'Monster hunter': ('c17', .55, .18, .50),
 'Travelling surgeon': ('b13', .69, .22, .20), 'Ostrel rider': ('b28', .48, .19, .45), 'Ostrel deserter': ('b31', .48, .16, .42),
 'Travelling tinker': ('c26', .45, .17, .55), 'A new villager': ('c1', .53, .45, .62)}
for k, v in PROF.items(): M['prof: ' + k] = v + ('pc',)

def slug(name): return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')

def fetch(key):
    p = os.path.join(CACHE, key + '.jpg')
    if not os.path.exists(p):
        u = PRINTS[key]['iiif'].replace('/full/max/', '/full/!1400,1400/')
        open(p, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'HarrowmereTokenBuilder/1.0'}), timeout=60).read())
    return Image.open(p).convert('L')

def token(key, cx, cy, dia, col, out, size=400):
    src = fetch(key)
    w, h = src.size
    d = dia * w; x = cx * w; y = cy * h
    pad = int(d)
    hist = src.histogram(); acc = 0
    for bg, n in enumerate(hist):  # paper tone: the 90th percentile grey
        acc += n
        if acc >= w * h * .9: break
    big = Image.new('L', (w + 2 * pad, h + 2 * pad), bg); big.paste(src, (pad, pad))
    crop = big.crop((int(x - d / 2) + pad, int(y - d / 2) + pad, int(x + d / 2) + pad, int(y + d / 2) + pad))
    inner = size - 64
    crop = crop.resize((inner, inner), Image.LANCZOS)
    crop = ImageOps.autocontrast(crop, cutoff=1)
    crop = ImageOps.colorize(crop, black='#1b1410', white='#f3ecdc', mid='#8a7458')
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    dr = ImageDraw.Draw(img)
    dr.ellipse([4, 4, size - 4, size - 4], fill=COL[col])
    dr.ellipse([26, 26, size - 26, size - 26], fill='#1b1714')
    mask = Image.new('L', (inner, inner), 0); ImageDraw.Draw(mask).ellipse([0, 0, inner - 1, inner - 1], fill=255)
    img.paste(crop, (32, 32), mask)
    img.save(out, 'WEBP', quality=88)

used = {}
for name, (key, cx, cy, dia, col) in M.items():
    fn = slug(name) + '.webp'
    token(key, cx, cy, dia, col, os.path.join(OUT, fn))
    used.setdefault(key, []).append(name)
json.dump({n: 'engravings/' + slug(n) + '.webp' for n in M}, open(os.path.join(OUT, 'map.json'), 'w'), indent=1)
json.dump([dict(PRINTS[k], key=k, used_for=v) for k, v in sorted(used.items())], open(os.path.join(OUT, 'credits.json'), 'w'), indent=1)
print(len(M), 'tokens from', len(used), 'prints')
