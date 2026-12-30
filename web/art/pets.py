"""Tessera · the pets in Ask's park, drawn pixel by pixel. `python park.py` puts them and the park's toys on one sheet.

A pet is a head (typed below as half a face, mirrored) on a body put together from round parts, so every pose and every
frame of a walk comes from the same drawing. Each has
its own build: the panda is the biggest, the wolf the tallest dog, the shiba the smallest. They all face right; the park
flips them.
"""
import math
from PIL import Image

W, H, FLOOR, PAD = 68, 56, 39, (10, 13)  # one frame, the row the paws stand on, and the room left of and above zero

def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)

class Px(dict):
    """a drawing: {(x, y): colour}"""
    def ell(s, x0, y0, x1, y1, c, only=None):
        cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2
        for y in range(math.floor(y0), math.ceil(y1) + 1):
            for x in range(math.floor(x0), math.ceil(x1) + 1):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0 and (only is None or s.get((x, y)) in only): s[x, y] = c
        return s
    def rect(s, x0, y0, x1, y1, c, only=None):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if only is None or s.get((x, y)) in only: s[x, y] = c
        return s
    def line(s, pts, r, c):
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(bx - ax, by - ay) * 2))
            for k in range(n + 1): x, y = ax + (bx - ax) * k / n, ay + (by - ay) * k / n; s.ell(x - r, y - r, x + r, y + r, c)
        return s
    def shade(s, light, dark, up=1, low=2, only=None):
        """a lit top edge and a darker underside"""
        for (x, y), c in list(s.items()):
            if only is not None and c not in only: continue
            if any((x, y + k) not in s for k in range(1, low + 1)): s[x, y] = dark
            elif light and any((x, y - k) not in s for k in range(1, up + 1)): s[x, y] = light
        return s
    def line_round(s, c):
        for (x, y) in list(s): 
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q not in s: s[q] = c
        return s
    def put(s, o, dx=0, dy=0):
        for (x, y), c in o.items(): s[x + dx, y + dy] = c
        return s
    def image(s, w=W, h=H):
        im = Image.new('RGBA', (w, h))
        for (x, y), c in s.items():
            if 0 <= x < w and 0 <= y < h: im.putpixel((x, y), rgb(c))
        return im

# ---------- faces: the left half; the last letter is the middle ----------
SHIBA = """
...o......
..oao.....
..oiao....
.oaiaaoooo
.oaaaaaaaa
oaaaaaaaaa
aaaaaaaaaa
aaaawwaaaa
aaaaaaaaaa
aaaaeeeaaa
waaaeeeaww
wwwweeewnn
wwwweeewnn
wpppwwwwwn
wpppwwmwwm
wwwwwwwmmw
.wwwwwwwww
..wwwwwwww
....wwwwww"""
HUSKY = """
..o.......
.oao......
.oiao.....
.oiiao....
.oiiaao...
.oaiaaaooo
.oaaaaaaaa
oaaaaaaaaa
aaaawwwaaa
aaawwwwwaa
aaawEEEwwa
aaawueuwww
waawueuwnn
wwwwwwwwnn
wwwwwwwwwn
wwwwwwmwwm
.wwwwwwmmw
wwwwwwwwww
..wwwwwwww
....wwwwww"""
LAB = """
.....aaaaa
...aaaaaaa
..aaaaaaaa
.ddaaaaaaa
dddaaaaaaa
dddaaaaaaa
dddaaaaaaa
ddddaaaaaa
ddddeeeaaa
ddddeeeaaa
ddddeeeaww
ddddeeewnn
ddddwwwwnn
ddddwwwwwn
.dddwwmwwm
..ddwwwmmm
....wwwwtt
....wwwwtt
.....wwwww"""
WOLF = """
.o........
.oo.......
.oio......
.oiio.....
.oiiao....
.oiiaao...
.oaiaaaooo
.oaaaaaadd
.aaaaaaddd
aaaaaaaadd
aaaawwaaad
aaaawwwaaa
aaaEEEwaaa
waaueuwaaw
wwwueuwwww
.wwwwwwwww
wwwwwwwwnn
.wwwwwwwnn
..wwwwwwwn
...wwwmwwm
....wwwmmw
.....wwwww"""
PANDA = """
..kkkk.......
.kkkkkk......
kkkkkkkkwwwww
kkkkkkwwwwwww
kkkkkwwwwwwww
.kkkwwwwwwwww
..wwwwwwwwwww
.wwwwwwwwwwww
.wwwwwwwwwwww
wwwwwwwwwwwww
wwwwwwkkkwwww
wwwwkkkkkkwww
wwwkkkeeekwww
wwwkkkeeekwww
wwwkkkeeekwnn
wwwkkkkkkwwnn
wpppkkkkwwwwn
wpppwwwwwmwwm
.wppwwwwwwmmw
..wwwwwwwwwww
...wwwwwwwwww
.....wwwwwwww"""
HAMSTER = """
.dd.....
dppd....
dpppaaaa
.dpaaaad
.aaaaaad
aaaaaaad
aaaaaaaa
aaeeeaaa
aaeeeaww
wweeewwn
wppwmwwm
wppwwmmw
.wwwwwww
..wwwwww"""

