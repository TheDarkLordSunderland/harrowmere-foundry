"""Harrowmere battle map: the town plan of map.html redrawn at street level for tokens.

Same layout and coordinates as the overview map (SVG units of its 1000x760 frame), cropped to the town,
the fields round it, the mill and the bridge. One grid square (5 ft) = VIEW_W / COLS units.
Writes an SVG; build/render_battlemap.mjs turns it into assets/harrowmere-battle.webp.
"""
import math, random, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/battle.svg'
X0, Y0, VW, VH = 170, 110, 600, 570        # the crop, in overview-map units
PX_W, PX_H = 6400, 6080                    # rendered size
rnd = random.Random(11)
U = PX_W / VW                              # px per unit (10.67); grid 40 px = 3.75 units = 5 ft

C = (470, 345)
V = [(465,172),(540,176),(610,205),(668,258),(700,330),(680,418),(640,470),(560,500),(424,508),(340,490),(270,440),(235,360),(250,280),(300,220),(380,185)]
E = ['h','s','c','b','s','h','s','h','c','h','s','s','h','w','c']
GATES = {0: 'North', 5: 'River', 8: 'South'}
GATE_HALF = 7      # gate opening is 14 units (about 19 ft)

out = []
def add(s): out.append(s)
def f(v): return f'{v:.2f}'

def in_poly(pts, x, y):
    ins = False
    for i in range(len(pts)):
        (ax, ay), (bx, by) = pts[i], pts[(i + 1) % len(pts)]
        if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay): ins = not ins
    return ins

def seg_dist(px, py, a, b):
    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)

def poly_dist(x, y, pts, closed=True):
    n = len(pts) if closed else len(pts) - 1
    return min(seg_dist(x, y, pts[i], pts[(i + 1) % len(pts)]) for i in range(n))

def bez(p0, p1, p2, p3, n=24):
    return [tuple((1-t)**3*p0[k] + 3*(1-t)**2*t*p1[k] + 3*(1-t)*t*t*p2[k] + t**3*p3[k] for k in (0, 1)) for t in [i / n for i in range(n + 1)]]

# The river as a polygon (same curve as the overview map, sampled).
def river_poly():
    pts = []
    pts += bez((1000,230),(880,300),(790,380),(760,470))
    pts += bez((760,470),(730,560),(620,610),(420,625))[1:]
    pts += bez((420,625),(220,640),(120,640),(0,668))[1:]
    pts += [(0,720)]
    pts += bez((0,720),(140,690),(300,676),(440,668))[1:]
    pts += bez((440,668),(580,660),(680,640),(810,500))[1:]
    pts += bez((810,500),(940,360),(930,330),(1000,300))[1:]
    return pts
RIVER = river_poly()

def pts_attr(pts): return ' '.join(f'{f(x)},{f(y)}' for x, y in pts)

# Streets: centre lines and widths (units). A cart is about 4 units wide.
STREETS = [
    ([(462,150),(462,200),(463,300)], 11),                 # North Gate to the Square
    ([(398,652),(404,620),(416,560),(424,508),(440,440),(452,380)], 11),   # the bridge, South Gate, the Square
    ([(700,430),(680,418),(600,385),(520,352)], 10),       # River Gate to the Square
    ([(300,330),(360,333),(420,336)], 8),                  # to the manor
    ([(470,300),(520,300),(572,300)], 7),                  # to the granary
    ([(700,430),(726,448),(742,458)], 7),                  # to the mill
    ([(462,150),(470,110)], 7),                            # forest track
]
def near_street(x, y, pad=0):
    for pts, w in STREETS:
        if poly_dist(x, y, pts, closed=False) < w / 2 + pad: return True
    return math.hypot((x - 470) / 54, (y - 340) / 40) < 1 + pad / 40

# Buildings that are placed by hand: (x, y, w, h, angle, kind)
KEEP = [(340,195,140,100),(262,286,115,90),(386,380,62,40),(540,296,66,48),(462,224,34,40),(712,440,62,40)]
def blocked(x, y, pad=4):
    return any(a - pad < x < a + w + pad and b - pad < y < b + h + pad for a, b, w, h in KEEP)

