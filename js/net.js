// Online play for two. Everyone with the page open shares one room; the queue and the game both travel as each page's "presence" in it.
// Each page runs its own copy of the game. You decide what hits you; damage to robots is added up from both sides. So a lost message never breaks a match.
const Net = {
  room: null, on: false, host: false, q: null, pub: {}, skip: {}, k: 0,
  in: { mx: 0, my: 0, fire: false, jumpHeld: false, aim: null, press: {}, hit: In.hit, push: In.push },
  async init() { try { if (!window.claude?.use) return; const r = await claude.use('room'); if (!r) return; r.onPeers(c => this.peers(c.peers), () => { this.room = null; if (this.on) this.lost(); }); this.room = r; setInterval(() => { if (this.q) this.match(); else if (this.on) this.send(); }, 50); } catch { } },
  put(o) { Object.assign(this.pub, o); this.room?.presence({ ff: { ...this.pub } }).catch(() => { }); },
  get list() { return (this.room?.peers() || []).filter(p => !p.sameTab && p.kind === 'viewer' && p.presence?.ff); },
  get me() { return this.room?.peers().find(p => p.sameTab)?.peer; },
  waiting(mode) { return this.list.filter(p => p.presence.ff.q === mode).length; },
  // --- the queue
  queue(mode, who) { this.leave(); this.q = { mode, who, t: 0 }; this.skip = {}; this.pub = {}; this.put({ q: mode, w: who, i: null, a: null }); },
  // The page with the lower label invites, the other accepts, and then the inviter hosts.
  match() {
    const q = this.q, me = this.me; if (!q || !me) return; const now = performance.now(), L = this.list.filter(p => p.presence.ff.q === q.mode || p.presence.ff.m?.g === me), pub = this.pub;
    const go = L.find(p => p.presence.ff.m?.g === me && p.peer === pub.a && p.presence.ff.m.o === q.mode); if (go) { this.begin(go, go.presence.ff.m, false); return; }
    const inv = L.filter(p => p.presence.ff.i === me && p.peer < me).sort((a, b) => a.peer < b.peer ? -1 : 1)[0]; if (inv) { if (pub.a !== inv.peer) { q.at = now; this.put({ a: inv.peer, i: null }); } return; }
    if (pub.a && now - q.at > 1500) this.put({ a: null }); if (pub.a) return;
    const cur = pub.i && L.find(p => p.peer === pub.i); if (cur?.presence.ff.a === me) { const m = { g: cur.peer, o: q.mode, s: Math.random() * 4294967296 >>> 0, n: VS_STAGES[Math.floor(Math.random() * VS_STAGES.length)].n, d: setting('difficulty') }; this.put({ q: null, i: null, m }); this.begin(cur, m, true); return; }
    if (pub.i && (!cur || now - q.it > 4000)) { this.skip[pub.i] = now + 6000; this.put({ i: null }); }
    if (!pub.i) { const c = L.filter(p => p.peer > me && !(this.skip[p.peer] > now) && (!p.presence.ff.a || p.presence.ff.a === me)).sort((a, b) => a.peer < b.peer ? -1 : 1)[0]; if (c) { q.it = now; this.put({ i: c.peer }); } }
  },
  begin(p, m, host) {
    const mine = this.q.who, c = v => clamp(Math.floor(Number(v)) || 0, 0, 4), theirs = c(p.presence.ff.w); this.q = null; Object.assign(this, { on: true, host, peer: p.peer, mode: m.o, them: theirs, last: -1, seen: performance.now(), cnt: null, far: null, ready: 0, ba: null }); this.put({ q: null, i: null, a: null, w: mine }); Snd.play('wave_start');
    Online.name(p.by).then(n => { this.name = n; if (this.on && Game.mode === 'vs') UI.vsHud(); });
    if (m.o === 'vs') { const [a, b] = host ? [mine, theirs] : [theirs, mine], n = VS_STAGES.some(s => s.n === m.n) ? m.n : 1; Game.vsStart({ a: PETS[a], b: PETS[b], stage: n, net: true }); }
    else { UI.close(); Game.start('coop', { lead: mine, seed: Number(m.s) >>> 0, dif: G.data.config.difficulty[m.d] ? m.d : 'normal' }); }
  },
  leave() { this.q = null; this.on = false; this.name = null; this.pub = {}; this.far = null; Game.overlay = false; this.room?.presence({ ff: null }).catch(() => { }); },
  lost() { const was = this.mode, over = G.state === 'menu' && Game.mode === 'vs' && !Game.busy; this.leave(); if (was === 'vs') { if (!over) { G.state = 'menu'; UI.vsGone(); } return; } Game.mate = null; if (this.ready) { this.ready = 0; UI.close(); Game.stageStart(); return; } UI.toast('Your partner left. You carry on alone.'); if (Game.P?.dead && !Game.over) Game.P.reviveT = 0; },
  // --- while playing
  peers(L) { if (this.q) { this.match(); return; } if (!this.on) return; const p = L.find(p => p.peer === this.peer); if (p) { const g = p.presence?.ff?.g; if (g) this.recv(g); } },
  send() {
    if (performance.now() - this.seen > 12000) { this.lost(); return; } const P = Game.P; if (!P?.pet || Game.busy) return; const r = v => Math.round(v), p = P.pet, I = Game.overlay || P.dead ? NO_IN : P.in, g = { k: ++this.k, s: [r(P.x), r(P.y), r(P.vx), r(P.vy), P.face, Math.round(p.ang * 100) / 100, r(p.hp), p.max], i: [Math.round(I.mx * 10) / 10, I.my > 0 ? 1 : 0, I.fire ? 1 : 0, I.jumpHeld ? 1 : 0], c: [P.nJ || 0, P.nD || 0, P.nS || 0], dn: P.dead ? 1 : 0 };
    if (this.mode === 'vs') { const V = Game.vs; g.v = [V.round, V.ph === 'over' ? 1 : 0, V.won ?? -1, V.timed ? 1 : 0]; }
    else { const F = Game.foes.filter(e => e.nid && !e.dead); g.n = Game.n; g.pl = G.state === 'play' ? 1 : 0; g.rd = this.ready; const D = F.filter(e => e.mine > 0).slice(0, 40); if (D.length) g.d = D.map(e => [e.nid, r(e.mine)]); g.x = Game.deadIds; const A = Game.w.arenas; g.a = [A.findLastIndex(a => a.state > 0), Game.arena?.i || 0, Game.w.boss?.on ? 1 : 0]; if (this.host) { const B = Game.bossOn; if (B && !B.dead) g.b = [B.bn || 0, B.lastA || '', r(B.x), r(B.y)]; if (this.k % 2) this.fp = F.filter(e => e.active && !e.boss && !(e.spawnT > 0)).slice(0, 24).map(e => [e.nid, r(e.x), r(e.y)]); g.f = this.fp; } }
    this.put({ g });
  },
  recv(g) {
    if (!Array.isArray(g.s) || !(g.k > this.last)) return; this.last = g.k; this.seen = performance.now(); this.far = g; if (Game.busy || !Game.w) return; const num = (v, d = 0) => Number.isFinite(v) ? v : d;
    if (this.mode === 'vs') { const V = Game.vs, v = g.v || []; if (!V || v[0] !== V.round) { if (v[0] > V?.round && !this.host && V.ph === 'over') V.t = 0; return; } const f = Game.fighters.find(f => f.remote); this.body(f, g); if (g.dn && !f.pet.down) Game.vsKO(f); if (!this.host && v[1] && V.ph === 'fight') { if (v[2] === 0 || v[2] === 1) { const l = Game.fighters[1 - v[2]]; if (!v[3] && !l.pet.down) Game.vsKO(l); } Game.vsAward([0, 1].includes(v[2]) ? v[2] : -1, !!v[3]); } return; }
    if (this.ready && this.ready === Game.n && (g.rd >= this.ready || (g.n === Game.n && g.pl))) { this.ready = 0; UI.close(); Game.stageStart(); return; }
    const M = Game.mate; if (!M || g.n !== Game.n || !g.pl) { if (M) M.away = true; return; } M.away = false; this.body(M, g); M.pet.down = !!g.dn; if (G.state !== 'play') return;
    for (const d of g.d || []) { const e = Game.foes.find(e => e.nid === d[0] && !e.dead); if (e && !(e.spawnT > 0) && !e.sleep) { const k = num(d[1]) - (e.theirs || 0); if (k > 0) { e.theirs = d[1]; e.hp -= k; e.flash = .09; e.hitT = 3; e.active = true; if (e.hp <= 0) e.die({}); } } }
    for (const id of g.x || []) { const e = Game.foes.find(e => e.nid === id && !e.dead); if (e) { e.hp = 0; e.spawnT = 0; e.die({}); } }
    const [ai, , bo] = g.a || [-1]; const W = Game.w; if (!Game.P.dead) { if (ai >= 0 && W.arenas[ai]?.state === 0 && !Game.arena) Game.join(W.arenas[ai], M); if (bo && W.boss && !W.boss.on) Game.join(W.boss, M); }
    if (!this.host) { if (g.b && Game.bossOn && !Game.bossOn.dead) { this.ba = g.b; const B = Game.bossOn, dx = num(g.b[2], B.x) - B.x; if (!B.co || Math.abs(dx) > 500) B.x += dx * .15; } for (const f of g.f || []) { const e = Game.foes.find(e => e.nid === f[0] && !e.dead); if (!e || e.spawnT > 0) continue; e.active = true; const dx = num(f[1], e.x) - e.x, dy = num(f[2], e.y) - e.y, far = Math.hypot(dx, dy) > 260; if (far) { e.x = f[1]; e.y = f[2]; } else { e.x += dx * .25; if (e.fly) e.y += dy * .25; } } }
  },
  // Put the other player's pet where their page says it is, and press the same buttons.
  body(f, g) {
    const s = g.s.map(v => Number.isFinite(v) ? v : 0), i = g.i || [], I = this.in, c = g.c || [], dx = s[0] - f.x, dy = s[1] - f.y; if (Math.hypot(dx, dy) > 220) { f.x = s[0]; f.y = s[1]; } else { f.x += dx * .35; f.y += dy * .35; } f.vx = s[2]; f.vy = s[3]; if (Math.abs(s[4]) === 1) f.face = s[4]; f.pet.max = Math.max(1, s[7]); f.pet.hp = clamp(s[6], g.dn ? 0 : 1, f.pet.max);
    I.mx = clamp(i[0] || 0, -1, 1); I.my = i[1] ? 1 : 0; I.fire = !!i[2]; I.jumpHeld = !!i[3]; I.aim = s[5]; const was = f.cnt || c; f.cnt = c; if (c[0] > was[0]) I.push('jump'); if (c[1] > was[1]) { f.dashCd = 0; I.push('dash'); } if (c[2] > was[2]) { f.pet.spec = 0; I.push('special'); }
  },
  tick(dt) { const p = this.in.press; for (const k in p) if ((p[k] -= dt) <= 0) delete p[k]; }
};

