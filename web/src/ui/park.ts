// Tessera · the pet park beside the chat, on one canvas. Seven pets always find something to do: the slide, the swing, the
// wheel, the zip line, the tunnel, the ball pit, a ball, a nap. Each one follows a small script (a generator that gets
// the time passed at every step). The pixel drawings (assets/park.png) are made by web/art/park.py. Lengths are in the
// drawings' own pixels.
import info from '../assets/park.json';
import png from '../assets/park.png';

type Pose = keyof typeof info.poses;
type Act = Generator<void, void, number>;
type Box = [number, number, number, number, number, number]; // on the sheet: x, y, w, h; then where its corner sits from the toy's own zero
type Seat = { ox: number; base: number; oy: number; by: Pet[]; room: number; v: number }; // a toy in its place; v is how far it has turned, swung or slid
interface Pet { name: string; dog: boolean; small: boolean; wide: number; tall: number; x: number; y: number; z: number; face: number; pose: Pose; t: number; act: Act; busy: boolean; clip: number | null; did: string }
interface Bit { kind: 'heart' | 'z' | 'dot'; x: number; y: number; vx: number; vy: number; g: number; t: number; life: number; c: string }

const FPS: Record<Pose, number> = { walk: 10, run: 13, sit: 1.6, blink: 1, happy: 5, sleep: 0.7, eat: 3.5, munch: 3, roll: 9 };
const FOOT = info.floor + 1, MID = 23, CONFETTI = ['#FF5A1F', '#FFC800', '#2FB2EA', '#FF4F96', '#7B61FF', '#8CCB5E'];
const BASE: Record<string, number> = { slide: 62, swing: 75, wheel: 58, tower: 79, post: 63, tunnel: 34, pit: 29, bed: 18, bed1: 18, bowl: 10, bowl1: 10, bamboo: 57, house: 48, tree: 87, blossom: 87, bush: 21, berry: 21, stone: 9 };
// what a pet has to walk round: from, to, and how deep it stands
const SOLID: Record<string, [number, number, number]> = { slide: [4, 74, 9], swing: [0, 74, 5], wheel: [8, 40, 8], tower: [2, 40, 6], post: [2, 10, 4], tunnel: [0, 50, 15], pit: [0, 60, 20], bed: [2, 43, 12], bed1: [2, 43, 12], bowl: [1, 16, 5], bowl1: [1, 16, 5], bamboo: [2, 24, 6], house: [2, 46, 14] };
/** how fast each one goes */
const PACE: Record<string, number> = { shiba: 0.95, husky: 1.1, lab: 1.05, wolf: 1.25, panda: 0.62, hamster: 0.72, dusty: 0.68 };
const rnd = (a: number, b: number) => a + Math.random() * (b - a), pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)], ease = (t: number) => t * t * (3 - 2 * t), mid = (a: number, b: number, t: number) => a + (b - a) * t;

const INK = '#4A2B2A', SWING = { x: 37, y: 5, rope: 55 };
let sheet: Promise<HTMLImageElement> | null = null;
/** fetches the drawings; asked for early, so the park is there when the first question is asked */
export const readyPark = () => sheet ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { sheet = null; no(new Error('no park')); }; i.src = png; });