# ---------------------------------------------------------------- ground
add(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{X0} {Y0} {VW} {VH}" width="{PX_W}" height="{PX_H}">')
add('''<defs>
<pattern id="furrowA" width="2.2" height="2.2" patternUnits="userSpaceOnUse"><rect width="2.2" height="2.2" fill="#a99a62"/><line x1="0" y1="1.1" x2="2.2" y2="1.1" stroke="#8c7d47" stroke-width=".55"/></pattern>
<pattern id="furrowB" width="2.2" height="2.2" patternUnits="userSpaceOnUse"><rect width="2.2" height="2.2" fill="#9aa25c"/><line x1="1.1" y1="0" x2="1.1" y2="2.2" stroke="#7f8a45" stroke-width=".55"/></pattern>
<pattern id="furrowC" width="2.6" height="2.6" patternUnits="userSpaceOnUse"><rect width="2.6" height="2.6" fill="#8a6e48"/><line x1="0" y1="1.3" x2="2.6" y2="1.3" stroke="#6f563a" stroke-width=".7"/></pattern>
<pattern id="cobble" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.4" fill="#b7aa93"/><circle cx="1.2" cy="1.2" r=".95" fill="#a8997f" stroke="#8d806a" stroke-width=".18"/></pattern>
<pattern id="planks" width="1.6" height="6" patternUnits="userSpaceOnUse"><rect width="1.6" height="6" fill="#8a6542"/><line x1="0" y1="0" x2="0" y2="6" stroke="#5b3f27" stroke-width=".25"/></pattern>
<pattern id="water" width="14" height="6" patternUnits="userSpaceOnUse"><rect width="14" height="6" fill="#6f8fa0"/><path d="M1 3.5 q3 -2 6 0 t6 0" stroke="#8eabba" stroke-width=".45" fill="none"/></pattern>
<pattern id="thatch" width="1.4" height="1.4" patternUnits="userSpaceOnUse"><rect width="1.4" height="1.4" fill="#b08a4f"/><line x1="0" y1=".7" x2="1.4" y2=".7" stroke="#97743f" stroke-width=".35"/></pattern>
<pattern id="tiles" width="1.6" height="1.2" patternUnits="userSpaceOnUse"><rect width="1.6" height="1.2" fill="#9c5a3c"/><line x1="0" y1="1.1" x2="1.6" y2="1.1" stroke="#7a4329" stroke-width=".3"/></pattern>
<pattern id="slate" width="1.6" height="1.2" patternUnits="userSpaceOnUse"><rect width="1.6" height="1.2" fill="#6c7176"/><line x1="0" y1="1.1" x2="1.6" y2="1.1" stroke="#555a5f" stroke-width=".3"/></pattern>
</defs>''')
add(f'<rect x="{X0}" y="{Y0}" width="{VW}" height="{VH}" fill="#8c9a57"/>')

# fields: strips of furrows outside the barricade
pad_poly = [(C[0] + (x - C[0]) * 1.12, C[1] + (y - C[1]) * 1.14) for x, y in V]
for gy in range(Y0 - 10, Y0 + VH, 34):
    for gx in range(X0 - 10, X0 + VW, 48):
        w, h = 44 + rnd.random() * 8, 30 + rnd.random() * 6
        x, y = gx + rnd.random() * 4, gy + rnd.random() * 4
        cxp, cyp = x + w / 2, y + h / 2
        corners = [(x, y), (x + w, y), (x, y + h), (x + w, y + h), (cxp, cyp)]
        if any(in_poly(pad_poly, a, b) or in_poly(RIVER, a, b) for a, b in corners): continue
        if cyp < 140 + math.sin(cxp / 37) * 8: continue            # forest edge
        if any(near_street(a, b, 2) for a, b in corners): continue
        if 690 < cxp < 790 and 400 < cyp < 500: continue           # the mill yard
        fill = rnd.choice(['furrowA', 'furrowB', 'furrowB', 'furrowC'])
        add(f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="url(#{fill})" stroke="#5f6b33" stroke-width=".9" transform="rotate({f(rnd.random()*4-2)} {f(cxp)} {f(cyp)})"/>')
# hedgerows dotted along some field edges
for _ in range(90):
    x, y = X0 + rnd.random() * VW, 140 + rnd.random() * (VH - 30)
    if in_poly(pad_poly, x, y) or in_poly(RIVER, x, y) or near_street(x, y, 3): continue
    for k in range(rnd.randint(4, 9)):
        add(f'<circle cx="{f(x + k * 2.6)}" cy="{f(y + math.sin(k) * .8)}" r="{f(1.3 + rnd.random()*.6)}" fill="#55692c" stroke="#3e4f1f" stroke-width=".3"/>')

# the town ground: packed earth inside the barricade
add(f'<polygon points="{pts_attr(V)}" fill="#a89a78"/>')

# ---------------------------------------------------------------- river, mill race, bridge
add(f'<polygon points="{pts_attr(RIVER)}" fill="#5f7f90" stroke="#5c5236" stroke-width="2.4"/>')
add(f'<polygon points="{pts_attr(RIVER)}" fill="url(#water)" opacity=".8"/>')
race = bez((845,352),(800,380),(770,410),(742,452))
add(f'<polyline points="{pts_attr(race)}" fill="none" stroke="#5c5236" stroke-width="7"/>')
add(f'<polyline points="{pts_attr(race)}" fill="none" stroke="#6f8fa0" stroke-width="5"/>')

# ---------------------------------------------------------------- streets
for pts, w in STREETS:
    add(f'<polyline points="{pts_attr(pts)}" fill="none" stroke="#9b8462" stroke-width="{w + 1.4}" stroke-linecap="round" stroke-linejoin="round"/>')
    add(f'<polyline points="{pts_attr(pts)}" fill="none" stroke="#b49c74" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>')
    # wheel ruts
    add(f'<polyline points="{pts_attr(pts)}" fill="none" stroke="#a08a63" stroke-width="{w * .45}" stroke-dasharray="6 3" stroke-linecap="round" opacity=".5"/>')
# the Square, cobbled, with the well
add('<ellipse cx="470" cy="340" rx="54" ry="40" fill="url(#cobble)" stroke="#8d806a" stroke-width="1"/>')
add('<circle cx="485" cy="326" r="3.2" fill="#6b6356" stroke="#3b352d" stroke-width=".8"/><circle cx="485" cy="326" r="2" fill="#2f4550"/>')
# market stalls round the Square
for a in range(0, 360, 40):
    if 60 < a < 120 or 250 < a < 290: continue
    t = math.radians(a); x, y = 470 + math.cos(t) * 44, 340 + math.sin(t) * 31
    add(f'<g transform="translate({f(x)} {f(y)}) rotate({a + 90})"><rect x="-3.5" y="-2" width="7" height="4" fill="#c9b27c" stroke="#6b5332" stroke-width=".4"/><line x1="-3.5" y1="0" x2="3.5" y2="0" stroke="#a3151b" stroke-width=".8" opacity=".7"/></g>')

# bridge over the river on the road south
add('<g transform="translate(400 648) rotate(-8)"><rect x="-6.5" y="-26" width="13" height="52" fill="url(#planks)" stroke="#3e2b19" stroke-width=".8"/>'
    '<line x1="-6.5" y1="-26" x2="-6.5" y2="26" stroke="#3e2b19" stroke-width="1.2"/><line x1="6.5" y1="-26" x2="6.5" y2="26" stroke="#3e2b19" stroke-width="1.2"/></g>')

# ---------------------------------------------------------------- forest edge along the top
for _ in range(700):
    x = X0 - 10 + rnd.random() * (VW + 20)
    y = Y0 - 10 + rnd.random() * 50
    if y > 135 + math.sin(x / 37) * 8 + rnd.random() * 10: continue
    if abs(x - 466) < 7: continue
    r = 3 + rnd.random() * 3.5
    add(f'<circle cx="{f(x+1)}" cy="{f(y+1.2)}" r="{f(r)}" fill="#2d3b1b" opacity=".45"/>')
    add(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{rnd.choice(["#3f5a26","#4a6a2c","#38521f","#557634"])}" stroke="#26351a" stroke-width=".35"/>')
# lone trees in the fields
for _ in range(40):
    x, y = X0 + rnd.random() * VW, 150 + rnd.random() * (VH - 40)
    if in_poly(pad_poly, x, y) or in_poly(RIVER, x, y) or near_street(x, y, 4): continue
    r = 2.5 + rnd.random() * 2
    add(f'<circle cx="{f(x+.8)}" cy="{f(y+1)}" r="{f(r)}" fill="#2d3b1b" opacity=".45"/><circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="#4a6a2c" stroke="#26351a" stroke-width=".35"/>')

# ---------------------------------------------------------------- houses
def house(x, y, w, h, ang, roof=None, ridge=True):
    roof = roof or rnd.choice(['thatch', 'thatch', 'tiles', 'tiles', 'slate'])
    s = f'<g transform="translate({f(x)} {f(y)}) rotate({f(ang)})">'
    s += f'<rect x="{f(-w/2+1)}" y="{f(-h/2+1.2)}" width="{f(w)}" height="{f(h)}" fill="#000" opacity=".28"/>'
    s += f'<rect x="{f(-w/2)}" y="{f(-h/2)}" width="{f(w)}" height="{f(h)}" fill="url(#{roof})" stroke="#3b2c1e" stroke-width=".6"/>'
    if ridge:
        s += f'<rect x="{f(-w/2)}" y="0" width="{f(w)}" height="{f(h/2)}" fill="#000" opacity=".14"/>'
        s += f'<line x1="{f(-w/2)}" y1="0" x2="{f(w/2)}" y2="0" stroke="#3b2c1e" stroke-width=".55"/>'
    if rnd.random() < .5:  # chimney
        s += f'<rect x="{f(w/2-4)}" y="{f(-h/2+1)}" width="2" height="2" fill="#7b6f63" stroke="#3b2c1e" stroke-width=".3"/>'
    return s + '</g>'

houses = []
placed = []
def try_house(x, y, w, h, ang):
    if not in_poly(V, x, y) or poly_dist(x, y, V) < 7 or blocked(x, y, 2) or near_street(x, y, 1.5): return False
    r = max(w, h) / 2 + .6
    if any(math.hypot(x - a, y - b) < (r + rr) * .82 for a, b, rr in placed): return False
    placed.append((x, y, r)); houses.append(house(x, y, w, h, ang)); return True
# rows of houses fronting each street, both sides
for pts, sw in STREETS:
    for j in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[j], pts[j + 1]
        L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L; nx, ny = -uy, ux
        ang = math.degrees(math.atan2(uy, ux))
        for side in (1, -1):
            t = 3
            while t < L - 3:
                w, h = 9 + rnd.random() * 6, 7 + rnd.random() * 3
                off = sw / 2 + 1.5 + h / 2
                x, y = ax + ux * (t + w / 2) + nx * off * side, ay + uy * (t + w / 2) + ny * off * side
                try_house(x, y, w, h, ang + rnd.random() * 3 - 1.5)
                t += w + .8 + (rnd.random() * 4 if rnd.random() < .25 else 0)
for i in range(9000):
    if len(placed) >= 230: break
    x, y = 236 + rnd.random() * 466, 174 + rnd.random() * 336
    if not in_poly(V, x, y) or poly_dist(x, y, V) < 6 or blocked(x, y) or near_street(x, y, 5): continue
    w, h = 9 + rnd.random() * 7, 7 + rnd.random() * 3
    # face the nearest street
    best, ang = 1e9, 0
    for pts, sw in STREETS:
        for j in range(len(pts) - 1):
            d = seg_dist(x, y, pts[j], pts[j + 1])
            if d < best: best, ang = d, math.degrees(math.atan2(pts[j+1][1]-pts[j][1], pts[j+1][0]-pts[j][0]))
    if best > 40: ang = rnd.random() * 40 - 20
    ang += rnd.random() * 8 - 4
    r = max(w, h) / 2 + 1.2
    if any(math.hypot(x - a, y - b) < r + rr for a, b, rr in placed): continue
    placed.append((x, y, r))
    houses.append(house(x, y, w, h, ang))
# yards and gardens behind some houses
for x, y, r in placed[::3]:
    add(f'<circle cx="{f(x + r)}" cy="{f(y + r)}" r="{f(r*.9)}" fill="#7d8a4a" opacity=".55"/>')
for h in houses: add(h)

# ---------------------------------------------------------------- landmarks
# Church of the Lantern: nave, transept, apse; churchyard wall and graves
add('<rect x="346" y="200" width="104" height="94" fill="#8f9a60" stroke="#6a6356" stroke-width="1.6" rx="2"/>')
for i in range(26):
    gx, gy = 350 + (i % 9) * 11 + rnd.random()*2, 266 + (i // 9) * 8 + rnd.random()*2
    add(f'<rect x="{f(gx)}" y="{f(gy)}" width="2" height="3" fill="#9a958c" stroke="#5d5850" stroke-width=".3"/>')
add('<g transform="translate(410 238)"><path d="M-40 -9 h28 v-15 h18 v15 h34 a9 9 0 0 1 0 18 h-34 v15 h-18 v-15 h-28 z" fill="url(#slate)" stroke="#2f2b27" stroke-width="1"/>'
    '<line x1="-40" y1="0" x2="40" y2="0" stroke="#2f2b27" stroke-width=".7"/><line x1="-3" y1="-24" x2="-3" y2="24" stroke="#2f2b27" stroke-width=".7"/>'
    '<circle cx="-34" cy="0" r="2.4" fill="#f0d27a" stroke="#2f2b27" stroke-width=".5"/></g>')
# bell tower with the signal fire
add('<rect x="466" y="228" width="22" height="22" fill="#77736b" stroke="#2f2b27" stroke-width="1.2"/>'
    '<path d="M466 228 L488 250 M488 228 L466 250" stroke="#2f2b27" stroke-width=".6"/>'
    '<circle cx="477" cy="239" r="3.2" fill="#e0782e" stroke="#7a2a10" stroke-width=".6"/>')
# The Manor: walled courtyard, hall, the armoury beside it
add('<rect x="264" y="290" width="82" height="78" fill="url(#cobble)" stroke="#5d5850" stroke-width="2.4"/>')
add(house(296, 306, 56, 18, 0, 'slate'))
add(house(276, 340, 16, 38, 0, 'slate'))
add('<rect x="320" y="326" width="18" height="24" fill="#8e7e62" stroke="#3b2c1e" stroke-width=".5"/>')   # garden
add('<rect x="350" y="318" width="22" height="22" fill="#5e5a54" stroke="#1f1c19" stroke-width="1.2"/><path d="M350 318 L372 340 M372 318 L350 340" stroke="#1f1c19" stroke-width=".6"/>')
# The Croak and Dagger inn, with a yard
add('<rect x="386" y="382" width="62" height="36" fill="#8e7e62" opacity=".6"/>')
add(house(410, 396, 40, 20, 0, 'thatch'))
add('<circle cx="438" cy="410" r="2.6" fill="#7b5c3a" stroke="#3b2c1e" stroke-width=".4"/><circle cx="443" cy="406" r="2.2" fill="#7b5c3a" stroke="#3b2c1e" stroke-width=".4"/>')
# Granary on posts
add('<g transform="translate(572 320)"><rect x="-23" y="-15" width="46" height="30" fill="url(#planks)" stroke="#2f2216" stroke-width="1.2"/>'
    '<line x1="-23" y1="0" x2="23" y2="0" stroke="#2f2216" stroke-width=".7"/></g>')
# Tithe barn by the north-east barricade
add(house(650, 268, 34, 14, 66, 'thatch'))
# Watermill and wheel on the race
add(house(738, 458, 34, 22, -10, 'tiles'))
add('<g transform="translate(760 446) rotate(-10)"><rect x="-3" y="-11" width="6" height="22" fill="#6b4a2c" stroke="#2f2216" stroke-width=".6"/>'
    + ''.join(f'<line x1="-3" y1="{y}" x2="3" y2="{y}" stroke="#2f2216" stroke-width=".4"/>' for y in range(-10, 11, 3)) + '</g>')

# ---------------------------------------------------------------- barricade at true scale
def gate_trim(i):
    return GATE_HALF if i in GATES else 0
for i, A in enumerate(V):
    B = V[(i + 1) % len(V)]
    ax, ay = A; bx, by = B
    L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L
    nx, ny = -uy, ux
    if ((ax + bx) / 2 - C[0]) * nx + ((ay + by) / 2 - C[1]) * ny < 0: nx, ny = -nx, -ny   # n points outwards
    t0, t1 = gate_trim(i), gate_trim((i + 1) % len(V))
    P = lambda t: (ax + ux * t, ay + uy * t)
    ang = math.degrees(math.atan2(uy, ux))
    kind = E[i]
    if kind == 's':       # sharpened stakes leaning outwards, a log rail behind
        (x0, y0), (x1, y1) = P(t0), P(L - t1)
        add(f'<line x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}" stroke="#4a3320" stroke-width="1.6"/>')
        t = t0 + 1
        while t < L - t1:
            x, y = P(t); k = 3 + rnd.random() * 1.5
            add(f'<line x1="{f(x)}" y1="{f(y)}" x2="{f(x + nx*k + ux*.6)}" y2="{f(y + ny*k + uy*.6)}" stroke="#5b3f27" stroke-width=".9" stroke-linecap="round"/>')
            t += 1.6
    elif kind == 'c':     # carts end to end, wheels outward
        t = t0 + 1
        while t < L - t1 - 7:
            x, y = P(t + 3.5)
            a = ang + rnd.random() * 10 - 5
            add(f'<g transform="translate({f(x)} {f(y)}) rotate({f(a)})"><rect x="-3.6" y="-1.8" width="7.2" height="3.6" fill="url(#planks)" stroke="#2f2216" stroke-width=".45"/>'
                f'<rect x="-2.2" y="{-2.6 if (nx*math.cos(math.radians(a)+math.pi/2)+ny*math.sin(math.radians(a)+math.pi/2))<0 else 1.8}" width="1.4" height=".8" fill="#2f2216"/>'
                f'<rect x="1.0" y="{-2.6 if (nx*math.cos(math.radians(a)+math.pi/2)+ny*math.sin(math.radians(a)+math.pi/2))<0 else 1.8}" width="1.4" height=".8" fill="#2f2216"/></g>')
            t += 7.6
    elif kind == 'h':     # the backs of the outermost houses, gaps filled with planks
        t = t0
        while t < L - t1 - 2:
            w = min(7 + rnd.random() * 6, L - t1 - t)
            x, y = P(t + w / 2)
            add(house(x - nx * 3, y - ny * 3, w, 6, ang, rnd.choice(['thatch', 'tiles'])))
            t += w
            if t < L - t1:
                (sx, sy), (ex, ey) = P(t), P(min(t + 1.8, L - t1))
                add(f'<line x1="{f(sx)}" y1="{f(sy)}" x2="{f(ex)}" y2="{f(ey)}" stroke="#5b3f27" stroke-width="2"/>')
                t += 1.8
    elif kind == 'b':     # the tithe barn wall
        (x0, y0), (x1, y1) = P(0), P(L)
        add(f'<line x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}" stroke="#4a3320" stroke-width="2.2"/>')
    elif kind == 'w':     # the churchyard wall, stone
        (x0, y0), (x1, y1) = P(t0), P(L - t1)
        add(f'<line x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}" stroke="#6c6760" stroke-width="2.6"/>')
        add(f'<line x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}" stroke="#8e8a82" stroke-width="1.4" stroke-dasharray="2 .5"/>')

# gates: two heavy posts and a pair of leaves swung open
for i, name in GATES.items():
    x, y = V[i]; px, py = V[i - 1]; qx, qy = V[(i + 1) % len(V)]
    ang = math.degrees(math.atan2(qy - py, qx - px))
    add(f'<g transform="translate({x} {y}) rotate({f(ang)})">'
        f'<rect x="{-GATE_HALF-2.4}" y="-2.4" width="2.4" height="4.8" fill="#3b2c1e"/><rect x="{GATE_HALF}" y="-2.4" width="2.4" height="4.8" fill="#3b2c1e"/>'
        f'<rect x="{-GATE_HALF}" y="-.8" width="{GATE_HALF-.4}" height="1.6" fill="url(#planks)" stroke="#2f2216" stroke-width=".3" transform="rotate(-62 {-GATE_HALF} 0)"/>'
        f'<rect x=".4" y="-.8" width="{GATE_HALF-.4}" height="1.6" fill="url(#planks)" stroke="#2f2216" stroke-width=".3" transform="rotate(62 {GATE_HALF} 0)"/></g>')

# falconets just inside three gates and the west wall (as on the overview map)
for i in (0, 8, 5, 11):
    vx, vy = V[i]; d = math.hypot(C[0] - vx, C[1] - vy); off = 12
    x, y = vx + (C[0] - vx) / d * off + (10 if i in (0, 8) else 0), vy + (C[1] - vy) / d * off
    a = math.degrees(math.atan2(vy - C[1], vx - C[0]))
    add(f'<g transform="translate({f(x)} {f(y)}) rotate({f(a)})"><rect x="-2" y="-1.6" width="4" height="3.2" fill="#6b4a2c" stroke="#2f2216" stroke-width=".35"/>'
        '<rect x="0" y="-.55" width="5" height="1.1" fill="#3a3a3a"/><circle cx="-1" cy="-2" r=".9" fill="#2f2216"/><circle cx="-1" cy="2" r=".9" fill="#2f2216"/></g>')

add('</svg>')
open(OUT, 'w').write('\n'.join(out))
print('wrote', OUT, len(out), 'elements; grid square =', round(40 / U, 2), 'units')