Object.assign(Game, {
  // Who a robot goes for: the closest pet that is still up.
  prey(e) { const P = this.P, M = this.mate; if (!M || M.dead || M.away) return P; if (P.dead) return M; return Math.hypot(M.x - e.x, M.y - e.y) < Math.hypot(P.x - e.x, P.y - e.y) ? M : P; },
  // One of the two walked into a fight, so bring the other along.
  join(a, M) { const P = this.P; if (!(P.x > a.x0 + 40 && P.x < a.x1 - 40 && Math.abs(P.y - a.y) < 700)) { P.x = clamp(M.x, a.x0 + 60, a.x1 - 60); P.y = a.y - 4; P.vx = P.vy = 0; P.inv = 1.5; FX.rings.push({ x: P.x, y: P.cy, r: 150, t: 0, life: .4, c: P.pet.d.color }); UI.toast('Pulled in to help'); } if (a === this.w.boss) { a.on = true; this.lock = a; this.bossStart(a); } else { a.state = 1; this.arena = a; this.lock = a; Snd.intensity(1); } },
  // Out of lives, but the other one is still fighting.
  waitRevive(dt) { const P = this.P, M = this.mate; if (M?.dead) { this.lose(); return; } P.reviveT -= dt; if (P.reviveT > 0) return; const p = P.pet; p.down = false; p.hp = p.max * .6; P.inv = 2.5; if (M) { P.x = M.x; P.y = M.y; } P.vx = P.vy = 0; Snd.play('revive'); FX.boom(P.x, P.cy, 150, p.d.color); }
});
