// Tessera · the wall of small tiles behind Ask, on one canvas. The tiles under the cursor take a colour at once, two across,
// and turn back a moment later. A click sends a ring over the wall. It only redraws tiles that are changing, and sleeps
// when none are.
const COLOURS = ['#FF5A1F', '#7B61FF', '#C9B8FF', '#FFC800', '#3E8A66', '#E8F57E', '#FF4F96', '#2FB2EA', '#C8A37C'];
const GROUND = '#E3E1DB', PLAIN = ['#F5F4F0', '#F1F0EB', '#F8F7F4', '#EFEDE8'];
const TURN = 240; // ms for a tile to turn over

// a face is a colour and a shape: 0 square, 1–4 a quarter disc in one of the corners, 5–6 a leaf. Face 0 is no tile at all
const CLEAR = 0, FACES = ['', ...PLAIN, ...COLOURS];

export class Mosaic {
  private ctx: CanvasRenderingContext2D;
  private cell = 24; private cols = 0; private rows = 0; private dpr = 1; private ox = 0; private oy = 0;
  // for each tile: the faces it turns between and when that began; what lies there from `at` on; and the colour it shows
  // between `on` and `off`
  private from = new Uint8Array(0); private to = new Uint8Array(0); private t0 = new Float64Array(0);
  private at = new Float64Array(0); private lit = new Uint8Array(0); private on = new Float64Array(0); private off = new Float64Array(0);
  private seed = new Uint8Array(0);
  private live = new Set<number>(); private raf = 0; private last: [number, number] | null = null; private shut = false;

  constructor(private canvas: HTMLCanvasElement, private still: boolean) { this.ctx = canvas.getContext('2d')!; this.size(); }
  /** fits the wall to the window */
  size() {
    const dpr = this.dpr = devicePixelRatio || 1, W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    this.canvas.width = W; this.canvas.height = H;
    this.cell = Math.round(Math.max(18, Math.min(28, innerWidth / 58)) * dpr);
    this.cols = Math.ceil(W / this.cell); this.rows = Math.ceil(H / this.cell);
    this.ox = Math.floor((W - this.cols * this.cell) / 2); this.oy = Math.floor((H - this.rows * this.cell) / 2);
    const n = this.cols * this.rows;
    this.from = new Uint8Array(n); this.to = new Uint8Array(n); this.t0 = new Float64Array(n).fill(-1e9);
    this.at = new Float64Array(n); this.lit = new Uint8Array(n); this.on = new Float64Array(n); this.off = new Float64Array(n);
    this.seed = Uint8Array.from({ length: n }, () => Math.random() * 256); this.live.clear();
  }
  destroy() { cancelAnimationFrame(this.raf); this.shut = true; }

  private plain(i: number) { return (1 + this.seed[i] % PLAIN.length) * 8; }
  /** a colour for a tile, square or in a rounded shape */
  private bright(i: number) { const s = this.seed[i]; return (1 + PLAIN.length + Math.floor(Math.random() * COLOURS.length)) * 8 + (s % 3 ? 1 + (s % 6) : 0); }
  private spot(x: number, y: number): [number, number] { return [(x * this.dpr - this.ox) / this.cell, (y * this.dpr - this.oy) / this.cell]; }
  private far(i: number, cx: number, cy: number) { return Math.hypot((i % this.cols) + 0.5 - cx, Math.floor(i / this.cols) + 0.5 - cy); }