PETS = {
    # line, main, light, dark, second (belly, muzzle), its shade. Then the build: how long the legs and the body are, how
    # deep the body is, how tall it sits, and how far the head sinks into the neck
    'shiba': dict(head=SHIBA, o='#6E2A14', a='#F2913A', l='#FFB057', d='#D06F22', w='#FFF1DC', v='#EBCDA8', i='#FFC7A0', p='#FFB49A', e='#2A1712', n='#2A1712', m='#6E2A14', tail='curl', socks='w', leg=5, long=24, deep=18, tall=17, neck=8, foot=5, scarf='#E23B3B'),
    'husky': dict(head=HUSKY, o='#23293A', a='#5F6B85', l='#7C89A4', d='#464F67', w='#FBFCFF', v='#CFD7E6', i='#F0B9B4', p='#FBFCFF', e='#1C2433', n='#1C2433', m='#3C455C', u='#49B8F5', tail='plume', socks='w', leg=8, long=28, deep=19, tall=21, neck=7, foot=5),
    'lab': dict(head=LAB, o='#7A4A1E', a='#F6CF86', l='#FFE3A8', d='#DDA653', w='#FFEFCB', v='#E9C887', i='#DDA653', p='#FFC9A8', e='#2E1B10', n='#3A2216', m='#7A4A1E', t='#FF8C8C', tail='otter', socks='a', leg=10, long=32, deep=18, tall=23, neck=6, foot=5, collar='#2F8FE0'),
    'wolf': dict(head=WOLF, o='#2B2A33', a='#8E8C99', l='#AAA8B4', d='#656370', w='#EFECE6', v='#C6C1BC', i='#5A5663', p='#EFECE6', e='#1E1B22', n='#1E1B22', m='#4A4652', u='#FFC03A', tail='bush', socks='w', leg=12, long=29, deep=16, tall=23, neck=6, foot=4),
    'panda': dict(head=PANDA, o='#1F1E26', a='#FBF9F4', l='#FFFFFF', d='#D9D6D3', w='#FBF9F4', v='#D9D6D3', k='#34333E', K='#22212A', i='#34333E', p='#FFC2C2', e='#0E0D12', n='#1F1E26', m='#4A4650', tail='stub', socks='k'),
    'hamster': dict(head=HAMSTER, o='#7B4A2A', a='#EDB070', l='#FFCB8E', d='#C98647', w='#FFF8EC', v='#EBD8BE', p='#FFA9A2', e='#22140E', n='#E8787A', m='#A8674A'),
    'dusty': dict(head=HAMSTER, o='#4A4550', a='#B9B4C0', l='#D3CFD8', d='#8D8797', w='#FFFFFF', v='#DAD7DF', p='#FFB3B8', e='#1C1920', n='#E8787A', m='#77717F'),
}
ORDER = list(PETS)
POSES = {'walk': 6, 'run': 4, 'sit': 2, 'blink': 1, 'happy': 2, 'sleep': 2, 'eat': 2, 'munch': 2, 'roll': 4}