export class Park {
  private g: CanvasRenderingContext2D; private s = 3; private dpr = 1; private w = 0; private h = 0;
  private img: HTMLImageElement | null = null; private land: HTMLCanvasElement | null = null;
  private top = 0; private toys: Record<string, Seat> = {}; private flowers: [string, number, number][] = [];
  private pets: Pet[] = []; private bits: Bit[] = []; private ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0 };
  private cursor: { x: number; y: number; at: number } | null = null; private flies = [0, 1, 2].map(k => ({ k, t: rnd(0, 60) }));
  private raf = 0; private last = 0; private gone = false;

  constructor(private canvas: HTMLCanvasElement, private still: boolean) {
    this.g = canvas.getContext('2d')!;
    this.size();
    readyPark().then(img => { if (this.gone) return; this.img = img; if (still) this.draw(); else { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } }, () => { /* the chat works without it */ });
  }
  destroy() { this.gone = true; cancelAnimationFrame(this.raf); }

  // ---------- laying it out ----------
  size() {
    const dpr = this.dpr = devicePixelRatio || 1, W = Math.round(this.canvas.clientWidth * dpr), H = Math.round(this.canvas.clientHeight * dpr); if (!W || !H) return;
    this.canvas.width = W; this.canvas.height = H;
    this.s = Math.max(2, Math.round(Math.min(W / 290, H / 226))); this.w = W / this.s; this.h = H / this.s;
    this.place(); this.land = this.ground(); if (this.still) this.draw();
  }
  private place() {
    const { w, h } = this, big = w >= 236 && h >= 190, top = this.top = Math.round(big ? Math.max(86, h * 0.36) : h * 0.4), deep = h - 16 - top, at = (f: number) => Math.round(top + deep * f), old = this.toys;
    this.toys = {};
    const put = (name: string, x: number, base: number, room = 1) => { this.toys[name] = { ox: Math.round(x), base, oy: base - BASE[name], by: [], room, v: old[name]?.v || 0 }; };
    if (big) {
      put('tree', w * 0.2, at(0.05)); put('blossom', w * 0.56, at(0.04)); put('house', w * 0.4, at(0.12));
      put('tower', 6, at(0.13)); put('post', w - 20, at(0.13));
      put('swing', w * 0.65, at(0.44)); put('slide', w * 0.05, at(0.56)); put('wheel', w * 0.45, at(0.46));
      put('bamboo', w - 34, at(0.64)); put('pit', w * 0.63, at(0.8), 2); put('tunnel', w * 0.36, at(0.76));
      put('bed', w * 0.06, at(0.84)); put('bed1', w * 0.42, at(0.95)); put('bowl', w * 0.27, at(0.93)); put('bowl1', w * 0.86, at(0.95));
      put('bush', w - 46, at(0.03)); put('berry', 5, at(0.02) + 2); put('stone', w * 0.3, at(0.2));
    } else {
      put('tree', w * 0.36, at(0.06)); put('slide', w * 0.03, at(0.5)); put('swing', w - 78, at(0.4)); put('pit', w - 66, at(0.86), 2); put('bed', w * 0.05, at(0.9)); put('bowl', w * 0.42, at(0.94));
      if (w > 190) put('wheel', w * 0.45, at(0.44));
    }
    this.flowers = Array.from({ length: big ? 16 : 7 }, (_, i) => [`flower${i % 4}`, 10 + ((i * 97) % 89) / 89 * (w - 26), at(0.1 + ((i * 53) % 83) / 83 * 0.88)] as [string, number, number]).filter(f => !Object.keys(this.toys).some(n => { const s = this.solid(n), y = this.toys[n].base; return s && f[1] > s[0] - 4 && f[1] < s[1] && f[2] > y - 24 && f[2] < y + 12; }));
    if (!this.pets.length) {
      this.ball = { ...this.ball, x: w * 0.33, y: at(0.36) };
      this.pets = info.pets.map((name, i) => {
        const small = name === 'hamster' || name === 'dusty', [x, y] = this.spot(), [wide, tall] = info.pet[name as keyof typeof info.pet];
        const p: Pet = { name, small, wide, tall, dog: !small && name !== 'panda', x, y, z: 0, face: i % 2 ? 1 : -1, pose: this.still && i % 3 === 1 ? 'sleep' : 'sit', t: rnd(0, 3), busy: false, clip: null, did: '', act: null! };
        p.act = this.arrive(p, i); if (!this.still) p.z = 400; return p;
      });
    } else for (const p of this.pets) { // the window changed: everyone starts something new
      p.act.return(); Object.assign(p, { z: 0, busy: false, clip: null, x: Math.min(p.x, w - 18), y: Math.max(this.top + 6, Math.min(p.y, h - 18)) }); if (this.inside(p.x, p.y)) [p.x, p.y] = this.spot(); p.act = this.rest(p, 0.3);
    }
    this.ball.x = Math.min(this.ball.x, w - 14); this.ball.y = Math.max(top + 8, Math.min(this.ball.y, h - 20));
  }
  private solid(name: string): [number, number, number, number] | null { const t = this.toys[name], s = SOLID[name]; return t && s ? [t.ox + s[0] - 6, t.ox + s[1] + 6, t.base - s[2] - 1, t.base + 2] : null; }
  private inside(x: number, y: number) { for (const n in this.toys) { const s = this.solid(n); if (s && x > s[0] && x < s[1] && y > s[2] && y < s[3]) return s; } return null; }
  /** somewhere on the grass with nothing on it */
  private spot(): [number, number] { let x = 0, y = 0; for (let i = 0; i < 30; i++) { x = rnd(20, this.w - 20); y = rnd(this.top + 10, this.h - 20); if (!this.inside(x, y) && this.pets.every(p => Math.hypot(p.x - x, (p.y - y) * 2) > 26)) break; } return [x, y]; }

  // ---------- the pets' scripts ----------
  private pose(p: Pet, pose: Pose) { if (p.pose !== pose) { p.pose = pose; p.t = 0; } }
  private *wait(s: number): Act { while (s > 0) s -= yield; }
  private *go(p: Pet, x: number, y: number, run = false, near = 1.5): Act {
    const v = (run ? 66 : 29) * PACE[p.name]; let side = 0, over = 14;
    while (over > 0) {
      const dt: number = yield, dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); over -= dt;
      if (d < near + v * dt) { if (near < 3) { p.x = x; p.y = y; } break; }
      this.pose(p, run ? 'run' : 'walk'); if (Math.abs(dx) > 2) p.face = Math.sign(dx);
      let nx = p.x + dx / d * v * dt, ny = p.y + dy / d * v * dt * 0.85;
      const s = this.inside(p.x, p.y) ? null : this.inside(nx, ny);
      if (s) { // something's in the way: along its edge until it's clear
        if (p.x > s[0] && p.x < s[1]) { side ||= x < s[0] ? -1 : x > s[1] ? 1 : p.x - s[0] < s[1] - p.x ? -1 : 1; if ((side < 0 && s[0] < 19) || (side > 0 && s[1] > this.w - 19)) side = -side; nx = p.x + side * v * dt; ny = p.y; p.face = side; }
        else { side ||= y < s[2] ? -1 : y > s[3] ? 1 : p.y - s[2] < s[3] - p.y && s[2] > this.top + 5 ? -1 : 1; if (side > 0 && s[3] > this.h - 16) side = -1; nx = p.x; ny = p.y + side * v * dt * 0.85; }
      } else side = 0;
      p.x = Math.max(18, Math.min(this.w - 18, nx)); p.y = Math.max(this.top + 4, Math.min(this.h - 16, ny));
    }
  }
  private *hop(p: Pet, x: number, y: number, z: number, s = 0.42, high = 12): Act {
    const a = [p.x, p.y, p.z]; if (Math.abs(x - p.x) > 2) p.face = Math.sign(x - p.x);
    for (let t = 0; t < 1;) { t = Math.min(1, t + (yield) / s); p.x = mid(a[0], x, t); p.y = mid(a[1], y, t); p.z = mid(a[2], z, t) + Math.sin(Math.PI * t) * high; }
  }
  private *joy(p: Pet, n = 2): Act { this.pose(p, 'happy'); for (let i = 0; i < n; i++) yield* this.hop(p, p.x, p.y, p.z, 0.3, 7); yield* this.wait(0.25); }
  private *rest(p: Pet, s = rnd(1, 2.6)): Act { this.pose(p, 'sit'); yield* this.wait(s); }
  private *arrive(p: Pet, i: number): Act { // they drop in one after the other
    yield* this.wait(0.25 + i * 0.13); p.z = this.h; this.pose(p, 'happy');
    for (let v = 0; p.z > 0;) { const dt = yield; v += 900 * dt; p.z = Math.max(0, p.z - v * dt); }
    yield* this.hop(p, p.x, p.y, 0, 0.32, 9);
  }
  /** uses a toy, and always gives it back, even when called away */
  private *on(p: Pet, name: string, script: (t: Seat) => Act): Act {
    const t = this.toys[name]; t.by.push(p);
    try { yield* script(t); } finally { t.by = t.by.filter(q => q !== p); p.busy = false; p.clip = null; }
  }
  private at(p: Pet, t: Seat, x: number, y: number) { p.x = t.ox + x; p.y = t.base + 0.2; p.z = t.base - (t.oy + y); }

  private *slide(p: Pet): Act {
    yield* this.on(p, 'slide', function* (this: Park, t: Seat): Act {
      const line = info.chute as [number, number][], long = [0]; line.forEach((q, i) => { if (i) long.push(long[i - 1] + Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1])); });
      for (let again = Math.random() < 0.45 ? 2 : 1; again; again--) {
        yield* this.go(p, t.ox + 15, t.base + 4, again === 1 && p.did === 'slide'); p.did = 'slide'; p.busy = true; p.face = 1; this.pose(p, 'walk');
        for (let u = 0; u < 1;) { u = Math.min(1, u + (yield) / 1.05); this.at(p, t, 16, mid(62, 17, u)); }
        yield* this.hop(p, t.ox + 22, p.y, p.z, 0.22, 4); this.pose(p, 'happy'); yield* this.wait(0.3);
        const end = long[long.length - 1];
        for (let d = 0, v = 18; d < end;) {
          const dt = yield; v += 95 * dt; d = Math.min(end, d + v * dt); const i = Math.max(1, long.findIndex(l => l >= d)), u = (d - long[i - 1]) / (long[i] - long[i - 1]), a = line[i - 1], b = line[i];
          this.at(p, t, mid(a[0], b[0], u), mid(a[1], b[1], u));
        }
        yield* this.hop(p, t.ox + 92, t.base + 5, 0, 0.36, 9); p.busy = false; yield* this.joy(p, 1);
      }
    }.bind(this));
  }
  private *swing(p: Pet): Act {
    yield* this.on(p, 'swing', function* (this: Park, t: Seat): Act {
      yield* this.go(p, t.ox + SWING.x, t.base + 5); p.busy = true; this.pose(p, 'sit'); yield* this.hop(p, t.ox + SWING.x + Math.sin(t.v) * SWING.rope, t.base + 0.2, 75 - SWING.y - SWING.rope, 0.36, 8);
      for (let s = 0, long = rnd(6, 10); s < long;) { s += yield; t.v = 0.33 * Math.min(1, s / 2, (long - s) / 1.6 + 0.1) * Math.sin(s * 2.7); this.at(p, t, SWING.x + Math.sin(t.v) * SWING.rope, SWING.y + Math.cos(t.v) * SWING.rope); this.pose(p, s > 1.6 && s < long - 1.6 ? 'happy' : 'sit'); }
      yield* this.hop(p, t.ox + SWING.x + p.face * 6, t.base + 7, 0, 0.36, 8);
    }.bind(this));
  }
  private *wheel(p: Pet): Act {
    yield* this.on(p, 'wheel', function* (this: Park, t: Seat): Act {
      yield* this.go(p, t.ox + 24, t.base + 4); p.busy = true; yield* this.hop(p, t.ox + 23, t.base + 0.2, 13, 0.34, 6); p.face = pick([1, -1]);
      for (let s = 0, long = rnd(6, 11); s < long;) { const dt = yield; s += dt; const v = Math.min(1, s, (long - s) + 0.2); t.v -= p.face * v * dt * 26; this.at(p, t, 24, 45); this.pose(p, v > 0.6 ? 'run' : 'walk'); }
      yield* this.hop(p, t.ox + 24 + p.face * 26, t.base + 5, 0, 0.36, 8);
    }.bind(this));
    yield* this.joy(p, 1);
  }
  /** where the zip line's pulley is, u of the way across */
  private rope(u: number): [number, number] { const a = this.toys.tower, b = this.toys.post; return [mid(a.ox + 36, b.ox + 6, u), mid(a.oy + 5, b.oy + 4, u) + Math.sin(Math.PI * u) * 7]; }
  private *zip(p: Pet): Act {
    yield* this.on(p, 'tower', function* (this: Park, t: Seat): Act {
      yield* this.go(p, t.ox + 20, t.base + 4); p.busy = true; p.face = 1; this.pose(p, 'walk');
      for (let u = 0; u < 1;) { u = Math.min(1, u + (yield) / 1.15); this.at(p, t, 20, mid(79, 46, u)); }
      this.pose(p, 'sit'); while (t.v > 0.12) yield; yield* this.wait(0.35);
      const seat = () => { const [x, y] = this.rope(t.v); return [x, t.base - (y + 44)]; }, [sx, sz] = seat(); yield* this.hop(p, sx, t.base + 0.2, sz, 0.4, 9); this.pose(p, 'happy');
      for (let s = 0; s < 1;) { s = Math.min(1, s + (yield) / 3.6); t.v = mid(0.11, 0.93, ease(s)); const [x, z] = seat(); p.x = x; p.z = z; }
      yield* this.hop(p, p.x - 8, t.base + 12, 0, 0.5, 6);
    }.bind(this));
    yield* this.joy(p, 1);
  }
  private *tunnel(p: Pet): Act {
    yield* this.on(p, 'tunnel', function* (this: Park, t: Seat): Act {
      yield* this.go(p, t.ox - 18, t.base + 3); p.busy = true; p.face = 1; p.y = t.base + 0.2; p.clip = t.ox + 7; this.pose(p, 'walk');
      for (let x = t.ox - 18; x < t.ox + 30;) { x += (yield) * 30; p.x = x; }
      p.clip = -1e3; yield* this.wait(rnd(0.3, 1.1)); p.clip = null; p.y = t.base - 5;
      for (let x = t.ox + 28; x < t.ox + 68;) { x += (yield) * 44; p.x = x; this.pose(p, 'run'); }
    }.bind(this));
    yield* this.joy(p, 1);
  }
  private *pit(p: Pet): Act {
    yield* this.on(p, 'pit', function* (this: Park, t: Seat): Act {
      const x = t.by[0] === p ? 18 : 42; yield* this.go(p, t.ox + x, t.base + 5); p.busy = true; this.pose(p, 'happy'); yield* this.hop(p, t.ox + x, t.base - 6, -1, 0.46, 20);
      for (let n = Math.round(rnd(5, 9)); n; n--) {
        for (let i = 0; i < 4; i++) this.bits.push({ kind: 'dot', x: p.x + rnd(-9, 9), y: p.y - 6, vx: rnd(-34, 34), vy: rnd(-86, -44), g: 210, t: 0, life: 0.7, c: pick(CONFETTI) });
        if (n % 3 === 0) p.face = -p.face; yield* this.hop(p, p.x, p.y, -1, 0.42, rnd(6, 13)); yield* this.wait(rnd(0, 0.25));
      }
      yield* this.hop(p, t.ox + x, t.base + 6, 0, 0.44, 18);
    }.bind(this));
  }
  private *nap(p: Pet, bed: string): Act {
    yield* this.on(p, bed, function* (this: Park, t: Seat): Act {
      yield* this.go(p, t.ox + 22, t.base + 4); yield* this.hop(p, t.ox + 23, t.base + 0.2, 6, 0.36, 8); p.busy = true; this.pose(p, 'sit'); yield* this.wait(0.8); this.pose(p, 'sleep');
      for (let s = rnd(7, 12), z = 0; s > 0;) { const dt = yield; s -= dt; z -= dt; if (z < 0) { z = 1.3; this.bits.push({ kind: 'z', x: p.x + p.face * 14, y: p.y - p.z - 16, vx: p.face * 4, vy: -9, g: 0, t: 0, life: 1.9, c: '' }); } }
      this.pose(p, 'sit'); yield* this.wait(0.7); yield* this.hop(p, t.ox + 23 + p.face * 8, t.base + 7, 0, 0.34, 7);
    }.bind(this));
  }
  private *eat(p: Pet, bowl: string): Act {
    yield* this.on(p, bowl, function* (this: Park, t: Seat): Act { const side = t.ox < 40 ? 1 : t.ox > this.w - 50 ? -1 : pick([1, -1]); yield* this.go(p, t.ox + 9 + side * (p.small ? 15 : p.name === 'panda' ? 30 : 22), t.base - 0.5); p.face = -side; this.pose(p, 'eat'); yield* this.wait(rnd(2.5, 4.5)); this.heart(p); yield* this.rest(p, 0.8); }.bind(this));
  }
  private *munch(p: Pet): Act {
    yield* this.on(p, 'bamboo', function* (this: Park, t: Seat): Act { yield* this.go(p, t.ox - 19, t.base + 3); p.face = 1; this.pose(p, 'munch'); yield* this.wait(rnd(5, 9)); this.heart(p); }.bind(this));
  }
  private *roll(p: Pet): Act { // the panda goes head over heels, then sits up
    for (let n = 2; n; n--) {
      const [x] = this.spot(), to = Math.sign(x - p.x || 1) * Math.min(90, Math.abs(x - p.x)), long = Math.abs(to) / 46; p.face = Math.sign(to); this.pose(p, 'roll');
      for (let s = 0; s < long;) { const dt = yield; s += dt; const nx = p.x + p.face * 46 * dt; if (this.inside(nx, p.y) || nx < 28 || nx > this.w - 28) break; p.x = nx; }
      this.pose(p, 'sit'); yield* this.wait(0.5);
    }
    this.heart(p); yield* this.joy(p, 1);
  }
  private *stroll(p: Pet, run = false): Act { const [x, y] = this.spot(); yield* this.go(p, x, y, run); }
  private *tag(p: Pet, q: Pet): Act { // one runs, the other tries to catch it
    for (let s = rnd(3.5, 6); s > 0;) { const g = this.go(p, q.x - q.face * 6, q.y + 1, true, 9); for (let k = 0; k < 14 && s > 0; k++) { const dt = yield; s -= dt; if (g.next(dt).done) break; } if (Math.hypot(p.x - q.x, p.y - q.y) < 11) break; }
    if (Math.hypot(p.x - q.x, p.y - q.y) < 24) this.heart(q); yield* this.joy(p, 2);
  }
  private *flee(p: Pet): Act { for (let i = 0; i < 3; i++) yield* this.stroll(p, true); yield* this.joy(p, 1); }
  private *fetch(p: Pet, times = 3): Act {
    const b = this.ball;
    for (let s = 9; s > 0 && times > 0;) {
      const g = this.go(p, b.x - Math.sign(b.x - p.x || 1) * 9, b.y + 0.5, true, 5); for (let k = 0; k < 9 && s > 0; k++) { const dt = yield; s -= dt; if (g.next(dt).done) break; }
      if (Math.hypot(b.x - p.x, b.y - p.y) < 15 && b.z < 12) { // got it: off it goes again
        times--; const a = rnd(0, 6.28), v = rnd(50, 95); b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v * 0.6; b.vz = rnd(70, 120); if (b.x < 40) b.vx = Math.abs(b.vx); if (b.x > this.w - 40) b.vx = -Math.abs(b.vx);
        this.pose(p, 'happy'); yield* this.hop(p, p.x, p.y, 0, 0.3, 8);
      }
    }
    this.heart(p); yield* this.joy(p, 1);
  }
  private *visit(p: Pet): Act { // the cursor is on the grass: come and see
    const c = this.cursor; if (!c) return;
    yield* this.go(p, Math.max(16, Math.min(this.w - 16, c.x - Math.sign(c.x - p.x || 1) * 16)), Math.max(this.top + 8, Math.min(this.h - 18, c.y + 8)), true); this.heart(p); yield* this.joy(p, 1); yield* this.rest(p, 1.6);
  }

  private heart(p: Pet) { this.bits.push({ kind: 'heart', x: p.x + p.face * 8 - 3, y: p.y - p.z - p.tall - 7, vx: rnd(-4, 4), vy: -17, g: 0, t: 0, life: 1.2, c: '' }); }
  private calm(kinds: Pose[]) { return this.pets.filter(p => kinds.includes(p.pose)).length; }
  /** what to do next: whatever is free, and not the same thing twice */
  private next(p: Pet): Act {
    const free = (n: string) => { const t = this.toys[n]; return !!t && t.by.length < t.room; }, all: [string, number, () => Act][] = [];
    const can = (name: string, weight: number, act: () => Act, ok = true) => { if (ok && weight > 0) all.push([name, name === p.did ? weight * 0.1 : weight, act]); };
    const mates = this.pets.filter(q => q !== p && !q.busy && q.dog && ['sit', 'walk', 'happy'].includes(q.pose)), lone = !this.pets.some(q => q.did === 'visit' && q !== p), c = this.cursor;
    can('slide', 6, () => this.slide(p), free('slide')); can('swing', 6, () => this.swing(p), free('swing')); can('wheel', 9, () => this.wheel(p), p.small && free('wheel')); can('zip', 6, () => this.zip(p), free('tower'));
    can('tunnel', 3.5, () => this.tunnel(p), (p.small || p.name === 'shiba') && free('tunnel')); can('pit', 4, () => this.pit(p), free('pit')); can('roll', 6, () => this.roll(p), p.name === 'panda'); can('munch', 7, () => this.munch(p), p.name === 'panda' && free('bamboo'));
    const bed = ['bed', 'bed1'].find(free), bowl = ['bowl', 'bowl1'].find(free);
    can('nap', 1.6, () => this.nap(p, bed!), !!bed && !this.calm(['sleep'])); can('eat', 2, () => this.eat(p, bowl!), !!bowl && !this.calm(['eat']));
    can('fetch', 3, () => this.fetch(p), p.dog && !this.pets.some(q => q.did === 'fetch' && q !== p)); can('tag', 2.5, () => { const q = pick(mates); q.act.return(); q.did = 'flee'; q.act = this.flee(q); return this.tag(p, q); }, p.dog && mates.length > 0);
    can('visit', 8, () => this.visit(p), !!c && performance.now() - c.at < 5000 && lone && this.onGrass(c.x, c.y)); can('rest', 1, () => this.rest(p), this.calm(['sit', 'sleep']) < 3); can('stroll', 1.6, () => this.stroll(p));
    let r = Math.random() * all.reduce((n, a) => n + a[1], 0); const got = all.find(a => (r -= a[1]) <= 0) || all[all.length - 1];
    p.did = got[0]; return got[2]();
  }

  // ---------- you ----------
  private onGrass(x: number, y: number) { return x > 6 && x < this.w - 6 && y > this.top && y < this.h - 8; }
  private local(cx: number, cy: number): [number, number] { const r = this.canvas.getBoundingClientRect(), k = this.dpr / this.s; return [(cx - r.left) * k, (cy - r.top) * k]; }
  private petAt(x: number, y: number) { return [...this.pets].sort((a, b) => b.y - a.y).find(p => p.clip == null && Math.abs(x - p.x) < p.wide / 2 && y < p.y - p.z + 2 && y > p.y - p.z - p.tall); }
  /** the cursor, in the window's pixels: says what it's over */
  point(cx: number, cy: number): 'pet' | 'grass' | null {
    const [x, y] = this.local(cx, cy); if (x < 0) { this.cursor = null; return null; }
    const pet = this.petAt(x, y), grass = this.onGrass(x, y); this.cursor = pet || grass ? { x, y, at: performance.now() } : null;
    return pet ? 'pet' : grass ? 'grass' : null;
  }
  away() { this.cursor = null; }
  /** a click: strokes the pet under it, or throws the ball there for the dogs */
  tap(cx: number, cy: number): boolean {
    const [x, y] = this.local(cx, cy), p = this.petAt(x, y);
    if (p) { this.heart(p); if (!this.still && !p.busy) { p.act.return(); p.act = function* (this: Park): Act { yield* this.hop(p, p.x, p.y, 0, 0.2, 2); this.heart(p); yield* this.joy(p, 3); }.call(this); } else if (this.still) { this.pose(p, 'happy'); this.bits = []; this.draw(); } return true; }
    if (!this.onGrass(x, y)) return false;
    Object.assign(this.ball, { x, y, z: 70, vx: rnd(-30, 30), vy: rnd(-10, 10), vz: 0 });
    if (this.still) { this.ball.z = 0; this.draw(); return true; }
    const near = this.pets.filter(q => q.dog && !q.busy).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    near.slice(0, 3).forEach(q => { q.act.return(); q.did = 'fetch'; q.act = this.fetch(q, 2); });
    return true;
  }
  /** an answer came: whoever is on the grass looks over at the chat and jumps */
  cheer() { if (this.still) return; for (const p of this.pets) if (!p.busy && p.z === 0 && p.pose !== 'run') { p.act.return(); p.face = -1; p.act = this.joy(p, 2); } }

  // ---------- time ----------
  private frame = (now: number) => {
    if (this.gone) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); this.last = now;
    this.step(dt); this.draw(); this.raf = requestAnimationFrame(this.frame);
  };
  private step(dt: number) {
    const { pets, ball: b, cursor: c } = this;
    for (const p of pets) {
      p.t += dt; if (p.act.next(dt).done) { p.z = 0; p.act = this.next(p); p.act.next(dt); }
      if (c && p.pose === 'sit' && !p.busy && Math.hypot(c.x - p.x, c.y - p.y) < 90 && Math.abs(c.x - p.x) > 6) p.face = Math.sign(c.x - p.x); // they watch the cursor
    }
    for (const p of pets) for (const q of pets) { // nobody stands on anybody
      if (p === q || p.busy || q.busy || p.z || q.z) continue; const dx = p.x - q.x, dy = p.y - q.y; if (Math.abs(dx) > (p.wide + q.wide) * 0.33 || Math.abs(dy) > 7) continue;
      const y = p.y + (dy >= 0 ? 1 : -1) * 9 * dt, x = p.x + (dx >= 0 ? 1 : -1) * 12 * dt; if (!this.inside(x, y) && y > this.top + 4 && y < this.h - 14 && x > 14 && x < this.w - 14) { p.x = x; p.y = y; }
    }
    const { swing, tower } = this.toys;
    if (swing && !swing.by.some(p => p.busy)) swing.v *= Math.exp(-2.5 * dt);
    if (tower && !tower.by.some(p => p.pose === 'happy') && tower.v > 0.11) tower.v = Math.max(0.11, tower.v - dt * 0.45); else if (tower && tower.v < 0.11) tower.v = 0.11; // the basket goes back for the next one
    b.vz -= 260 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.turn += b.vx * dt * 0.16;
    if (b.z < 0) { b.z = 0; b.vz = b.vz < -30 ? -b.vz * 0.58 : 0; b.vx *= 0.86; b.vy *= 0.86; } if (b.z === 0) { b.vx *= Math.exp(-1.6 * dt); b.vy *= Math.exp(-1.6 * dt); }
    if (b.x < 14 || b.x > this.w - 14) { b.vx = -b.vx; b.x = Math.max(14, Math.min(this.w - 14, b.x)); } if (b.y < this.top + 8 || b.y > this.h - 18) { b.vy = -b.vy; b.y = Math.max(this.top + 8, Math.min(this.h - 18, b.y)); }
    const s = b.z < 10 && this.inside(b.x, b.y); if (s) { b.y += (s[3] - b.y < b.y - s[2] && s[3] < this.h - 18 ? 1 : -1) * 60 * dt; b.vy *= 0.9; }
    this.bits = this.bits.filter(k => { k.t += dt; k.vy += k.g * dt; k.x += k.vx * dt; k.y += k.vy * dt; return k.t < k.life; });
    this.flies.forEach(f => { f.t += dt; });
  }

  // ---------- drawing ----------
  private toy(name: string, ox: number, oy: number, as = name) { const [x, y, w, h, x0, y0] = (info.toys as unknown as Record<string, Box>)[as]; this.g.drawImage(this.img!, x, y, w, h, this.fit(ox + x0), this.fit(oy + y0), w, h); }
  private fit(v: number) { return Math.round(v * this.s) / this.s; }
  private pet(p: Pet) {
    const { g } = this, { cell: [cw, ch], pad } = info, blink = p.pose === 'sit' && p.t % 3.3 < 0.13 && p.t > 0.5, pose = blink ? 'blink' : p.pose, [from, n] = info.poses[pose], f = from + Math.floor(p.t * FPS[pose]) % n, row = info.pets.indexOf(p.name);
    g.save();
    if (p.clip != null) { g.beginPath(); g.rect(-50, -200, p.clip + 50, 1000); g.clip(); }
    g.translate(this.fit(p.x), this.fit(p.y - p.z)); g.scale(p.face, 1);
    g.drawImage(this.img!, f * cw, row * ch, cw, ch, -MID - pad[0], -FOOT - pad[1], cw, ch);
    g.restore();
  }
  private shade(x: number, y: number, r: number, z: number) {
    const { g } = this, k = Math.max(0.35, 1 - Math.max(0, z) / 70), w = r * k; g.fillStyle = `rgba(30, 60, 20, ${0.2 * k})`;
    g.fillRect(this.fit(x - w), this.fit(y - 1), Math.round(w * 2), 3); g.fillRect(this.fit(x - w + 2), this.fit(y - 2), Math.round(w * 2) - 4, 5);
  }
  private line(a: [number, number], b: [number, number], c: string, w: number) { const { g } = this; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  private draw() {
    const { g, s, toys } = this; if (!this.img || !this.land) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); g.imageSmoothingEnabled = false;
    g.drawImage(this.land, 0, 0, this.canvas.width, this.canvas.height); g.setTransform(s, 0, 0, s, 0, 0);
    const list: [number, () => void][] = this.flowers.map(([n, x, y]) => [y, () => this.toy(n, x, y - 10)]);
    for (const n in toys) {
      const t = toys[n], at = (y: number, name = n) => list.push([y, () => this.toy(name, t.ox, t.oy)]);
      if (n === 'wheel') { const f = ((Math.floor(t.v) % 4) + 4) % 4; at(t.base, `wheel${f}`); at(t.base + 0.4, 'stand'); }
      else if (n === 'pit') { at(t.base - 20); at(t.base, 'pit1'); }
      else if (n === 'slide') { at(t.base); at(t.base + 0.4, 'slide1'); }
      else if (n === 'swing') {
        at(t.base);
        list.push([t.base + 0.1, () => { const x = t.ox + SWING.x, y = t.oy + SWING.y, dx = Math.sin(t.v) * SWING.rope, dy = Math.cos(t.v) * SWING.rope; for (const k of [-13, 13]) this.line([x + k, y], [x + k + dx, y + dy], INK, 1); this.toy('seat', x + dx - 14.5, y + dy); }]);
      } else if (n === 'tower') {
        at(t.base);
        list.push([t.base + 0.1, () => { g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(...this.rope(i / 24)); g.stroke(); const [x, y] = this.rope(t.v); this.toy('basket', x, y); }]);
        list.push([t.base + 0.4, () => { const [x, y] = this.rope(t.v); this.toy('basket1', x, y); }]);
      } else at(t.base);
    }
    for (const p of this.pets) { if (!p.busy && p.z < 200) list.push([p.y - 0.01, () => this.shade(p.x, p.y, p.wide * 0.4, p.z)]); list.push([p.y, () => this.pet(p)]); }
    const b = this.ball; list.push([b.y, () => { this.shade(b.x, b.y, 5, b.z); this.toy(`ball${((Math.floor(b.turn * 4) % 4) + 4) % 4}`, b.x - 4, b.y - b.z - 8); }]);
    list.sort((a, c) => a[0] - c[0]).forEach(l => l[1]());
    for (const k of this.bits) {
      g.globalAlpha = Math.min(1, (k.life - k.t) * 3);
      if (k.kind === 'dot') { g.fillStyle = k.c; g.fillRect(this.fit(k.x) - 1, this.fit(k.y) - 1, 3, 3); } else this.toy(k.kind, k.x + Math.sin(k.t * 5) * 1.5, k.y);
    }
    g.globalAlpha = 1;
    if (!this.still) for (const f of this.flies) { // butterflies
      const x = this.w * (0.5 + 0.46 * Math.sin(f.t * 0.17 + f.k * 2.1)), y = this.top + this.h * (0.16 + 0.2 * Math.sin(f.t * 0.23 + f.k * 4)) + Math.sin(f.t * 3) * 4, open = Math.abs(Math.sin(f.t * 9)) * 2.4 + 0.6; g.fillStyle = ['#FF4F96', '#7B61FF', '#FFC800'][f.k];
      g.fillRect(this.fit(x - open - 0.5), this.fit(y - 1), open, 3); g.fillRect(this.fit(x + 0.5), this.fit(y - 1), open, 3); g.fillStyle = INK; g.fillRect(this.fit(x - 0.5), this.fit(y - 1), 1, 4);
    }
  }
  /** the island of grass they live on, drawn once */
  private ground() {
    const c = document.createElement('canvas'), W = Math.ceil(this.w), H = Math.ceil(this.h); c.width = W; c.height = H;
    const g = c.getContext('2d')!; const top = this.top - 6, low = H - 14, r = 26, sand: [number, number, number, number][] = [], { slide, swing, wheel } = this.toys;
    if (slide) sand.push([slide.ox + 84, slide.base + 3, 22, 7]); if (swing) sand.push([swing.ox + SWING.x, swing.base + 2, 30, 7]); if (wheel) sand.push([wheel.ox + 24, wheel.base + 1, 24, 6]);
    const blobs = Array.from({ length: 9 }, (_, i) => [((i * 71) % 97) / 97 * W, top + 12 + ((i * 43) % 89) / 89 * (low - top - 20), 26 + (i * 17) % 24, 8 + (i * 5) % 7]);
    const im = g.createImageData(W, H), set = (x: number, y: number, h: string) => { const i = (y * W + x) * 4; im.data[i] = parseInt(h.slice(1, 3), 16); im.data[i + 1] = parseInt(h.slice(3, 5), 16); im.data[i + 2] = parseInt(h.slice(5, 7), 16); im.data[i + 3] = 255; };
    const inR = (x: number, y: number, y0: number, y1: number) => { if (x < 2 || x > W - 3 || y < y0 || y > y1) return false; const dx = Math.max(2 + r - x, x - (W - 3 - r), 0), dy = Math.max(y0 + r - y, y - (y1 - r), 0); return dx * dx + dy * dy <= r * r + 6; }, noise = (x: number, y: number) => { const n = Math.sin(x * 12.99 + y * 78.23) * 43758.55; return n - Math.floor(n); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (inR(x, y, top, low)) {
        const edge = !inR(x + 1, y, top, low) || !inR(x - 1, y, top, low) || !inR(x, y - 1, top, low), rim = !inR(x, y + 3, top, low), n = noise(x, y); let h = '#9BD45F';
        if (blobs.some(b => ((x - b[0]) / b[2]) ** 2 + ((y - b[1]) / b[3]) ** 2 < 1)) h = '#A9DE6E'; if (n > 0.985) h = '#7FBF4B'; else if (n < 0.012) h = '#C3EE8E';
        const s = sand.reduce((m, b) => Math.min(m, ((x - b[0]) / b[2]) ** 2 + ((y - b[1]) / b[3]) ** 2), 9); if (s < 1) h = s > 0.82 ? '#D9BC7C' : n > 0.93 ? '#E3C88B' : '#F0DAA2';
        set(x, y, edge ? '#2F6B34' : rim ? '#7FBF4B' : h);
      } else if (inR(x, y, top + 10, low + 10)) { const out = !inR(x + 1, y, top + 10, low + 10) || !inR(x - 1, y, top + 10, low + 10) || !inR(x, y + 1, top + 10, low + 10), drip = inR(x, y - 2 - Math.floor(noise(x >> 1, 3) * 3), top, low); set(x, y, out ? '#4A2B2A' : drip ? '#5EA23E' : noise(x >> 1, y >> 1) > 0.93 ? '#C98F62' : y > low + 5 ? '#8A5A3C' : '#A8744E'); }
    }
    // tufts
    const put = (x: number, y: number) => { if (inR(x, y, top + 4, low - 4)) set(x, y, '#6FB244'); }; for (let i = 0; i < W * 0.24; i++) { const x = Math.floor((i * 61.7) % W), y = Math.floor(top + 8 + ((i * 37.3) % (low - top - 12))); put(x, y); put(x, y - 1); put(x + 1, y); put(x + 2, y); put(x + 2, y - 1); put(x + 3, y - 2); }
    g.putImageData(im, 0, 0); return c;
  }
}
