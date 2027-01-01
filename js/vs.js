// Versus: one pet against another, and online up to five, each for themselves. First to two rounds wins. Levels, skills and power-ups are left out so every match is even.
const VS_TUNE = { dog: { hp: 540, dmg: .8 }, cat: { hp: 450, dmg: .78 }, parrot: { hp: 500, dmg: 1.25 }, hamster: { hp: 500, dmg: 1.12 }, turtle: { hp: 445, dmg: .58 } }; // health, and damage against the story value
const VS_STAGES = [{ n: 1, name: 'Maple Court' }, { n: 8, name: 'Swipe Left' }]; // story backdrops, one layout each
const VS_COL = ['#ffc23d', '#58d2ff'];
const CPU_LEVEL = { easy: { name: 'Easy', react: .34, err: .3, fire: .5, dodge: .12, spec: .25 }, normal: { name: 'Normal', react: .2, err: .15, fire: .75, dodge: .4, spec: .6 }, hard: { name: 'Hard', react: .1, err: .06, fire: .95, dodge: .75, spec: 1 } };

// Plays a fighter by pressing the same buttons a player has.
class CPU {
  constructor(level) { this.L = CPU_LEVEL[level]; this.mx = this.my = 0; this.fire = this.jumpHeld = false; this.aim = null; this.press = {}; this.err = 0; this.t = 0; this.way = 1; this.hit = In.hit; this.push = In.push; }
  think(me, dt) {
    for (const k in this.press) if ((this.press[k] -= dt) <= 0) delete this.press[k]; if ((this.t -= dt) > 0) return; const L = this.L, P = me.rival, W = Game.w, id = me.pet.id; this.t = L.react * rnd(.7, 1.3);
    const dx = P.x - me.x, dy = P.y - me.y, d = Math.hypot(dx, dy), to = sign(dx), R0 = Game.lock, want = { dog: 150, cat: 340, parrot: 380, hamster: 360, turtle: 360 }[id], see = W.sight({ x: me.x, y: me.cy }, { x: P.x, y: P.cy });
    if (Math.random() < .2) this.way *= -1; if (me.x < R0.x0 + 130) this.way = 1; else if (me.x > R0.x1 - 130) this.way = -1;
    const near = Math.abs(dx); this.mx = near > want + 90 || !see ? to : near < want - 110 && id !== 'dog' ? (to > 0 ? me.x < R0.x0 + 90 : me.x > R0.x1 - 90) ? to : -to : this.way; this.my = 0; this.err = rnd(-L.err, L.err);
    this.fire = see && d < { dog: 430, cat: 700, parrot: 700, hamster: 660, turtle: 700 }[id] && Math.random() < L.fire;
    // moving up, down and over things
    const up = dy < -110, jump = () => { this.push('jump'); this.jumpHeld = true; }; this.jumpHeld = me.vy < 0 || (id === 'parrot' && dy < 60);
    if (me.ground) { if (dy > 110 && me.onThin && Math.random() < .5) { this.my = 1; this.push('jump'); } else if ((up && Math.random() < .55) || me.wall || Math.random() < .07) jump(); } else if (me.vy > -120 && up && Math.random() < .6) jump();
    // getting out of the way
    const b = Game.shots.find(b => me.hostile(b) && Math.hypot(b.x - me.x, b.y - me.cy) < 300 && (me.x - b.x) * b.vx > 0); if (b && Math.random() < L.dodge * .5) { if (Math.random() < .5 && me.dashCd <= 0) { this.mx = b.boom ? -to : this.mx; this.push('dash'); } else if (me.ground && !b.boom && b.y < me.y - 46 && Math.random() < .5) { this.my = 1; this.t = .3; } else if (me.ground) jump(); }
    if (me.dashCd <= 0 && near < 210 && Math.abs(dy) < 70 && ['dog', 'turtle'].includes(id) && Math.random() < L.dodge * .6) { this.mx = to; this.push('dash'); }
    if (me.pet.spec <= 0 && Math.random() < L.spec * .5 && { dog: near < 480 && Math.abs(dy) < 80, cat: d < 520, parrot: d < 430, hamster: near > 90 && near < 560 && dy > -90, turtle: !!b || d < 220 }[id]) { this.mx = to; me.face = to; this.push('special'); }
  }
}