def face(p, eyes='open', line=None):
    """the head with its line round it; (0, 0) is the top left of the face"""
    s, rows = Px(), p['head'].strip('\n').split('\n'); n = len(rows[0])
    ew = []
    for y, row in enumerate(rows):
        for x, ch in enumerate(row + row[::-1]):
            if ch == '.': continue
            c = p.get(ch, p['a']); s[x, y] = c
            if ch in 'eEu': ew.append((x, y)); s[x, y] = p['u' if ch == 'u' else 'e']
            if ch == 'o': s[x, y] = p['a']
    s.shade(None, p['v'], 0, 1, only={p['w']})
    for (x, y), c in list(s.items()):  # light along the top of the head
        if c == p['a'] and (x, y - 1) not in s: s[x, y] = p['l']
    left = [q for q in ew if q[0] < n]; right = [q for q in ew if q[0] >= n]
    for eye in (left, right):
        x0, y0, y1 = min(q[0] for q in eye), min(q[1] for q in eye), max(q[1] for q in eye)
        under = p['k'] if 'k' in p else p['w'] if p['head'] is HUSKY else p['a']
        if eyes == 'open':
            if 'u' not in p: s[x0, y0] = '#FFFFFF'
            if 'k' in p: s[x0 + 1, y0] = '#FFFFFF'; s[x0 + 2, y1] = '#7F7B8A'
        else:
            for q in eye: s[q] = under if q[1] < y1 or 'u' in p or 'k' in p else p['w'] if p['head'] in (SHIBA,) else under
            ink, y = '#FFFFFF' if 'k' in p else p['e'], y1 - 1
            if 'k' in p:  # wide, soft lids, so they read as closed on the dark patches
                d = 1 if eyes == 'shut' else -1; s[x0 - 1, y] = s[x0 + 3, y] = ink
                for i in range(3): s[x0 + i, y + d] = ink
            elif eyes == 'shut': s[x0, y] = s[x0 + 2, y] = ink; s[x0 + 1, y + 1] = ink
            else: s[x0, y] = s[x0 + 2, y] = ink; s[x0 + 1, y - 1] = ink
    return s.line_round(line or p['o']), n * 2, len(rows)

def leg(p, x, top, foot, lift, near=True, wide=4):
    s = Px(); base = p.get('k', p['a']); c = base if near else p.get('K', p['d']); y1 = FLOOR - lift
    n = max(1, y1 - top)
    for y in range(top, y1 + 1):
        k = (y - top) / n; dx = round(foot * k * k)
        for i in range(wide): s[x + i + dx, y] = c
    dx = round(foot); sock = {'w': p['w'] if near else p['v'], 'a': p['l'] if near else p['d'], 'k': c}[p['socks']]
    for y in (y1 - 2, y1 - 1, y1):
        for i in range(wide + (y > y1 - 2)): s[x + i + dx, y] = sock
    return s

def tail(p, x, y, wag):
    s, k = Px(), p['tail']
    if k == 'curl':
        s.line([(x + 3, y + 3), (x - 1, y + 1), (x - 3 + wag, y - 3), (x - 1 + wag, y - 7), (x + 3 + wag, y - 7), (x + 4 + wag, y - 4)], 2.1, p['a']); s.shade(p['l'], p['d'], 1, 1)
        s.line([(x + 1 + wag, y - 3), (x + 3 + wag, y - 4)], 1.2, p['w'])
    elif k == 'plume':  # a full brush, carried over the back
        s.line([(x + 3, y + 4), (x - 2, y + 1), (x - 4 + wag, y - 4)], 2.4, p['a']); s.line([(x - 4 + wag, y - 4), (x - 2 + wag, y - 9)], 3, p['a']); s.shade(p['l'], p['d'], 1, 1); s.line([(x - 1 + wag, y - 10), (x + 2 + wag, y - 12)], 2, p['w'])
    elif k == 'otter': s.line([(x + 4, y + 3), (x, y), (x - 4, y - 4 + wag), (x - 6, y - 8 + wag * 2)], 1.6, p['a']); s.shade(p['l'], p['d'], 1, 1)
    elif k == 'bush':
        s.line([(x + 4, y + 2), (x, y + 2), (x - 4, y + 5 + wag)], 2.2, p['a']); s.line([(x - 3, y + 4 + wag), (x - 6, y + 8 + wag)], 2.9, p['a']); s.shade(p['l'], p['d'], 1, 1); s.ell(x - 9, y + 8 + wag, x - 5, y + 12 + wag, p['d'])
    else: s.ell(x - 2, y, x + 3, y + 5, p['a']); s.shade(p['l'], p['d'], 1, 1)
    return s.line_round(p['o'])

