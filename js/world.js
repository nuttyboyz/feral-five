// Stage generation, collision and tile drawing. Tiles: 0 air, 1 solid, 2 thin platform, 3 breakable, 4 spikes.
class World {
  constructor(n, rng, mode) {
    this.n = n; this.rng = rng; this.H = 26; this.cols = []; this.spawns = []; this.arenas = []; this.chests = []; this.humans = []; this.deco = []; this.plats = []; this.brk = {};
    this.world = Math.min(5, Math.ceil(n / 4)); this.g = 17;
    mode === 'vs' ? this.versus() : mode === 'arcade' ? this.arcade() : this.adventure();
    this.W = this.cols.length; this.t = new Uint8Array(this.W * this.H);
    this.cols.forEach((c, x) => c.forEach((v, y) => { this.t[y * this.W + x] = v; }));
    for (const [x, y, w] of this.plats) for (let i = 0; i < w; i++) if (this.at(x + i, y) === 0) this.t[y * this.W + x + i] = 2;
    this.dress(); this.cols = null;
  }
  at(x, y) { if (x < 0 || x >= this.W) return 1; if (y < 0) return 0; if (y >= this.H) return 0; return this.t[y * this.W + x]; }
  solid(x, y) { const v = this.at(x, y); return v === 1 || v === 3; }
  // --- building blocks
  flat(w, g = this.g) { const x = this.cols.length; for (let i = 0; i < w; i++) this.cols.push(Array.from({ length: this.H }, (_, y) => y >= g ? 1 : 0)); this.g = g; return x; }
  pit(w) { const x = this.cols.length; for (let i = 0; i < w; i++) this.cols.push(new Array(this.H).fill(0)); return x; }
  plat(x, y, w) { this.plats.push([x, y, w]); }
  foe(x, y, id) { this.spawns.push({ x: (x + .5) * T, y: y * T, id }); }
  pickFoe(air) {
    const st = G.data.stages[this.n - 1]; const L = st.foes.filter(f => { const e = G.data.enemies[f]; return air === undefined || !!e.fly === air; }); return this.rng.pick(L.length ? L : st.foes);
  }
  adventure() {
    const r = this.rng, n = this.n, arenas = n < 4 ? 2 : 3; this.flat(12); this.start = { x: 4 * T, y: this.g * T };
    if (n === 1) this.tutorial();
    const secrets = ['cave', 'tower', 'ledge'], secretAt = r.int(0, arenas - 1);
    for (let a = 0; a < arenas; a++) {
      const k = r.int(2, 3) + (n > 8 ? 1 : 0); let last;
      for (let i = 0; i < k; i++) { let s; do s = r.weighted(this.segs(), s => s[1]); while (s[0] === last); last = s[0]; this[s[0]](); }
      if (a === secretAt) this[r.pick(secrets)]();
      this.arena(a);
    }
    this[r.weighted(this.segs(), s => s[1])[0]]();
    // breather before the boss with a guaranteed chest
    let x = this.flat(9, clamp(this.g, 14, 17)); this.chests.push({ x: (x + 4.5) * T, y: this.g * T, kind: 'heal' });
    x = this.flat(28); this.boss = { x0: x * T, x1: (x + 28) * T, y: this.g * T, on: false };
    this.plat(x + 4, this.g - 3, 4); this.plat(x + 20, this.g - 3, 4); this.plat(x + 11, this.g - 5, 6);
    x = this.flat(8); this.exit = (x + 3) * T;
  }
  arcade() { this.flat(34); this.start = { x: 17 * T, y: this.g * T }; const g = this.g; this.plat(4, g - 3, 6); this.plat(24, g - 3, 6); this.plat(12, g - 5, 10); this.plat(6, g - 7, 4); this.plat(24, g - 7, 4); this.arenas.push({ x0: 0, x1: 34 * T, y: g * T, waves: 1e9, state: 0, i: 0 }); this.boss = null; }
  // Versus: a walled ring, the same on both sides. The layout depends on the arena picked.
  versus() {
    const g = 17, M = 9, N = 24, x = M; this.flat(M, g - 4); this.flat(N, g); this.flat(M, g - 4); this.g = g; this.ring = { x0: M * T, x1: (M + N) * T, y: g * T };
    const P = this.n === 1 ? [[2, 3, 5], [17, 3, 5], [8, 5, 8]] : [[9, 3, 6], [2, 5, 5], [17, 5, 5]]; for (const [a, h, w] of P) this.plat(x + a, g - h, w);
    this.start = { x: (M + 5) * T, y: g * T }; this.start2 = { x: (M + N - 5) * T, y: g * T }; this.spots = n => n < 3 ? [this.start, this.start2] : Array.from({ length: n }, (_, i) => ({ x: (M + 2.5 + i * (N - 5) / (n - 1)) * T, y: g * T })); this.boss = null;
  }
  tutorial() { this.signs = [{ x: 9 * T, k: 'move' }]; let x = this.flat(8, 15); this.signs.push({ x: (x + 1) * T, k: 'jump' }); x = this.flat(12, 16); this.signs.push({ x: (x + 1) * T, k: 'fire' }); this.foe(x + 9, this.g, 'vacbot'); this.signs.push({ x: (x + 6) * T, k: 'crouch' }); x = this.pit(3); x = this.flat(10, 16); this.signs.push({ x: (x - 5) * T, k: 'dash' }); this.foe(x + 7, this.g, 'toaster'); this.signs.push({ x: (x + 7) * T, k: 'special' }); }
  segs() { const n = this.n; return [['hills', 3], ['gap', n > 1 ? 3 : 1], ['stack', 3], ['spikes', n > 2 ? 2 : 0], ['floaters', n > 4 ? 2.4 : .3], ['nest', 2.4], ['pipe', 2]]; }
  hills() { const r = this.rng; for (let i = 0; i < 3; i++) { const g = clamp(this.g + r.pick([-2, -1, 1, 2]), 12, 17), w = r.int(5, 8), x = this.flat(w, g); if (r.chance(.75)) this.foe(x + r.int(2, w - 2), g, this.pickFoe()); } }
  gap() { const r = this.rng; let x = this.flat(4); for (let i = 0; i < r.int(1, 2); i++) { const w = r.int(3, 5); x = this.pit(w); if (w > 4) this.plat(x + 1, this.g - 1, 2); x = this.flat(r.int(6, 9), clamp(this.g + r.int(-1, 1), 12, 17)); this.foe(x + 4, this.g, this.pickFoe()); } }
  stack() { const r = this.rng, x = this.flat(16), g = this.g; this.plat(x + 2, g - 3, 5); this.plat(x + 8, g - 5, 6); if (r.chance(.7)) this.plat(x + 3, g - 7, 4); this.foe(x + 11, g, this.pickFoe(false)); this.foe(x + 10, g - 5, this.pickFoe(false)); if (r.chance(.6)) this.chests.push({ x: (x + 4.5) * T, y: (g - (r.chance(.5) ? 3 : 3)) * T, kind: 'any' }); if (r.chance(.5)) this.foe(x + 6, g - 6, this.pickFoe()); }
  spikes() { const r = this.rng, w = r.int(6, 10), x = this.flat(w + 4), g = this.g; for (let i = 2; i < w + 2; i++) { this.cols[x + i][g] = 0; this.cols[x + i][g + 1] = 4; } for (let i = 3; i < w; i += 4) this.plat(x + i, g - 2, 2); if (r.chance(.6)) this.foe(x + w / 2 | 0, g - 5, 'quad'); }
  floaters() { const r = this.rng, k = r.int(3, 4), x = this.pit(k * 5); let y = this.g; for (let i = 0; i < k; i++) { y = clamp(y + r.int(-2, 1), 11, 17); this.plat(x + i * 5 + 1, y, 3); if (i && r.chance(.45)) this.foe(x + i * 5 + 2, y - 4, 'quad'); } this.flat(5, clamp(y, 13, 17)); }
  nest() { const r = this.rng, x = this.flat(14), g = this.g; for (let y = 1; y <= 3; y++) { this.cols[x + 6][g - y] = 1; this.cols[x + 7][g - y] = 1; } this.plat(x + 3, g - 2, 2); this.foe(x + 7, g - 3, 'turret'); this.foe(x + 10, g, this.pickFoe(false)); this.foe(x + 12, g, this.pickFoe()); if (r.chance(.35)) this.chests.push({ x: (x + 9.5) * T, y: g * T, kind: 'any' }); }
  pipe() { const r = this.rng, x = this.flat(15), g = this.g; for (let i = 3; i < 12; i++) for (let y = 4; y <= 5; y++) this.cols[x + i][g - y] = 1; this.plat(x + 1, g - 2, 2); this.foe(x + 6, g, this.pickFoe(false)); this.foe(x + 9, g, this.pickFoe(false)); this.foe(x + 8, g - 5, this.pickFoe(false)); if (r.chance(.6)) this.chests.push({ x: (x + 10.5) * T, y: (g - 5) * T, kind: 'any' }); }
  arena(a) { const x = this.flat(26, clamp(this.g, 14, 17)), g = this.g, r = this.rng; this.arenas.push({ x0: x * T, x1: (x + 26) * T, y: g * T, waves: 2 + (this.n > 6 ? 1 : 0), state: 0, i: 0 }); const v = r.int(0, 2); if (v === 0) { this.plat(x + 4, g - 3, 5); this.plat(x + 17, g - 3, 5); } else if (v === 1) { this.plat(x + 9, g - 3, 8); this.plat(x + 3, g - 5, 4); this.plat(x + 19, g - 5, 4); } else { this.plat(x + 3, g - 3, 4); this.plat(x + 11, g - 5, 4); this.plat(x + 19, g - 3, 4); } }
  // --- hidden humans
  cave() { const x = this.flat(14, Math.min(this.g, 16)), g = this.g; for (let i = 3; i < 12; i++) for (let y = 2; y <= 5; y++) this.cols[x + i][g + y] = 0; for (const i of [4, 5]) for (const y of [0, 1]) this.cols[x + i][g + y] = 3; this.humans.push({ x: (x + 9.5) * T, y: (g + 6) * T }); this.chests.push({ x: (x + 7.4) * T, y: (g + 6) * T, kind: 'xp' }); this.plat(x + 4, g + 3, 2); }
  tower() { this.flat(6, Math.max(this.g, 14)); const x = this.flat(9), g = this.g; for (let i = 0; i < 9; i++) for (let y = 1; y <= 5; y++) this.cols[x + i][g - y] = (y === 5 || i === 0 || i === 8) ? 1 : 0; for (let y = 1; y <= 3; y++) this.cols[x][g - y] = 3; this.plat(x - 4, g - 3, 3); this.humans.push({ x: (x + 6) * T, y: g * T }); this.chests.push({ x: (x + 3.5) * T, y: g * T, kind: 'xp' }); this.flat(5); this.plat(x + 9, g - 3, 2); }
  ledge() { const x = this.flat(17, Math.max(this.g, 15)), g = this.g; this.plat(x + 2, g - 3, 3); this.plat(x + 7, g - 6, 3); this.plat(x + 2, g - 9, 3); this.plat(x + 7, g - 11, 7); this.humans.push({ x: (x + 12) * T, y: (g - 11) * T }); this.chests.push({ x: (x + 9) * T, y: (g - 11) * T, kind: 'xp' }); }
  dress() {
    for (let x = 1; x < this.W - 1; x++) { for (let y = 3; y < this.H - 1; y++) if (this.at(x, y) === 1 && this.at(x, y - 1) === 0) { const h = hash(x * 91 + y * 7 + this.n * 131) / 4294967296; if (h < .3) this.deco.push({ x: (x + .5) * T, y: y * T, k: Math.floor(h * 1000) % 6 }); break; } }
  }
  // --- collision: moves body b by its velocity. b.x is centre, b.y is feet.
  move(b, dt, drop) {
    const hw = b.w / 2; b.wall = 0;
    let nx = b.x + b.vx * dt; const top = Math.floor((b.y - b.h + 2) / T), bot = Math.floor((b.y - 2) / T);
    if (b.vx) { const s = b.vx > 0 ? 1 : -1, tx = Math.floor((nx + s * hw) / T); for (let y = top; y <= bot; y++) if (this.solid(tx, y)) { nx = s > 0 ? tx * T - hw - .01 : (tx + 1) * T + hw + .01; b.wall = s; b.vx = 0; break; } }
    b.x = nx; const oy = b.y; let ny = b.y + b.vy * dt; const x0 = Math.floor((b.x - hw + 3) / T), x1 = Math.floor((b.x + hw - 3) / T); b.ground = false;
    if (b.vy >= 0) { const r0 = Math.floor((oy - 1) / T), r1 = Math.floor(ny / T); outer: for (let y = Math.max(r0, 0); y <= r1; y++) for (let x = x0; x <= x1; x++) { const v = this.at(x, y); if (v === 1 || v === 3 || (v === 2 && !drop && oy <= y * T + 1)) { if (y * T >= oy - 1) { ny = y * T; b.vy = 0; b.ground = true; b.onThin = v === 2; break outer; } } } }
    else { const ty = Math.floor((ny - b.h) / T); for (let x = x0; x <= x1; x++) if (this.solid(x, ty)) { ny = (ty + 1) * T + b.h + .01; b.vy = 0; break; } }
    b.y = ny;
  }
  // Holding a body inside an arena can push it into the ground next door; lift it back out.
  unstick(b) { let k = 0; while (k++ < 12 && this.solid(Math.floor(b.x / T), Math.floor((b.y - 4) / T))) { b.y = Math.floor((b.y - 4) / T) * T; b.vy = 0; } }
  spikesAt(b) { const y = Math.floor((b.y - 4) / T), y2 = Math.floor((b.y + 2) / T); for (let x = Math.floor((b.x - b.w / 3) / T); x <= Math.floor((b.x + b.w / 3) / T); x++) if (this.at(x, y) === 4 || this.at(x, y2) === 4) return true; return false; }
  hitTile(x, y, dmg) { const tx = Math.floor(x / T), ty = Math.floor(y / T), v = this.at(tx, ty); if (v === 3) { const k = ty * this.W + tx; this.brk[k] = (this.brk[k] || 0) + dmg; if (this.brk[k] >= 30) this.breakAt(tx, ty); return true; } return v === 1; }
  breakAt(x, y) { const q = [[x, y]]; while (q.length) { const [a, b] = q.pop(); if (this.at(a, b) !== 3) continue; this.t[b * this.W + a] = 0; FX.debris((a + .5) * T, (b + .5) * T, this.world); q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } Snd.play('explode'); Game.shake(8); }
  blast(x, y, r) { for (let ty = Math.floor((y - r) / T); ty <= Math.floor((y + r) / T); ty++) for (let tx = Math.floor((x - r) / T); tx <= Math.floor((x + r) / T); tx++) if (this.at(tx, ty) === 3) this.breakAt(tx, ty); }
  sight(a, b) { const d = Math.hypot(b.x - a.x, b.y - a.y), k = Math.ceil(d / 28); for (let i = 1; i < k; i++) if (this.solid(Math.floor(lerp(a.x, b.x, i / k) / T), Math.floor(lerp(a.y, b.y, i / k) / T))) return false; return true; }
  floorBelow(x, y) { const tx = Math.floor(x / T); for (let r = Math.max(0, Math.floor(y / T)); r < this.H; r++) { const v = this.at(tx, r); if (v === 1 || v === 2 || v === 3) return r * T; } return this.H * T; }
}
