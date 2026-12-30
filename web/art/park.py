"""Tessera · draws the sheet for Ask's park: the pets (pets.py) and the toys below.

    python park.py       writes ../src/assets/park.png and ../src/assets/park.json
"""
import json, math, os, random
from PIL import Image
from pets import FLOOR, H, ORDER, PAD, POSES, Px, W, frames

INK = '#4A2B2A'

def rounded(s, x0, y0, x1, y1, c):
    s.rect(x0, y0, x1, y1, c)
    for q in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)): s.pop(q, None)
    return s

def leaves(seed, blobs, dark='#3C7F45', mid='#5BA84F', light='#86C95A', top='#B2E070', line='#24553A'):
    s, r = Px(), random.Random(seed)
    for x0, y0, x1, y1 in blobs: s.ell(x0, y0, x1, y1, dark)
    for x0, y0, x1, y1 in blobs: s.ell(x0, y0 - 1, x1 - 2, y1 - 5, mid, only={dark})
    for x0, y0, x1, y1 in blobs: s.ell(x0 + 2, y0, x1 - 6, y1 - 10, light, only={mid})
    spots = [q for q in s]
    for _ in range(len(s) // 26):  # small clumps of leaf, a step lighter or darker than what they lie on
        x, y = r.choice(spots); up = {dark: mid, mid: light, light: top}
        for q in ((x, y), (x + 1, y), (x + 1, y - 1)):
            if q in s: s[q] = up.get(s[q], s[q])
    return s.line_round(line)

def tree(seed=1, blossom=False):
    s = Px(); s.line([(33, 84), (33, 50)], 4.2, '#8A5A3C'); s.line([(33, 62), (45, 50)], 2, '#8A5A3C'); s.line([(26, 86), (33, 80), (41, 86)], 2, '#8A5A3C')
    for (x, y), c in list(s.items()):
        if x > 34: s[x, y] = '#6E4430'
        elif (x * 3 + y) % 11 == 0: s[x, y] = '#A67350'
    s.line_round(INK)
    pal = dict(dark='#D9688F', mid='#F28DB0', light='#FFB3CB', top='#FFD9E4', line='#8E3A5E') if blossom else {}
    return s.put(leaves(seed, [(4, 22, 34, 52), (30, 20, 62, 50), (14, 4, 50, 38), (18, 30, 48, 56)], **pal))

def bush(seed, flowers=None):
    s = leaves(seed, [(1, 6, 17, 20), (12, 1, 30, 20), (24, 7, 39, 20)])
    if flowers:
        for x, y in ((7, 11), (17, 6), (25, 11), (33, 12)): s.rect(x, y, x + 1, y + 1, flowers); s[x - 1, y] = s[x + 2, y + 1] = '#FFFFFF'
    return s

def bamboo():
    s = Px()
    for x, top, lean, c in ((6, 12, -1, '#5E9E45'), (20, 9, 2, '#5E9E45'), (13, 2, 0, '#86C657')):
        q = Px().line([(x, 56), (x + lean, top)], 1.6, c)
        for (a, b) in list(q):
            if (b + x) % 9 == 0: q[a, b] = '#D3EE9A'
            elif q.get((a + 1, b)) is None: q[a, b] = '#437A3B'
        s.put(q.line_round('#24553A'))
        for k, y in enumerate(range(top + 4, 44, 11)):
            d = 1 if (k + x) % 2 else -1
            s.put(Px().line([(x + d * 3, y), (x + d * 7, y - 2), (x + d * 9, y + 1)], 1.1, '#86C657').line_round('#24553A'))
    return s

# ---------- toys ----------
CHUTE = [(24, 17), (30, 19), (36, 25), (43, 34), (50, 43), (57, 49), (66, 52), (74, 53)]  # where the paws go
def slide(front=False):
    s = Px()
    if front:  # the near side of the chute, over whoever is on it
        return s.line([(x, y + 4) for x, y in CHUTE], 1.6, '#E8609B').line_round('#8C2E5C')
    for x in (8, 22): s.put(Px().rect(x, 14, x + 2, 60, '#FFC83D').line_round(INK))
    for x in (56,): s.put(Px().rect(x, 48, x + 2, 60, '#FFC83D').line_round(INK))
    for y in range(24, 60, 7): s.put(Px().rect(9, y, 23, y + 1, '#FFE08A').line_round(INK))
    s.put(Px().rect(5, 17, 27, 20, '#FFC83D').line_round(INK))
    s.put(Px().line([(x, y) for x, y in CHUTE], 4.4, '#FF8FBE').line([(x, y + 1) for x, y in CHUTE], 2.2, '#FFB7D5').line_round('#8C2E5C'))
    s.put(Px().line([(6, 16), (6, 5)], 1, '#7B61FF').line([(6, 5), (20, 5)], 1, '#7B61FF').line([(20, 5), (20, 9)], 1, '#7B61FF').line_round(INK))
    return s

def swing():
    s = Px()
    for x, d in ((6, -5), (68, 5)):
        s.put(Px().line([(x, 6), (x - 2 + d * .6, 74)], 1.3, '#2FA7DF').line_round(INK)); s.put(Px().line([(x, 6), (x + 5 + d * .6, 74)], 1.3, '#58C4F2').line_round(INK))
    return s.put(Px().rect(2, 3, 72, 6, '#58C4F2').rect(2, 3, 72, 3, '#A9E3FA').line_round(INK))
def seat(): return Px().rect(0, 0, 29, 2, '#FFC83D').rect(0, 0, 29, 0, '#FFE08A').line_round(INK)

def wheel(f):
    s, cx, cy = Px(), 24, 25
    s.ell(cx - 23, cy - 23, cx + 23, cy + 23, '#7B61FF')
    s.ell(cx - 22, cy - 22, cx + 21, cy + 21, '#9F8BFF', only={'#7B61FF'}); hole = Px().ell(cx - 20, cy - 20, cx + 20, cy + 20, '#EDE8FF')
    s.put(hole)
    for k in range(4):
        a = math.pi / 4 * k + math.pi / 16 * f; dx, dy = math.cos(a) * 19, math.sin(a) * 19
        s.line([(cx - dx, cy - dy), (cx + dx, cy + dy)], .5, '#CFC4FF')
    for k in range(16):  # the rungs go round
        a = math.pi / 8 * k + math.pi / 32 * f; x, y = round(cx + math.cos(a) * 21), round(cy + math.sin(a) * 21); s[x, y] = '#4B37B8'
    s.ell(cx - 2, cy - 2, cx + 2, cy + 2, '#7B61FF')
    return s.line_round('#35257F')
def stand(): return Px().line([(24, 26), (10, 55)], 1.2, '#FFC83D').line([(24, 26), (38, 55)], 1.2, '#FFC83D').line([(7, 56), (41, 56)], 1.2, '#FFC83D').line_round(INK)

def tunnel():
    s = Px()
    for i, x in enumerate(range(42, 5, -9)):
        c, l, d = (('#2FB2EA', '#7BD3F7', '#1D86BC'), ('#FFFFFF', '#FFFFFF', '#CFE3EC'))[i % 2]
        q = Px().ell(x - 9, 3, x + 9, 33, c); q.shade(l, d, 2, 4); s.put(q.line_round('#1B4F6B'))
    s.put(Px().ell(0, 3, 13, 33, '#7BD3F7').line_round('#1B4F6B')); s.ell(2, 6, 11, 31, '#123C52'); s.ell(4, 9, 11, 31, '#0C2B3C')
    return s

BALLS = ('#FF5A1F', '#FFC800', '#2FB2EA', '#FF4F96', '#7B61FF', '#8CCB5E')
def pit(front=False):
    s, r = Px(), random.Random(4)
    if not front:
        s.ell(0, 0, 59, 20, '#C6402E'); s.ell(2, 2, 57, 18, '#8F2A22')
        for _ in range(60):
            a, q = r.random() * 6.28, r.random() ** .5; x, y = 29 + math.cos(a) * q * 24, 9 + math.sin(a) * q * 6; c = r.choice(BALLS)
            s.put(Px().ell(x - 2, y - 2, x + 2, y + 2, c)); s[round(x) - 1, round(y) - 1] = '#FFFFFF'
        return s.line_round(INK)
    for x in range(0, 60):
        u = (x - 29.5) / 30; top = 10 + 10 * math.sqrt(max(0, 1 - u * u))
        for y in range(round(top) - 2, round(top) + 9): s[x, y] = '#FF7A5C' if y < top else ('#FF5A3D' if (x // 10) % 2 else '#FFF1E4')
    s.line_round(INK)
    for x, y in ((12, 12), (19, 15), (26, 15), (34, 16), (41, 14), (48, 12)): s.put(Px().ell(x - 2, y - 2, x + 2, y + 2, BALLS[(x + y) % 6]).line_round(INK)); s[x - 1, y - 1] = '#FFFFFF'
    return s

def bed(c, l, d):
    s = Px().ell(0, 3, 45, 17, c); s.shade(l, d, 1, 3); s.line_round(INK); s.put(Px().ell(5, 5, 40, 13, l).shade(d, None or l, 1, 0)); return s
def bowl(c, d, food):
    s = Px().ell(1, 0, 16, 5, d); s.ell(3, 0, 14, 4, food); s.put(Px().rect(1, 4, 16, 8, c).rect(3, 9, 14, 9, d).rect(1, 4, 16, 4, '#FFFFFF')); s[8, 6] = s[9, 6] = s[7, 7] = s[10, 7] = '#FFFFFF'; return s.line_round(INK)
def house():
    s = Px().rect(5, 20, 43, 47, '#FFDFA8'); s.shade(None, '#E0B06C', 0, 2)
    for y in range(25, 46, 5): s.rect(5, y, 43, y, '#F0C684')
    s.line_round(INK); s.put(Px().ell(14, 25, 34, 50, '#5A3230').rect(14, 36, 34, 47, '#5A3230').ell(16, 28, 34, 50, '#3D2023', only={'#5A3230'}).line_round(INK))
    for k in list(s):
        if k[1] > 48: s.pop(k)
    r = Px()
    for y in range(0, 21):
        for x in range(24 - round(y * 1.2) - 2, 24 + round(y * 1.2) + 3): r[x, y + 2] = '#FF5A1F' if (y // 4) % 2 else '#FF7A42'
    s.put(r.line_round(INK)); s.put(Px().ell(21, 10, 27, 16, '#FFF1DC').line_round(INK))
    return s
def flower(c):
    s = Px().rect(3, 5, 3, 9, '#437A3B'); s[4, 8] = s[2, 7] = '#437A3B'
    for q in ((3, 1), (1, 3), (5, 3), (3, 5), (2, 2), (4, 2), (2, 4), (4, 4), (3, 2), (3, 4), (2, 3), (4, 3)): s[q] = c
    s[3, 3] = '#FFC800' if c != '#FFC800' else '#FF5A1F'; return s
def ball(f):
    s = Px().ell(0, 0, 8, 8, '#FF5A1F'); 
    for (x, y) in list(s):
        a = math.atan2(y - 4, x - 4) + f * math.pi / 4
        if math.sin(a * 2) > .35: s[x, y] = '#FFF6EA'
    s[2, 2] = '#FFFFFF'; return s.line_round(INK)
def heart(): return Px({(x, y): '#FF4F6E' for y, r in enumerate(('.##.##.', '#######', '#######', '.#####.', '..###..', '...#...')) for x, ch in enumerate(r) if ch == '#'} | {(1, 1): '#FFC2CC'}).line_round('#8E1F3C')
def zed(): return Px({(x, y): '#5D6BC4' for y, r in enumerate(('####', '..#.', '.#..', '####')) for x, ch in enumerate(r) if ch == '#'})
def stone(): return Px().ell(0, 1, 12, 8, '#B9B6B0').shade('#DAD7D1', '#8F8C88', 1, 2).line_round('#5B5856')

# the zip line: a tower to climb, a post to land at, and the basket that hangs between them
def tower():
    s = Px()
    for x in (3, 35): s.put(Px().rect(x, 4 if x > 9 else 14, x + 3, 78, '#A8744E').rect(x + 2, 14, x + 3, 78, '#8A5A3C').line_round(INK))
    for x in (12, 27): s.put(Px().rect(x, 48, x + 1, 78, '#FFC83D').line_round(INK))
    for y in range(53, 78, 6): s.put(Px().rect(13, y, 27, y + 1, '#FFE08A').line_round(INK))
    s.put(Px().rect(1, 46, 40, 49, '#C98F62').rect(1, 46, 40, 46, '#E3B58B').line_round(INK)); s.put(Px().rect(4, 1, 5, 13, '#5B5856'))
    return s.put(Px({(x, y): '#FF5A1F' for y in range(1, 11) for x in range(6, 6 + round(12 * (1 - abs(y - 5.5) / 5.5)) + 1)}).line_round(INK))
def post(): return Px().rect(4, 4, 8, 62, '#A8744E').rect(7, 4, 8, 62, '#8A5A3C').rect(1, 60, 11, 62, '#8A5A3C').line_round(INK).put(Px().ell(4, 0, 8, 4, '#FFC83D').line_round(INK))
def basket(front):
    if not front: return Px().line([(0, 0), (-16, 34)], .1, INK).line([(0, 0), (16, 34)], .1, INK).put(Px().ell(-18, 32, 18, 38, '#1C7F6B').line_round(INK))
    s = Px()
    for y in range(36, 48):
        half = 18 - (y - 36) // 5
        for x in range(-half, half + 1): s[x, y] = '#7FE0C8' if y == 36 else '#23A78C' if (x + y) % 4 == 0 else '#3CC4A6'
    return s.line_round(INK).put(Px().ell(-2, -2, 2, 2, '#FFC83D').line_round(INK))

TOYS = {'tower': tower(), 'post': post(), 'basket': basket(0), 'basket1': basket(1), 'tree': tree(1), 'blossom': tree(7, True), 'bush': bush(2), 'berry': bush(5, '#FF4F96'), 'bamboo': bamboo(), 'slide': slide(), 'slide1': slide(True), 'swing': swing(), 'seat': seat(),
        **{f'wheel{f}': wheel(f) for f in range(4)}, 'stand': stand(), 'tunnel': tunnel(), 'pit': pit(), 'pit1': pit(True), 'bed': bed('#FFC83D', '#FFE08A', '#E09A1E'), 'bed1': bed('#9F8BFF', '#C9BEFF', '#7059E0'),
        'bowl': bowl('#2FB2EA', '#1D86BC', '#A8673A'), 'bowl1': bowl('#FF7A5C', '#C6402E', '#F2C063'), 'house': house(), **{f'flower{i}': flower(c) for i, c in enumerate(('#FF4F96', '#FFFFFF', '#FFC800', '#9F8BFF'))},
        **{f'ball{f}': ball(f) for f in range(4)}, 'heart': heart(), 'z': zed(), 'stone': stone()}

def pack(sizes, wide, top):
    """places for the toys in shelves under the pets, the tallest first"""
    x = y = tall = 0; at = {}
    for name, (w, h) in sorted(sizes.items(), key=lambda t: -t[1][1]):
        if x + w > wide: x, y, tall = 0, y + tall + 1, 0
        at[name] = (x, y + top); x += w + 1; tall = max(tall, h)
    return at, y + top + tall
def box(s): return min(q[0] for q in s), min(q[1] for q in s), max(q[0] for q in s) + 1, max(q[1] for q in s) + 1

def sheet():
    rows = list(frames()); wide = W * len(rows[0][1]); bs = {k: box(s) for k, s in TOYS.items()}
    at, tall = pack({k: (b[2] - b[0], b[3] - b[1]) for k, b in bs.items()}, wide, H * len(rows)); im = Image.new('RGBA', (wide, tall)); size = {}
    for r, (name, fs) in enumerate(rows):
        for c, f in enumerate(fs): im.paste(f, (c * W, r * H))
        b = fs[POSES['walk'] + POSES['run']].getbbox(); size[name] = [b[2] - b[0], PAD[1] + FLOOR + 1 - b[1]]  # sitting: how wide, how tall
    for k, (x0, y0, x1, y1) in bs.items(): im.paste(Px().put(TOYS[k], -x0, -y0).image(x1 - x0, y1 - y0), at[k])
    n, poses = 0, {}
    for k, v in POSES.items(): poses[k] = [n, v]; n += v
    return im, {'floor': FLOOR, 'pets': ORDER, 'poses': poses, 'chute': CHUTE, 'size': im.size, 'cell': [W, H], 'pad': PAD, 'pet': size, 'toys': {k: [*at[k], b[2] - b[0], b[3] - b[1], b[0], b[1]] for k, b in bs.items()}}

if __name__ == '__main__':
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets'); im, info = sheet()
    im.save(os.path.join(out, 'park.png'), optimize=True); json.dump(info, open(os.path.join(out, 'park.json'), 'w', newline=''), separators=(',', ':')); print(im.size, os.path.getsize(os.path.join(out, 'park.png')), info['pet'])