  /** the cursor: colours the two by two tiles round it, and those it passed since the last time. Drawn here and now, not
   *  on the next frame, so the colour never trails behind */
  move(x: number, y: number) {
    if (this.shut) return;
    const b = this.spot(x, y), a = this.last || b, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.5)), now = performance.now(); this.last = b;
    for (let k = 1; k <= n; k++) {
      const c0 = Math.round(a[0] + (b[0] - a[0]) * k / n), r0 = Math.round(a[1] + (b[1] - a[1]) * k / n);
      for (const r of [r0 - 1, r0]) for (const c of [c0 - 1, c0]) {
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
        const i = r * this.cols + c;
        if (now >= this.off[i] || now < this.on[i]) { this.lit[i] = this.from[i] = this.to[i] = this.bright(i); this.on[i] = now; this.draw(i, this.lit[i], 1); }
        this.off[i] = now + 260 + (this.seed[i] / 256) * 260; this.live.add(i);
      }
    }
    this.wake();
  }
  leave() { this.last = null; }
  /** a ring of colour from a point */
  ring(x: number, y: number) {
    if (this.still || this.shut) return;
    const [cx, cy] = this.spot(x, y), now = performance.now();
    for (let i = 0; i < this.to.length; i++) { const t = now + this.far(i, cx, cy) * 20; this.lit[i] = this.bright(i); this.on[i] = t; this.off[i] = t + 190; this.live.add(i); }
    this.wake();
  }
  /** lays the wall, from a point outwards */
  open(x: number, y: number) {
    const [cx, cy] = this.spot(x, y), now = performance.now();
    for (let i = 0; i < this.to.length; i++) {
      this.at[i] = this.still ? now : now + this.far(i, cx, cy) * 20; this.live.add(i);
      if (!this.still) { this.lit[i] = this.bright(i); this.on[i] = this.at[i]; this.off[i] = this.at[i] + 140 + Math.random() * 200; }
    }
    this.wake();
  }
  /** lays it at once, after the window changed size */
  fill() { this.at.fill(0); for (let i = 0; i < this.to.length; i++) { this.from[i] = this.to[i] = this.plain(i); this.draw(i, this.to[i], 1); } }
  /** takes the wall down towards a point */
  close(x: number, y: number, done: () => void) {
    this.shut = true; if (this.still) { done(); return; }
    const [cx, cy] = this.spot(x, y), now = performance.now(), far = Math.max(...[0, this.cols].flatMap(c => [0, this.rows].map(r => Math.hypot(c - cx, r - cy))));
    for (let i = 0; i < this.to.length; i++) { this.at[i] = now + (far - this.far(i, cx, cy)) * 8; this.on[i] = this.off[i] = 0; this.live.add(i); }
    this.wake(); setTimeout(done, far * 8 + TURN);
  }

  // ---------- drawing ----------
  private wake() { if (!this.raf) this.raf = requestAnimationFrame(this.frame); }
  private frame = () => {
    this.raf = 0;
    const now = performance.now(), turn = this.still ? 0.001 : TURN;
    for (const i of this.live) {
      if (this.from[i] !== this.to[i]) { // turning
        const p = (now - this.t0[i]) / turn;
        if (p < 1) { this.draw(i, p < 0.5 ? this.from[i] : this.to[i], Math.abs(Math.cos(Math.PI * p))); continue; }
        this.from[i] = this.to[i]; this.draw(i, this.to[i], 1);
      }
      const laid = now >= this.at[i], goal = now >= this.on[i] && now < this.off[i] ? this.lit[i] : laid === this.shut ? CLEAR : this.plain(i);
      if (goal !== this.to[i]) { this.to[i] = goal; this.t0[i] = now; } else if (now >= this.off[i] && laid) this.live.delete(i);
    }
    if (this.live.size) this.wake();
  };
  /** one tile, k of its full width: it turns on its upright or its level middle line */
  private draw(i: number, face: number, k: number) {
    const g = this.ctx, n = this.cell, x = this.ox + (i % this.cols) * n, y = this.oy + Math.floor(i / this.cols) * n;
    if (face === CLEAR) { g.clearRect(x, y, n, n); return; }
    g.fillStyle = GROUND; g.fillRect(x, y, n, n);
    const m = Math.max(1, Math.round(n * 0.055)), s = n - m * 2, shape = face % 8, r = n * 0.17, flat = this.seed[i] & 1, w = flat ? s * k : s, h = flat ? s : s * k;
    // each corner's rounding, clockwise from the top left: a quarter disc has one big one, a leaf two
    const big = s * 0.94, cr = [r, r, r, r]; if (shape >= 1 && shape <= 4) { cr[shape - 1] = big; cr[shape % 4] = cr[(shape + 2) % 4] = s * 0.05; } else if (shape === 5) cr[0] = cr[2] = s * 0.6; else if (shape === 6) cr[1] = cr[3] = s * 0.6;
    g.fillStyle = FACES[face >> 3]; g.beginPath(); g.roundRect(x + (n - w) / 2, y + (n - h) / 2, w, h, k < 1 ? cr.map(c => c * k) : cr); g.fill();
  }
}