Object.assign(Game, {
  // o: a and b are pets, cpu is a level or nothing, stage is a story stage number, net is set for an online match
  async vsStart(o) {
    this.mode = 'vs'; this.vsO = o; this.seed = Math.random() * 4294967296 >>> 0; this.n = o.stage; this.stage = G.data.stages[this.n - 1]; this.dif = { ...G.data.config.difficulty.normal, id: 'normal' }; this.ups = {}; this.runLvl = 1; this.runXp = this.score = this.combo = this.comboT = 0; this.over = false; this.stat = { kills: 0, dealt: 0, taken: 0, freed: 0, chests: 0 }; In.split = !o.cpu && !o.net; In.press = {};
    this.rng = new RNG(this.seed); this.w = new World(this.n, this.rng, 'vs'); this.lock = this.w.ring; this.vs = { score: [0, 0], round: 0, wait: true }; this.vsRound();
    this.busy = true; const slow = setTimeout(() => UI.screen('<div class="wrap"><h2 style="text-align:center">Chalking the ring</h2></div>'), 350); await needSheets(stageArt(this.n, 'vs'), true); this.busy = false; clearTimeout(slow); if (o.net && !Net.on) return;
    UI.close(); R.stage(); R.camera(0); UI.hud(true); UI.vsHud(); Snd.music('world' + this.w.world); Snd.intensity(1); G.state = 'play';
  },
  vsRound() {
    const V = this.vs, o = this.vsO, W = this.w, N = o.net ? o.list : [{ pet: o.a }, { pet: o.b }]; FX.reset(); Object.assign(this, { foes: [], shots: [], drops: [], arcs: [], lasers: [], zaps: [], ghosts: [], freed: [], chests: [], humans: [], arena: null, bossOn: null, bossIntro: false, rule: null, slow: 0, stopT: 0, shakeV: 0, hurtT: 0, flashT: 0, bubble: null, pending: 0, cleared: false, stageT: 0, mates: [] });
    const spots = W.spots(N.length), mine = o.net ? N.findIndex(q => q.me) : 0, make = (q, i) => { const p = new Pet(q.pet), s = spots[i], left = s.x > (W.ring.x0 + W.ring.x1) / 2, far = o.net && i !== mine, f = new Player(s.x, s.y, far ? Net.input() : o.net || !i ? In : o.cpu ? (this.cpu ||= new CPU(o.cpu)) : In2, p); p.owner = f; f.side = i; f.duel = true; f.pid = q.id; f.peer = q.peer; f.face = p.face = left ? -1 : 1; f.inv = 0; f.remote = far; f.col = q.col || VS_COL[i]; f.tag = o.net ? (far ? p.d.name.toUpperCase() : 'YOU') : i ? (o.cpu ? 'CPU' : 'P2') : o.cpu ? 'YOU' : 'P1'; p.x = s.x; p.y = s.y; p.ang = left ? Math.PI : 0; return f; };
    this.cpu = null; this.fighters = []; this.fighters = N.map(make); this.P = this.fighters[mine]; this.party = [this.P.pet]; this.lead = 0; V.round = o.net ? o.r : V.round + 1; V.q = o.net ? o.q : V.round; if (o.net) V.score = N.map(q => o.sc[q.id] || 0); V.wait = true; V.ph = 'count'; V.t = 3.2; V.last = 4; V.time = 75;
  },
  stepVs(dt) {
    const V = this.vs; if (this.slow > 0) { this.slow -= dt; dt *= .35; } this.stageT += dt; this.hurtT -= dt; this.flashT -= dt; this.shakeV *= 1 - 7 * dt;
    if (this.cpu) this.cpu.think(this.fighters[1], dt); for (const f of this.fighters) if (!f.dead) f.update(dt); this.stepShots(dt); FX.update(dt); for (const g of this.ghosts) g.t += dt; for (let i = this.arcs.length; i--;) if ((this.arcs[i].t -= dt) <= 0) this.arcs.splice(i, 1);
    V.t -= dt;
    if (V.ph === 'count') { const n = Math.ceil(V.t - .2); if (n !== V.last) { V.last = n; if (n > 0) { UI.banner(n === 3 ? `Round ${V.q}` : String(n), ''); Snd.play('ui_tap'); } else { UI.banner('Fight!', ''); Snd.play('wave_start'); V.ph = 'fight'; V.wait = false; } } }
    else if (V.ph === 'fight') { V.time -= dt; if (V.time <= 0 && !this.vsO.net) { const [a, b] = this.fighters.map(f => f.pet.hp / f.pet.max); this.vsAward(Math.abs(a - b) < .005 ? -1 : a > b ? 0 : 1, true); } }
    else if (V.t <= 0 && !this.vsO.net) { if (Math.max(...V.score) >= 2) this.vsEnd(); else this.vsRound(); }
  },
  // A pet has run out of health. Online, each page reports its own pet, and the host keeps the score.
  vsKO(f) {
    if (f.pet.down) return; const p = f.pet; p.hp = 0; p.down = true; f.shell = f.charge = f.dashT = 0; FX.gore(f.x, f.cy, 1, 34, 1); FX.gore(f.x, f.cy, -1, 34, 1); Snd.play('gore'); Snd.play('pet_down'); this.ghosts.push({ id: p.id, x: f.x, y: this.w.floorBelow(f.x, f.y - 10), t: 0, f: f.face }); this.shake(16); this.slow = .6;
    if (this.vs.ph === 'fight' && !this.vsO.net) this.vsAward(1 - f.side); else if (this.vsO.net && f === this.P && this.fighters.filter(q => !q.pet.down).length > 1) UI.toast('You are out. Watch the rest of the round.');
  },
  vsAward(w, time) { const V = this.vs; if (V.ph === 'over' || (V.ph !== 'fight' && !this.vsO.net)) return; V.wait = false; V.ph = 'over'; V.t = 2.8; V.won = w; V.timed = !!time; if (w >= 0) V.score[w]++; UI.banner(w < 0 ? 'Draw' : time ? 'Time' : 'Knockout', w < 0 ? 'Nobody takes it' : `${this.fighters[w].pet.d.name} takes round ${V.q}`); Snd.play('wave_clear'); },
  vsEnd(won) { const V = this.vs, w = won ?? (V.score[0] >= 2 ? 0 : 1), me = this.P.side; G.state = 'menu'; Snd.intensity(0); In.split = false; if (this.vsO.cpu || this.vsO.net) { Save.d.vs[w === me ? 'w' : 'l']++; Save.write(); } Snd.music(w === me || (!this.vsO.cpu && !this.vsO.net) ? 'victory' : 'defeat'); UI.vsResult(w); }
});
