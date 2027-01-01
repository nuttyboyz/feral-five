// The pet the player picked, and the body that drives it. In Versus there are two or more of these.
const BASE = { dmg: 1, rate: 1, hp: 1, speed: 1, boom: 1, xp: 1, magnet: 1, assist: 0, assistrate: 0, armor: 0, proj: 0, pierce: 0, bounce: 0, crit: .05, critd: 0, burn: 0, chain: 0, freeze: 0, leech: 0, jumps: 0, thorns: 0, shield: 0, luck: 0, revive: 0, homing: 0, orbit: 0, nova: 0, dodge: 0, regen: 0, dashcd: 0, dashdmg: 0, dashlen: 0, cdr: 0, specdmg: 0, chestheal: 0, rage: 0, sugar: 0, duck: 0, execute: 0 };
class Pet {
  constructor(id, far) { this.id = id; this.remote = !!far; /* an online partner's pet: drawn here, but its hits are counted on their page */ this.d = G.data.pets[id]; this.calc(); this.hp = this.max; this.down = false; this.cd = 0; this.spec = 0; this.x = this.y = 0; this.anim = 'idle'; this.at = 0; this.face = 1; this.ang = 0; this.flash = 0; this.kick = 0; }
  calc() {
    const s = { ...BASE }, sv = Save.d.pets[this.id], lv = sv.lvl; const add = (fx, k = 1) => { for (const f in fx) s[f] = (s[f] || 0) + fx[f] * k; };
    const vs = Game.mode === 'vs' || this.remote, solo = Game.mode === 'vs' ? VS_TUNE[this.id] : G.data.config.solo; this.k = solo.dmg;
    s.armor += this.d.armor || 0; s.crit += this.d.crit || 0; s.jumps = this.d.jumps; s.pierce = this.d.gun.pierce || 0; if (!vs) { s.dmg += .025 * (lv - 1); s.hp += .025 * (lv - 1); }
    if (!vs) for (const n of G.data.skills[this.id]) if (sv.skills[n.id]) add(n.fx, rankMul(Math.min(sv.skills[n.id], maxRank(n))));
    if (!vs) for (const id in Game.ups) { const u = G.data.powerups.find(p => p.id === id); if (u) add(u.fx, Game.ups[id]); }
    this.s = s; const o = this.max; this.max = Math.round(Game.mode === 'vs' ? solo.hp : this.d.hp * s.hp * solo.hp); if (o && this.max > o && !this.down) this.hp += this.max - o; this.hp = Math.min(this.hp ?? this.max, this.max);
  }
  power() { let m = this.s.dmg * this.k; if (this.s.rage) m *= 1 + this.s.rage * (1 - this.hp / this.max); return m; }
  set(a) { if (this.anim !== a) { this.anim = a; this.at = 0; } }
}
// What a fighter's controls read as while it is stunned or waiting for the bell.
const NO_IN = { mx: 0, my: 0, fire: false, jumpHeld: false, aim: null, get press() { return {}; }, hit() { return false; } };
const STAND = 86, CROUCH = 52; // body height, standing and crouched
class Player {
  constructor(x, y, input = In, pet = null) { this.in = input; this.own = pet; this.duel = false; this.stun = 0; this.active = true; this.x = x; this.y = y; this.w = 46; this.h = STAND; this.vx = this.vy = 0; this.face = 1; this.inv = 1; this.coy = 0; this.jumps = 0; this.dashT = 0; this.dashCd = 0; this.hist = []; this.charge = 0; this.shell = 0; this.bubble = 0; this.bubT = 0; this.safe = { x, y }; this.swapCd = 0; this.sq = 0; this.orb = 0; this.blade = 0; for (let i = 0; i < 160; i++) this.hist.push({ x: x - (160 - i) * 1.6, y, f: 1, g: true }); }
  get pet() { return this.own || Game.party[Game.lead]; }
  get foes() { return this.duel ? Game.fighters.filter(f => f !== this) : Game.foes; } // who this one can hit
  get rival() { if (!this.duel) return null; let r = null, m = 1e9; for (const f of Game.fighters) if (f !== this) { const d = Math.hypot(f.x - this.x, f.y - this.y) + (f.dead ? 1e6 : 0); if (!r || d < m) { m = d; r = f; } } return r; } // in Versus, the closest one still up
  get dead() { return this.pet.down; } get id() { return this.pet.id; }
  hostile(b) { return this.duel ? b.pet?.owner !== this : b.team; }
  get cx() { return this.x; } get cy() { return this.y - this.h * .5; }
  get safeState() { return this.dashT > 0 || this.charge > 0 || this.shell > 0; }
  update(dt) {
    const p = this.pet, s = p.s, W = Game.w, In = this.stun > 0 || (this.duel && Game.vs.wait) || (Game.overlay && !this.remote) ? NO_IN : this.in; this.stun -= dt; this.inv -= dt; if (Game.overlay && !this.duel && !this.remote) this.inv = Math.max(this.inv, .6); this.dashCd -= dt; this.swapCd -= dt; p.flash -= dt; p.kick = Math.max(0, p.kick - dt * 8); this.sq *= 1 - 9 * dt; p.at += dt;
    for (const q of [p]) { if (Game.rule !== 'spec') q.spec = Math.max(0, q.spec - dt); if (!q.down && q.s.regen) q.hp = Math.min(q.max, q.hp + q.s.regen * dt); }
    if (s.shield) { if (this.bubble < s.shield) { this.bubT += dt; if (this.bubT > 14) { this.bubT = 0; this.bubble++; } } } else this.bubble = 0;
    if (Math.abs(In.mx) > .1 && !this.charge && this.dashT <= 0) this.face = sign(In.mx);
    // Down crouches: half as tall, slower, and high shots go over. It stays down while there is no room to stand.
    const low = this.ground && In.my > 0 && this.dashT <= 0 && !this.charge && this.shell <= 0, roof = this.h < STAND && [-1, 0, 1].some(k => W.solid(Math.floor((this.x + k * (this.w / 2 - 3)) / T), Math.floor((this.y - STAND + 2) / T))); this.crouch = low || (this.crouch && roof); this.h = this.crouch ? CROUCH : STAND; this.low = lerp(this.low || 0, this.crouch ? 1 : 0, 1 - Math.exp(-dt * 22));
    // running
    const sp = this.d2(p.d.speed) * s.speed * (this.shell > 0 ? .55 : 1) * (this.crouch ? .42 : 1);
    if (this.charge > 0) { this.charge -= dt; this.vx = this.face * 1040; this.vy = Math.min(this.vy, 200); this.ram(95, 72, 'charge'); if (Math.random() < .6) FX.smoke(this.x - this.face * 30, this.y - 14, 1, '170,150,130', 12); if (this.charge <= 0 || this.wall) { this.charge = 0; if (s.f_chargeboom) Game.explode(this.x + this.face * 40, this.cy, 190, 90 * p.power(), p); Game.shake(8); } }
    else if (this.dashT > 0) { this.dashT -= dt; const dd = p.d.dash; this.vx = this.face * dd.speed; this.vy = 0; this.ram(p.id === 'turtle' ? 62 : 74, dd.dmg * (1 + s.dashdmg), 'dash'); if (s.f_dashreflect) this.reflect(80, 1); if (this.dashT <= 0) this.vx = this.face * sp; }
    else { const tgt = In.mx * sp, a = this.ground ? 3800 : 2600; this.vx += clamp(tgt - this.vx, -a * dt, a * dt); this.vy += 2350 * dt; if (p.d.glide && In.jumpHeld && this.vy > 90) this.vy = lerp(this.vy, 90, .35); this.vy = Math.min(this.vy, 1250); if (!In.jumpHeld && this.vy < -340 && this.jumping) this.vy += 3300 * dt; }
    if (this.shell > 0) { this.shell -= dt; this.reflect(95, s.f_reflect2 ? 2 : 1); this.ram(80, 26, 'shell'); }
    // jumping
    if (this.ground) { this.coy = .1; this.jumps = s.jumps; this.jumping = false; } else this.coy -= dt;
    const drop = In.my > 0 && In.press.jump > 0 && this.onThin && this.ground;
    if (drop) { In.press.jump = 0; this.y += 3; this.dropT = .18; }
    else if (In.press.jump > 0 && !this.charge) { if (this.coy > 0) { In.press.jump = 0; this.nJ = (this.nJ || 0) + 1; this.vy = -930; this.coy = 0; this.jumps = s.jumps - 1; this.jumping = true; this.sq = .28; Snd.play('jump'); } else if (this.jumps > 0) { if (this.jumps === s.jumps) this.jumps--; if (this.jumps > 0) { In.press.jump = 0; this.jumps--; this.nJ++; this.vy = -850; this.jumping = true; this.sq = .28; Snd.play('double_jump'); FX.smoke(this.x, this.y, 3, '220,220,230', 8); } } }
    this.dropT = (this.dropT || 0) - dt;
    if (In.press.dash > 0 && this.dashCd <= 0 && !this.charge) { In.press.dash = 0; this.nD = (this.nD || 0) + 1; const dd = p.d.dash; this.dashT = dd.time * (1 + s.dashlen); this.dashCd = .75 / (1 + s.dashcd); this.hitSet = new Set(); Snd.play('dash'); this.sq = -.25; if (s.duck) Game.shots.push({ x: this.x, y: this.y - 14, vx: 0, vy: -60, grav: 900, dmg: 40 * s.duck * p.power(), team: 0, r: 14, life: .9, kind: 'duck', boom: 110 * s.boom, pet: p, c: '#ffd93b', crit: 0, burnD: s.f_duckburn ? s.burn * 2 * p.power() : 0 }); FX.smoke(this.x, this.y - 8, 4, '210,205,200', 9); }
    if (In.press.special > 0) { if (p.spec <= 0) { In.press.special = 0; this.nS = (this.nS || 0) + 1; this.special(p); } }
    const og = this.ground, ovy = this.vy; W.move(this, dt, this.dropT > 0);
    if (this.ground && !og && ovy > 500) { this.sq = -.3 * clamp(ovy / 1200, 0, 1); Snd.play('land'); FX.smoke(this.x, this.y, 3, '190,180,170', 8); }
    const L = Game.lock; if (L) { this.x = clamp(this.x, L.x0 + 26, L.x1 - 26); }
    if (this.ground && !W.spikesAt(this) && W.at(Math.floor(this.x / T), Math.floor(this.y / T)) === 1) { this.safeT = (this.safeT || 0) + dt; if (this.safeT > .25) { this.safe = { x: this.x, y: this.y }; this.safeT = 0; } }
    if (W.spikesAt(this)) { if (this.inv <= 0) { this.hurt(14, this.x, true); this.vy = -900; } else if (this.ground) this.vy = -700; }
    if (this.y > W.H * T + 120 && !this.remote) { this.hurt(18, this.x, true); if (Game.lead >= 0) { this.x = this.safe.x; this.y = this.safe.y - 4; this.vx = this.vy = 0; this.inv = 1.4; for (const h of this.hist) { h.x = this.x; h.y = this.y; } } }
    const lh = this.hist[this.hist.length - 1]; if (Math.hypot(lh.x - this.x, lh.y - this.y) > 4) { this.hist.push({ x: this.x, y: this.y, f: this.face, g: this.ground }); if (this.hist.length > 160) this.hist.shift(); }
    // aiming and shooting
    p.x = this.x; p.y = this.y; p.face = this.face; p.cd -= dt; let ang = null; const tgt = this.aimT = Game.target(this.x, this.cy, 720, this.face, this.foes);
    if (In.aim !== null) ang = In.aim; else if (In.mouse?.down) { const m = R.toWorld(In.mouse.x, In.mouse.y); ang = Math.atan2(m.y - this.cy, m.x - this.x); } else if (tgt) ang = Math.atan2(tgt.cy - this.cy, tgt.x - this.x);
    if (ang === null) ang = this.face > 0 ? 0 : Math.PI; ang += this.in.err || 0; p.ang = ang; if (In.fire && !this.charge && this.dashT <= 0) { this.face = p.face = Math.cos(ang) >= 0 ? 1 : -1; if (p.cd <= 0) { p.cd = p.d.gun.cd / (s.rate + (Game.sugarT > G.time ? Game.sugarN * s.sugar : 0)); this.shoot(p, this.x, this.cy - 4, ang, 1); } }
    p.set(this.dashT > 0 || this.charge > 0 ? 'attack' : p.flash > 0 ? 'hurt' : !this.ground ? (this.vy < 0 ? 'jump' : 'fall') : Math.abs(this.vx) > 40 ? 'run' : 'idle');
    // bees
    if (s.orbit) { this.orb += dt * 3.4; for (let i = 0; i < s.orbit; i++) { const a = this.orb + i / s.orbit * 6.283, bx = this.x + Math.cos(a) * 96, by = this.cy + Math.sin(a) * 70; for (const e of Game.foes) if (!e.dead && e.active && (e.beeT || 0) < G.time && Math.abs(e.x - bx) < e.w / 2 + 14 && Math.abs(e.cy - by) < e.h / 2 + 14) { e.beeT = G.time + .35; e.take(13 * (s.f_beesting ? 2 : 1) * p.power(), { kx: 60 * Math.cos(a), pet: p, quiet: true }); } } }
  }
  d2(v) { return v; }
  ram(r, dmg, k) { for (const e of this.foes) { if (e.dead || !e.active) continue; if (Math.abs(e.x - this.x) < e.w / 2 + r * .7 && Math.abs(e.cy - this.cy) < e.h / 2 + 50) { if (k === 'shell') { if ((e.shT || 0) > G.time) continue; e.shT = G.time + .3; } else { if (this.hitSet?.has(e)) continue; this.hitSet?.add(e); } e.take(dmg * this.pet.power(), { kx: this.face * 520, ky: -260, pet: this.pet, melee: true, hx: this.x }); Snd.play('melee'); Game.stop(.045); } } for (const q of Game.shots) if (q.team && q.kind === 'ball' && !q.gone && Math.hypot(q.x - this.x, q.y - this.cy) < r + q.r) Game.hitBall(q); const W = Game.w, tx = this.x + this.face * 44; for (const oy of [-20, -60]) W.hitTile(tx, this.y + oy, 30); }
  reflect(r, k) { for (const b of Game.shots) if (this.hostile(b) && Math.hypot(b.x - this.x, b.y - this.cy) < r) { b.team = 0; b.hit = null; b.vx *= -1.2; b.vy *= -1.2; b.dmg *= this.duel ? 1 : 2 * k; b.pet = this.pet; b.c = '#8ff0c0'; b.life = 1; FX.spark(b.x, b.y, 4, '#8ff0c0'); } }
  shoot(p, x, y, ang, mul) {
    const g = p.d.gun, s = p.s, n = g.n + s.proj, air = s.f_airdmg && !this.ground ? 1 + s.f_airdmg : 1, spread = g.n > 1 ? g.spread * (1 + s.proj * .06) : g.spread + s.proj * .07; const ox = x + Math.cos(ang) * 54, oy = y + Math.sin(ang) * 54;
    for (let i = 0; i < n; i++) { const k = n > 1 ? (i / (n - 1) - .5) * 2 : 0; let a = ang + (n > 1 ? k * spread * .5 : 0) + rnd(-.5, .5) * g.spread * .6; const v = g.speed * (g.n > 1 ? rnd(.85, 1.1) : 1); const o = { x: ox, y: oy, dmg: g.dmg * mul * air * p.power(), team: 0, r: g.size, life: g.life, pierce: s.pierce, bounce: s.bounce, pet: p, c: g.color, crit: s.crit, homing: s.homing, follow: mul < 1 };
      if (g.kind === 'grenade') { const t = this.lob(ox, oy, a, v); Object.assign(o, { vx: t.vx, vy: t.vy, grav: 1500, boom: g.boom * s.boom, kind: 'grenade', bounce: 0 }); } else { o.vx = Math.cos(a) * v; o.vy = Math.sin(a) * v; if (s.f_shellboom && g.pierce) o.boom2 = 80 * s.boom; }
      Game.shots.push(o); }
    p.kick = 1; if (mul === 1) { Snd.play(g.sfx); if (g.kick > 4 && !this.ground) this.vx -= Math.cos(ang) * g.kick * 22; Game.shake(g.kick * .5); FX.add({ k: 'fire', x: ox, y: oy, r: 13 + g.kick * 2, life: .06, c: g.color, glow: 1 }); FX.sheet('fx_muzzle', ox, oy, 44 + g.kick * 9, ang); }
  }
  lob(x, y, a, v) { const t = this.aimT && !this.in.aim && !this.in.mouse?.down ? this.aimT : null; if (t && !t.dead) { const T0 = clamp(Math.hypot(t.x - x, t.cy - y) / v, .22, .8); return { vx: (t.x - x + (this.in.err || 0) * 420) / T0 + (t.vx || 0) * .6, vy: (t.cy - y) / T0 - .5 * 1500 * T0 }; } return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260 }; }
  special(p) {
    const hb = Game.bossOn; if (hb && !hb.dead && hb.hug) { hb.hug = false; hb.co = null; hb.stun = 3; hb.weak = 3; hb.vx = 0; FX.num(hb.x, hb.y - hb.h - 60, 'INTERRUPTED', true); Game.shake(14); }
    const s = p.s, id = p.d.special.id; p.spec = p.d.special.cd / (1 + s.cdr); Game.flashCol = p.d.color; Game.flashT = .18; Game.shake(6); const m = p.power() * (1 + s.specdmg);
    if (id === 'charge') { this.charge = .75; this.hitSet = new Set(); this.inv = 1; Snd.play('dog_bark'); if (s.f_partyheal) p.hp = Math.min(p.max, p.hp + p.max * .12); }
    if (id === 'blades') { Snd.play('cat_hiss'); const n = s.f_moreblades ? 18 : 9; for (let i = 0; i < n; i++) { const a = i / n * 6.283; Game.shots.push({ x: this.x, y: this.cy, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760, dmg: 30 * m, team: 0, r: 9, life: 1.3, pierce: 3, bounce: 1, pet: p, c: '#e8f4ff', homing: 3, kind: 'blade', crit: s.crit }); } }
    if (id === 'screech') { Snd.play('screech'); this.inv = Math.max(this.inv, .5); for (let i = 0; i < 4; i++) setTimeout(() => FX.rings.push({ x: this.x, y: this.cy, r: 520, t: 0, life: .55, c: '#ff8a5c' }), i * 70); for (const e of this.foes) if (!e.dead && e.active && Math.hypot(e.x - this.x, e.cy - this.cy) < 520) { const safe = this.duel && (e.inv > 0 || e.safeState); e.take(52 * m, { kx: sign(e.x - this.x) * 420, ky: -200, pet: p }); if (!safe) e.stun = Math.max(e.stun || 0, this.duel ? .7 : e.boss ? .5 : 2.2); } for (const b of Game.shots) if (this.hostile(b) && Math.hypot(b.x - this.x, b.y - this.cy) < 520) { if (s.f_screamreflect) { b.team = 0; b.vx *= -1; b.vy *= -1; b.dmg *= 3; b.pet = p; b.c = '#ff8a5c'; } else b.life = 0; } }
    if (id === 'cluster') { Snd.play('hamster_squeak'); const n = 8 + (s.f_morecluster || 0); for (let i = 0; i < n; i++) Game.shots.push({ x: this.x, y: this.cy, vx: this.face * rnd(60, 760) - (i % 4 === 0 ? this.face * 300 : 0), vy: rnd(-900, -420), dmg: 36 * m, team: 0, r: 11, life: 1.6, grav: 1500, boom: 120 * s.boom, kind: 'grenade', pet: p, c: '#ffb14a', crit: s.crit }); }
    if (id === 'shell') { this.h = STAND; this.shell = this.duel ? 1.8 : 3.2; Snd.play('shell_block'); }
  }
  // Versus: hits come from the other pet. No long safe time after a hit, or fast guns would do nothing.
  take(d, o = {}) {
    if (this.remote) { if (!this.dead && !(this.inv > 0) && !this.safeState) { this.pet.flash = .14; FX.gore(this.x, this.cy, sign(o.kx || 1), clamp(d * .16, 1, 7), .95); FX.num(this.x, this.y - 104, d); Snd.play('hit_flesh'); } return; } // their page decides
    const p = this.pet, q = o.pet; if (this.dead || Game.vs.wait || this.inv > 0 || this.safeState) return; let crit = Math.random() < (o.crit ?? q?.s.crit ?? 0); if (crit) d *= 1.6;
    d /= 1 + p.s.armor; p.hp -= d; p.flash = .14; this.hitAt = G.time; this.vx += (o.kx || 0) * .35; if (o.ky < -100 && this.ground) this.vy += o.ky * .8;
    FX.gore(this.x + rnd(-8, 8), this.cy + rnd(-16, 16), sign(o.kx || 1), clamp(d * .16, 1, 7), .95); FX.num(this.x, this.y - 104, d, crit); Snd.play('hit_flesh'); if (d > 20) Game.shake(5);
    if ((this.cry || 0) < G.time) { this.cry = G.time + .7; Snd.play('pet_hurt_' + p.id); } if (this.in === In) { Game.hurtT = Math.max(Game.hurtT, .16); if (d > 20) navigator.vibrate?.(20); }
    if (p.hp <= 0) Game.vsKO(this);
  }
  hurt(d, sx, env) {
    if (this.duel || this.remote || this.dead) return;
    const p = this.pet; if (Game.over || !p) return; if (this.inv > 0 && !env) return; if (!env && this.safeState) return; const s = p.s;
    if (!env && s.dodge && Math.random() < s.dodge) { FX.num(this.x, this.y - 100, 'dodge', false, '#9fe8ff'); this.inv = .35; return; }
    if (this.bubble > 0 && !env) { this.bubble--; this.bubT = 0; this.inv = .8; FX.rings.push({ x: this.x, y: this.cy, r: 110, t: 0, life: .35, c: '#8fd8ff' }); Snd.play('shell_block'); return; }
    d = Math.min(d * Game.dif.dmg / (1 + s.armor), p.max * Game.dif.maxHit); p.hp -= d; this.inv = .75; p.flash = .25; Game.hurtT = .35; Game.combo = Math.max(0, Game.combo - 4); Game.stat.taken += d; if (Game.bossOn?.def.id === 'remains' && !Game.bossOn.dead) Game.bossOn.writeUp(1); Game.shake(clamp(d * .4, 4, 13)); Game.stop(.05); const dir = sign(this.x - sx); if (!env) { this.vx = dir * 420; this.vy = -330; } FX.gore(this.x, this.cy, dir, 10 + d * .5, .95); FX.num(this.x, this.y - 100, d, false, '#ff5a5a'); Snd.play('pet_hurt_' + p.id); Snd.play('hit_flesh'); navigator.vibrate?.(30);
    if (p.hp <= 0) this.fall(p); else if (p.hp < p.max * .3) { Snd.play('low_health'); Game.bark(p.id, 'low_health'); } else Game.bark(p.id, 'hurt', .25);
  }
  fall(p) {
    if (p.s.f_ninelives && !p.lived) { p.lived = true; p.hp = p.max * .5; this.inv = 2.5; Snd.play('revive'); FX.num(this.x, this.y - 120, 'NINE LIVES', true); return; }
    if (Game.lives > 0) { Game.lives--; p.hp = p.max * .7; this.inv = 2.5; this.shell = this.charge = this.dashT = 0; FX.gore(this.x, this.cy, 1, 20, 1); FX.boom(this.x, this.cy, 150, p.d.color); Snd.play('pet_down'); Snd.play('revive'); FX.num(this.x, this.y - 120, 'BACK UP', true); Game.shake(14); Game.slow = .4; for (const b of Game.shots) if (b.team && Math.hypot(b.x - this.x, b.y - this.cy) < 320) b.life = 0; UI.party(); return; }
    if (Game.reviveLeft > 0) { Game.reviveLeft--; p.hp = p.max * .6; this.inv = 2.5; FX.boom(this.x, this.cy, 160, '#ffd23d'); Snd.play('revive'); FX.num(this.x, this.y - 120, 'NOT TODAY', true); return; }
    p.hp = 0; p.down = true; p.set('die'); this.shell = this.charge = this.dashT = 0; FX.gore(this.x, this.cy, 1, 34, 1); FX.gore(this.x, this.cy, -1, 34, 1); Snd.play('gore'); Snd.play('pet_down'); Game.ghosts.push({ id: p.id, x: this.x, y: this.y, t: 0, f: this.face }); if (p.s.f_deathboom) Game.explode(this.x, this.cy, 320, 260 * p.power(), p); Game.shake(16); Game.slow = .5;
Game.bark(p.id, 'death'); if (Game.pals.length) { this.reviveT = 10; UI.toast('Down. Back up in 10 seconds if someone holds on.'); } else Game.lose();
  }
}