def wear(p, s, x, y, n):
    """the shiba's scarf and the labrador's collar, under the chin; x and y are the head's corner's column and the row below it"""
    if 'scarf' in p:
        for k in range(3): s.rect(x + 3 + k, y - 1 + k, x + n - 4 - k, y - 1 + k, p['scarf'] if k < 2 else '#B42525')
        for k in range(4): s.rect(x + n // 2 - 3 + k, y + 2 + k, x + n // 2 + 2 - k, y + 2 + k, p['scarf'] if k < 2 else '#B42525')
        s[x + n // 2 - 3, y] = s[x + n // 2 + 2, y + 1] = s[x + n // 2 - 1, y + 3] = '#FFFFFF'
    if 'collar' in p: s.rect(x + 4, y, x + n - 5, y + 1, p['collar']); s.put(Px().rect(x + n // 2 - 1, y + 2, x + n // 2, y + 3, '#FFC83D'))

def dog(name, pose, f):
    p, s = PETS[name], Px(); tones = {p['a'], p['l'], p['d']}
    wag = f % 2 if pose in ('sit', 'happy', 'eat', 'blink', 'munch') else [0, 1, 1, 0, -1, -1][f % 6] if pose == 'walk' else 0
    lo, deep, lg = p['long'], p['deep'], p['leg']
    if pose == 'roll': pose = 'run'
    if pose == 'munch': pose = 'sit'
    if pose in ('walk', 'run', 'eat'):
        amp, n = (2 + lg * .12, 6) if pose == 'walk' else (3 + lg * .24, 4) if pose == 'run' else (0, 1)
        t = 2 * math.pi * f / n
        def step(ph): return amp * math.sin(t + ph), (max(0, round((1.4 + lg * .09 if pose == 'walk' else 1.6 + lg * .2) * math.cos(t + ph))) if amp else 0)
        bob = -round(abs(math.sin(t))) if pose == 'walk' else [-1, -3, -2, 0][f % 4] if pose == 'run' else 0
        ph = (0, math.pi, math.pi, 0) if pose == 'walk' else (0, .7, math.pi, math.pi + .7)  # near front, far front, near hind, far hind
        x0 = 21 - lo // 2; x1 = x0 + lo; top = FLOOR - lg - deep + bob; low = top + deep; lt = low - 5
        s.put(leg(p, x1 - 6, lt, *step(ph[1]), near=False, wide=p['foot']).line_round(p['o'])); s.put(leg(p, x0 + 5, lt, *step(ph[3]), near=False, wide=p['foot']).line_round(p['o']))
        s.put(tail(p, x0 + 1, top + 3, wag))
        # a deep chest, narrower hips and a back between them
        b = Px().ell(x1 - 15, top - 1, x1, low, p['a']).ell(x0, top, x0 + 14, low - 1, p['a']).rect(x0 + 6, top + 1, x1 - 7, low - (2 if name == 'wolf' else 0), p['a']); b.shade(p['l'], p['d'], 1, 2, only={p['a']})
        b.ell(x1 - 8, top + 3, x1 + 3, low + 3, p['w'], only=tones); b.ell(x0 + 6, low - 2, x1 - 6, low + 3, p['v'], only=tones)
        if name in ('husky', 'wolf'): b.ell(x0, top - 4, x1 - 4, top + 4, p['d'], only=tones)
        b.line_round(p['o'])
        nl = Px(); nl.put(leg(p, x1 - 10, lt, *step(ph[0]), wide=p['foot'])); nl.put(leg(p, x0 + 1, lt, *step(ph[2]), wide=p['foot']))
        skin = Px(nl); edge = Px(nl).line_round(p['o'])
        for q, c in edge.items():
            if q in skin or q not in b or q[1] > low: b[q] = c
        s.put(b)
        hd, w, h = face(p, 'open' if pose != 'eat' or f == 0 else 'shut'); hx = x1 - 9; hy = top - h + p['neck'] + 3 + (round(math.sin(t)) if pose == 'walk' else 0)
        if pose == 'eat': hy = FLOOR - h - 1 + f
        else: wear(p, s, hx, hy + h, w)
        s.put(hd, hx, hy)
    elif pose in ('sit', 'blink', 'happy'):
        up = 1 if f and pose == 'happy' else 0; T = p['tall']; top = FLOOR - T; wide = 1 if name == 'lab' else 0
        s.put(tail(p, 12, {'curl': 30, 'plume': 29, 'bush': 27, 'otter': 30}[p['tail']], wag))
        b = Px().ell(12 - wide, FLOOR - 14, 27, FLOOR, p['a']).ell(15 - wide, top, 31 + wide, FLOOR - 2, p['a']); b.shade(p['l'], p['d'], 1, 2, only={p['a']})
        b.ell(21, top + 1, 31 + wide, FLOOR - 4, p['w'], only=tones)
        if name in ('husky', 'wolf'): b.ell(9, top - 1, 18, FLOOR - 6, p['d'], only={p['a'], p['l']})
        b.line_round(p['o']); lt = FLOOR - 9
        for x, near in ((28, False), (22, True)): b.put(leg(p, x, lt, 0, 0, near).line_round(p['o']))
        for x in (23, 24, 25, 26, 28, 29, 30, 31):  # the legs run up into the chest
            for y in (lt - 1, lt): b[x - (x < 27), y] = p['w']
        b.put(Px().ell(13 - wide, FLOOR - 4, 20, FLOOR, p['w'] if p['socks'] == 'w' else p['l']).line_round(p['o'])); s.put(b)
        hd, w, h = face(p, {'sit': 'open', 'blink': 'shut', 'happy': 'smile'}[pose]); hx, hy = 26 - w // 2, top - h + p['neck'] - up + (1 if pose == 'sit' and f else 0)
        wear(p, s, hx, hy + h, w); s.put(hd, hx, hy)
    else:
        x0 = 20 - lo // 2 - 3; top = FLOOR - deep + 1 - f
        b = Px().ell(x0, top, x0 + lo + 3, FLOOR, p['a']); b.shade(p['l'], p['d'], 1, 2, only={p['a']})
        if name in ('husky', 'wolf'): b.ell(x0, top - 4, x0 + lo - 3, top + 5, p['d'], only={p['a'], p['l']})
        s.put(b.line_round(p['o']))
        hd, w, h = face(p, 'shut'); hx = x0 + lo - 6; s.put(hd, hx, FLOOR - h + 1)
        s.put(Px().ell(hx - 7, FLOOR - 3, hx + 1, FLOOR, p['w'] if p['socks'] == 'w' else p['l']).line_round(p['o']))
        tl = Px().line([(x0 + 2, FLOOR - 5), (x0 + 4, FLOOR - 2), (x0 + 10, FLOOR - 2)], 2.1, p['a']); tl.shade(p['l'], p['d'], 1, 1); tl.ell(x0 + 8, FLOOR - 4, x0 + 12, FLOOR, p['w'] if p['tail'] in ('curl', 'plume') else p['d'] if p['tail'] == 'bush' else p['a']); s.put(tl.line_round(p['o']))
    return s

def panda(name, pose, f):
    """the biggest of them: a round belly, a large head and short thick legs"""
    p, s = PETS[name], Px(); k, K, o, tones = p['k'], p['K'], p['o'], {p['a'], p['l'], p['d']}; pad = '#77727F'
    fur = lambda b: b.shade(p['l'], p['d'], 1, 3, only={p['a']})
    def paw(x, y, c=k, rx=4, ry=4): return Px().ell(x - rx, y - ry, x + rx, y + ry, c).line_round(o)
    if pose in ('walk', 'run', 'eat'):
        n = {'walk': 6, 'run': 4}.get(pose, 1); t = 2 * math.pi * f / n; go = pose != 'eat'; amp = {'walk': 2.4, 'run': 4}.get(pose, 0)
        bob = -round(abs(math.sin(t)) * (1 if pose == 'walk' else 2)) if go else 0; ph = (0, math.pi, math.pi, 0) if pose == 'walk' else (0, .7, math.pi, math.pi + .7)
        step = lambda a: (amp * math.sin(t + a), max(0, round((2 if pose == 'walk' else 3) * math.cos(t + a))) if go else 0)
        s.put(leg(p, 28, 28, *step(ph[1]), near=False, wide=7).line_round(o)); s.put(leg(p, 10, 28, *step(ph[3]), near=False, wide=7).line_round(o))
        s.put(Px().ell(-1, 14 + bob, 5, 20 + bob, p['a']).shade(p['l'], p['d'], 1, 1).line_round(o))
        b = Px().ell(1, 7 + bob, 38, 36 + bob, p['a']); fur(b); b.ell(22, 0 + bob, 46, 40 + bob, k, only=tones); b.line_round(o)
        nl = Px(); nl.put(leg(p, 24, 29, *step(ph[0]), wide=8)); nl.put(leg(p, 5, 30, *step(ph[2]), wide=8)); skin = Px(nl)
        for q, c in Px(nl).line_round(o).items():
            if q in skin or q not in b or q[1] > 35 + bob: b[q] = c
        s.put(b); hd, w, h = face(p, 'open' if pose != 'eat' or f == 0 else 'shut'); s.put(hd, 21, (15 + f if pose == 'eat' else 3 + bob + (round(math.sin(t)) if pose == 'walk' else 0)))
    elif pose in ('sit', 'blink', 'happy', 'munch'):
        up = f if pose == 'happy' else 0; eat = pose == 'munch'
        b = Px().ell(6, 9, 41, FLOOR, p['a']); fur(b); b.ell(4, -4, 43, 20, k, only=tones); s.put(b.line_round(o))
        for x in (9, 38): s.put(paw(x, FLOOR - 4, k, 6, 5)); s.put(Px().ell(x - 2, FLOOR - 5, x + 2, FLOOR - 2, pad)); [s.__setitem__((x + d, FLOOR - 7), pad) for d in (-3, 0, 3)]
        hd, w, h = face(p, {'sit': 'open', 'blink': 'shut', 'happy': 'smile', 'munch': 'open'}[pose]); s.put(hd, 11, -4 - up + (f if pose in ('sit', 'munch') else 0))
        if eat:
            s.put(Px().line([(17, 31 - f), (35, 15 - f)], 1.2, '#7CC24A').line_round('#2F6B34'))
            for q in ((21, 27), (26, 23), (31, 19)): s[q[0], q[1] - f] = '#D3EE9A'
            s.put(Px().ell(33, 9 - f, 41, 13 - f, '#8CCB5E').line_round('#2F6B34')); s.put(Px().ell(36, 15 - f, 42, 18 - f, '#8CCB5E').line_round('#2F6B34'))
        for x, d in ((9, 1), (38, -1)): s.put(Px().line([(x, 19), (x + d * (8 if eat else 2), (25 - f) if eat else 27 - up * 10)], 3.4, k).line_round(o))
    elif pose == 'sleep':  # flat on its belly
        b = Px().ell(-4, 16 - f, 32, FLOOR + 2, p['a']); [b.pop(q) for q in list(b) if q[1] > FLOOR]; fur(b); b.ell(20, 8, 44, 48, k, only=tones); s.put(b.line_round(o))
        s.put(paw(1, FLOOR - 3, k, 5, 3)); hd, w, h = face(p, 'shut'); s.put(hd, 20, FLOOR - h + 1); s.put(paw(20, FLOOR - 3, k, 5, 3))
    else:  # a ball, a quarter turn further each time
        b = Px().ell(0, 0, 33, 33, p['a']); fur(b); b.ell(-4, -10, 37, 13, k, only=tones); b.line_round(o); hd, w, h = face(p, 'smile'); b.put(hd, 4, -1)
        for x in (6, 27): b.put(paw(x, 29, k, 5, 4)); b.put(Px().ell(x - 2, 28, x + 2, 31, pad))
        for x in (3, 30): b.put(paw(x, 20, k, 3, 4))
        for (x, y), c in b.items():
            for _ in range(f): x, y = 33 - y, x
            s[x + 6, y + FLOOR - 33] = c
    return s

def hamster(name, pose, f):
    p, s = PETS[name], Px(); pink, coat = p['p'], {p['a'], p['l'], p['d']}
    if pose in ('walk', 'run', 'eat', 'sleep'):
        n = {'walk': 6, 'run': 4}.get(pose, 2); t = 2 * math.pi * f / n; go = pose in ('walk', 'run')
        bob = -round(abs(math.sin(t))) if go else 0; low = 3 - f if pose == 'sleep' else 0
        s.put(Px().ell(8, 32 + bob, 11, 35 + bob, pink).line_round(p['o']))
        b = Px().ell(10, 20 + bob + low, 35, FLOOR - 1, p['a']); b.shade(p['l'], p['d'], 1, 2, only={p['a']}); b.ell(15, 33, 36, 44, p['w'], only=coat)
        b.ell(12, 18 + bob + low, 26, 23 + bob + low, p['d'], only=coat); s.put(b.line_round(p['o']))
        for i, x in enumerate((15, 26)):
            dx = round((2.4 if pose == 'walk' else 3.4) * math.sin(t + i * math.pi)) if go else 0
            if pose != 'sleep': s.put(Px().rect(x + dx, FLOOR - 1, x + 3 + dx, FLOOR, pink).line_round(p['o']))
        hd, w, h = face(p, 'open' if pose != 'sleep' and not (pose == 'eat' and f) else 'shut', p['d']); s.put(hd, 22, 19 + bob + {'sleep': 5, 'eat': 3 + f}.get(pose, 0))
    else:
        pose = 'sit' if pose in ('munch', 'roll') else pose; f %= 2; up = f if pose != 'blink' else 0; lift = up if pose == 'happy' else 0
        b = Px().ell(12, 16, 35, FLOOR, p['a']); b.shade(p['l'], p['d'], 1, 2, only={p['a']}); b.ell(16, 25, 31, FLOOR + 2, p['w'], only=coat); s.put(b.line_round(p['o']))
        for x in (15, 28): s.put(Px().rect(x, FLOOR - 1, x + 4, FLOOR, pink).line_round(p['o']))
        hd, w, h = face(p, {'sit': 'open', 'blink': 'shut', 'happy': 'smile'}[pose], p['d']); s.put(hd, 16, 12 - lift)
        y = 29 - (lift * 3 or up)
        for x in (18, 27): s.put(Px().rect(x + (0 if pose == 'happy' else 1 if x == 18 else -1), y, x + 2 + (0 if pose == 'happy' else 1 if x == 18 else -1), y + 1, pink).line_round(p['d']))
        if pose != 'happy':  # a sunflower seed
            ink = '#3B3530'; s.put(Px().ell(22, y - 2, 25, y + 4, ink)); s[23, y - 1] = s[24, y + 1] = s[23, y] = s[24, y + 2] = '#F4EBDD'
    return s

def edge(name, s):
    """the outside line is always the dark one"""
    p = PETS[name]
    for (x, y), c in list(s.items()):
        if c == p['d'] and any(q not in s for q in ((x + 1, y), (x - 1, y), (x, y - 1), (x, y + 1))): s[x, y] = p['o']
    return s

DRAW = {'panda': panda, 'hamster': hamster, 'dusty': hamster}

def frames():
    for name in ORDER:
        yield name, [Px().put(edge(name, DRAW.get(name, dog)(name, pose, f)), *PAD).image() for pose, n in POSES.items() for f in range(n)]

if __name__ == '__main__':
    import sys
    rows = list(frames()); n = len(rows[0][1]); sheet = Image.new('RGBA', (W * n, H * len(rows)), '#A8D67A')
    for y, (_, fs) in enumerate(rows):
        for x, im in enumerate(fs): sheet.alpha_composite(im, (x * W, y * H))
    out = sys.argv[1]; pick = [0, 2, 7, 10, 14, 15, 17, 19, 21]
    big = Image.new('RGBA', (W * len(pick), H * len(rows)))
    for i, k in enumerate(pick): big.paste(sheet.crop((k * W, 0, k * W + W, sheet.height)), (i * W, 0))
    big.resize((big.width * 3, big.height * 3), 0).save(out)
