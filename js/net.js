// Online play for up to five, one for each pet. People drop into a game that is already going, and whoever leaves can jump back in.
// Every page shares one "presence" object with the others. One page is the host: it keeps the list of seats (R). If it goes, the next in line takes over.
// Each page runs its own copy of the game. You decide what hits you; damage to robots is added up from everyone. So a lost message never breaks a game.
const NET_COL = ['#ffc23d', '#58d2ff', '#ff6f61', '#ffa8dc', '#8be36b']; // one colour for each pet
const NET_GONE = 12000, NET_ID = () => 'p' + Math.random().toString(36).slice(2, 12);
const num = (v, d = 0) => Number.isFinite(v) ? v : d;
// A seat is [peer, player id, pet, join number, 1 while they are here]. A seat with 0 waits for the player who left.
const Net = {
  room: null, on: false, mode: null, phase: '', host: false, gid: null, pid: null, R: null, ps: {}, pub: {}, k: 0, ep: 1000, ready: 0, leadP: null,
  async init() { try { if (!window.claude?.use) return; const r = await claude.use('room'); if (!r) return; r.onPeers(() => { }, () => { this.room = null; }); this.room = r; setInterval(() => { try { this.step(); } catch (e) { console.error(e); } }, 50); } catch { } addEventListener('pagehide', () => { if (this.on) { this.save(); Save.write(); } }); },
  put(o) { Object.assign(this.pub, o); for (const k in this.pub) if (this.pub[k] === undefined) delete this.pub[k]; this.room?.presence({ ff: { ...this.pub } })?.catch?.(() => { }); },
  get me() { return this.room?.peers().find(p => p.sameTab)?.peer; },
  get seats() { return (this.R?.S || []).filter(s => s[4]).sort((a, b) => a[3] - b[3]); },
  get seat() { const me = this.me; return this.seats.find(s => s[0] === me); },
  name(s) { return s[0] === this.me ? 'You' : this.ps[s[0]]?.name || ''; },
  // --- getting in
  go(mode, who, back = null) {
    this.leave(); const now = performance.now(); Object.assign(this, { on: true, mode, want: back ? back.w : who, back, pid: back?.pid || NET_ID(), phase: 'seek', t0: now, setT: 0, avoid: {}, ps: {}, R: null, host: false, gid: null, ready: 0, vr: 0, vo: 0, cd: 0, start: false, done: false, leadP: null });
    this.pub = {}; this.put({ m: mode, u: this.pid, w: this.want, g: null, k: ++this.k }); this.room.find?.(mode, back?.hint);
  },
  leave() { if (this.on) { this.save(); Save.write(); } const was = this.on; Object.assign(this, { on: false, phase: '', host: false, R: null, gid: null, ps: {}, pub: {}, ready: 0, leadP: null }); Game.overlay = false; Game.mates = []; if (was) { this.room?.presence({ ff: null })?.catch?.(() => { }); this.room?.end?.(); } },
  // What it takes to jump back in, also after the page was closed.
  save() { if (this.done || !this.gid || this.phase !== 'play') return; const g = { gid: this.gid, m: this.mode, pid: this.pid, w: this.seat?.[2] ?? this.want, t: Date.now(), hint: this.room?.hint?.() }; if (this.mode === 'coop') { if (Game.mode !== 'coop' || !Game.party[0]) return; const p = Game.party[0]; Object.assign(g, { s: this.R?.s, d: this.R?.d, ep: Math.max(this.ep, Game.n * 1000), run: { ups: { ...Game.ups }, lvl: Game.runLvl, xp: Game.runXp, score: Game.score, lives: Game.lives, hp: p.down ? .6 : p.hp / p.max, rev: Game.reviveUsed, time: Game.runTime, freed: Game.freedN, stat: { ...Game.stat } } }); } Save.d.net = g; },
  get last() { const b = Save.d.net; return b && Date.now() - b.t < 6 * 36e5 && PETS[b.w] ? b : null; },
  here(peer) { if (peer === this.me) return true; const P = this.ps[peer], now = performance.now(); return !!P?.f && now - P.seen < NET_GONE && now - P.at < 2500; },
  hosts() { return Object.values(this.ps).filter(P => this.here(P.peer) && P.R && P.f.m === this.mode && !(this.avoid[P.R.g] > performance.now())); },
  free(R) { return R.S.filter(s => s[4]).length < PETS.length; },
  // What another page says is never trusted: keep only what fits.
  clean(R) { if (!R || typeof R !== 'object' || typeof R.g !== 'string' || !Array.isArray(R.S)) return null; const v = R.v && typeof R.v === 'object' && Array.isArray(R.v.f) ? { r: num(R.v.r), q: num(R.v.q, 1), n: VS_STAGES.some(s => s.n === R.v.n) ? R.v.n : 1, f: R.v.f.filter(Array.isArray).slice(0, 5).map(f => [String(f[0]).slice(0, 40), clamp(Math.floor(num(f[1])), 0, 4)]), ph: R.v.ph === 'O' ? 'O' : 'F', w: R.v.w == null ? null : String(R.v.w).slice(0, 40), tm: !!R.v.tm, end: !!R.v.end, o: (Array.isArray(R.v.o) ? R.v.o : []).slice(0, 5).map(String), sc: Object.fromEntries(Object.entries(R.v.sc || {}).slice(0, 12).map(([k, n]) => [k.slice(0, 40), clamp(num(n), 0, 2)])), c: num(R.v.c) } : null; return { g: R.g.slice(0, 40), e: num(R.e), S: R.S.filter(Array.isArray).slice(0, 12).map(s => [String(s[0]).slice(0, 60), String(s[1]).slice(0, 40), clamp(Math.floor(num(s[2])), 0, 4), num(s[3]), s[4] ? 1 : 0]), s: num(R.s) >>> 0, d: G.data.config.difficulty[R.d] ? R.d : 'normal', st: R.st === 'P' ? 'P' : 'L', n: clamp(Math.floor(num(R.n, 1000)), 1000, 20999), c: num(R.c), v }; },
  step() {
    if (!this.on || !this.room) return; const now = performance.now(), me = this.me; if (!me) return; const fresh = [];
    for (const p of this.room.peers()) { if (p.sameTab || p.kind !== 'viewer') continue; const f = p.presence?.ff; if (!f || typeof f !== 'object') { const P = this.ps[p.peer]; if (P) P.f = null; continue; } const P = this.ps[p.peer] ||= { peer: p.peer, seen: 0, k: NaN }; P.at = now; if (f.k !== P.k) { P.k = f.k; P.seen = now; P.f = f; P.R = this.clean(f.R); if (P.R && f.g !== P.R.g) P.R = null; fresh.push(P); } if (p.by && P.by !== p.by) { P.by = p.by; Online.name(p.by).then(n => { P.name = n; this.look = ''; }); } }
    if (this.phase === 'seek') this.seek(now); else { this.adopt(now, me); if (this.host) this.lead(now, me); this.follow(now, me, fresh); }
    if (!this.on) return; const o = { k: ++this.k, u: this.pid, w: this.want, g: this.gid, R: this.host && this.R ? JSON.parse(JSON.stringify(this.R)) : undefined, go: this.start ? 1 : undefined, p: this.phase === 'play' ? this.packet() : undefined }; this.put(o); this.room.door?.(this.phase === 'lobby' || this.phase === 'play' ? this.host : null, this.phase === 'lobby' && this.seats.length < 2);
    if (this.phase === 'play' && now - (this.saveT || 0) > 4000) { this.saveT = now; this.save(); Save.write(); } UI.lobbyTick();
  },
  seek(now) {
    const L = this.hosts().filter(P => this.free(P.R)), mine = P => P.R.g === this.back?.gid ? 2 : P.R.S.some(s => s[1] === this.pid) ? 1 : 0, n = P => P.R.S.filter(s => s[4]).length; L.sort((a, b) => mine(b) - mine(a) || n(b) - n(a) || (a.R.g < b.R.g ? -1 : 1));
    const ok = this.room.settled ? this.room.settled() : now - this.t0 > 2200; if (ok && !this.setT) this.setT = now; if (L[0] && (mine(L[0]) === 2 || !this.back || ok)) { this.enter(L[0].R.g, now); return; }
    if (!ok) return; // several people looking at the same moment: the first by name opens the game, the others wait for it
    const wait = now - this.setT, me = this.me, rivals = Object.values(this.ps).filter(P => this.here(P.peer) && P.f.m === this.mode && !P.f.g), heard = !this.room.settled || this.room.peers().length < 2 || Object.keys(this.ps).length > 0; if (wait > 6000 || (heard ? wait > (this.room.settled && this.room.peers().length > 1 ? 700 : 0) && !rivals.some(P => P.peer < me) && !this.hosts().some(P => this.free(P.R)) : wait > 3500)) this.create(now);
  },
  enter(gid, now) { Object.assign(this, { gid, phase: 'join', joinT: now, R: null, host: false }); },
  create(now) {
    const b = this.back, coop = this.mode === 'coop', again = b && coop && b.run; this.gid = b?.gid || NET_ID(); this.host = true; this.born = now; this.phase = 'lobby';
    this.R = { g: this.gid, e: 1, S: [[this.me, this.pid, this.want, 1, 1]], s: again ? b.s >>> 0 : Math.random() * 4294967296 >>> 0, d: again && G.data.config.difficulty[b.d] ? b.d : setting('difficulty'), st: again ? 'P' : 'L', n: again ? clamp(b.ep, 1000, 20999) : 1000, c: 0, v: null };
  },
  // Which list of seats counts: the newest host. With nobody left who hosts, the one who has been here longest takes over.
  adopt(now, me) {
    const L = Object.values(this.ps).filter(P => this.here(P.peer) && P.R?.g === this.gid).map(P => ({ id: P.peer, R: P.R })); if (this.host) L.push({ id: me, R: this.R }); L.sort((a, b) => b.R.e - a.R.e || (a.id < b.id ? -1 : 1));
    if (L[0]) { if (L[0].id !== me) { this.host = false; this.R = L[0].R; } }
    else if (this.R && this.seats.find(s => s[0] === me || (this.here(s[0]) && this.ps[s[0]].f.g === this.gid))?.[0] === me) { this.host = true; this.R = JSON.parse(JSON.stringify(this.R)); this.R.e++; this.born = now; this.vt = now + 3000; this.vt0 = now; this.cd = 0; }
    else if (!this.R && now - this.joinT > 3000) this.reseek(now);
    if (this.phase === 'join' && this.R) { if (this.seat) { this.phase = 'lobby'; const s = this.seat; if (s[2] !== this.want) { UI.toast(`${G.data.pets[PETS[this.want]].name} is taken. You are ${G.data.pets[PETS[s[2]]].name}.`, PETS[s[2]]); this.want = s[2]; } } else if (now - this.joinT > 6000) { this.avoid[this.gid] = now + 20000; this.room.next?.(); this.reseek(now); } }
  },
  reseek(now) { Object.assign(this, { phase: 'seek', gid: null, R: null, host: false, t0: now, setT: 0 }); },
  // --- the host's work
  lead(now, me) {
    const R = this.R; for (const s of R.S) if (s[4] && !this.here(s[0]) || s[4] && s[0] !== me && this.ps[s[0]]?.f.g !== this.gid) s[4] = 0;
    for (const P of Object.values(this.ps)) if (this.here(P.peer) && P.f.g === this.gid && !R.S.some(s => s[4] && s[0] === P.peer)) this.sit(P.peer, String(P.f.u).slice(0, 40), clamp(Math.floor(num(P.f.w)), 0, 4)); if (!this.seat) this.sit(me, this.pid, this.want);
    const A = this.seats, n = A.length, open = R.st === 'L' || (R.v?.ph === 'O' && R.v.end);
    if (open) for (const s of A) { const w = s[0] === me ? this.want : clamp(Math.floor(num(this.ps[s[0]].f.w, s[2])), 0, 4); if (w !== s[2] && !A.some(q => q[2] === w)) s[2] = w; }
    // two waiting rooms at the same moment end up in one, and a waiting room moves into a game that is already going
    if (R.st === 'L' && now - this.born > 600) { const c = P => P.R.S.filter(s => s[4]).length, o = this.hosts().filter(P => P.R.g !== this.gid && PETS.length - c(P) >= n).sort((a, b) => c(b) - c(a))[0]; if (o && (o.R.st === 'P' || c(o) > n || (c(o) === n && o.R.g < this.gid))) { this.enter(o.R.g, now); return; } }
    if (R.st === 'L') { const go = this.start || A.some(s => this.ps[s[0]]?.f.go), min = this.mode === 'vs' ? 2 : 1; if (n < 2) this.cd = 0; else this.cd ||= now + 8000; R.c = this.cd ? Math.max(0, Math.ceil((this.cd - now) / 1000)) : 0; if (n >= min && (go || n === PETS.length || (this.cd && now > this.cd))) { R.st = 'P'; R.c = 0; if (this.mode === 'vs') this.round(now, true); } return; }
    if (this.mode === 'vs') this.referee(now, me, A); else R.n = Math.max(R.n, Math.min(20999, this.ep));
  },
  sit(peer, pid, want) {
    const S = this.R.S, A = this.seats; if (A.length >= PETS.length) return; if (A.some(s => s[1] === pid)) pid = peer; const old = S.find(s => !s[4] && s[1] === pid), taken = A.map(s => s[2]), kept = S.filter(s => !s[4] && s !== old).map(s => s[2]), all = [old ? old[2] : want, want, 0, 1, 2, 3, 4], pet = all.find(w => !taken.includes(w) && !kept.includes(w)) ?? all.find(w => !taken.includes(w)), j = Math.max(0, ...S.map(s => s[3])) + 1;
    this.R.S = S.filter(s => s !== old && (s[4] || s[2] !== pet)); this.R.S.push([peer, pid, pet, j, 1]);
  },
  // Versus: everyone who is here fights, the last one standing takes the round, and two rounds take the match.
  round(now, fresh) { const R = this.R, v = R.v, next = fresh || v.end; R.v = { r: (v?.r || 0) + 1, q: next ? 1 : v.q + 1, n: next ? VS_STAGES[Math.floor(Math.random() * VS_STAGES.length)].n : v.n, f: this.seats.map(s => [s[1], s[2]]), ph: 'F', w: null, tm: false, end: false, o: [], sc: next ? {} : v.sc, c: 0 }; this.vt0 = now; },
  referee(now, me, A) {
    const R = this.R, v = R.v; if (!v) { this.round(now, true); return; }
    if (v.ph === 'O') { v.c = Math.max(0, Math.ceil((this.vt - now) / 1000)); if (now > this.vt) { if (A.length < 2) { R.st = 'L'; R.v = { ...v, f: [], end: true }; this.start = false; this.cd = 0; } else this.round(now, false); } return; }
    const mine = Game.vs?.round === v.r, st = v.f.map(([id]) => { const s = A.find(s => s[1] === id); if (!s && !v.o.includes(id)) v.o.push(id); if (v.o.includes(id)) return { id, up: false, hp: 0 }; if (s[0] === me) return { id, up: !(mine && Game.P.dead), hp: mine ? Game.P.pet.hp / Game.P.pet.max : 1 }; const p = this.ps[s[0]].p; return { id, up: !(p?.v === v.r && p.dn), hp: p?.v === v.r && Array.isArray(p.s) ? num(p.s[6]) / Math.max(1, num(p.s[7], 1)) : 1 }; }), up = st.filter(s => s.up), out = mine && Game.mode === 'vs' ? Game.vs.time <= 0 : now - this.vt0 > 95000;
    if (up.length > 1 && !out) return; let w = up[0]?.id ?? null; if (up.length > 1) { up.sort((a, b) => b.hp - a.hp); w = up[0].hp - up[1].hp < .005 ? null : up[0].id; v.tm = true; } v.ph = 'O'; v.w = w; if (w) v.sc[w] = (v.sc[w] || 0) + 1; v.end = w !== null && v.sc[w] >= 2; this.vt = now + (v.end ? 13000 : 3000);
  },
  // --- everyone
  follow(now, me, fresh) {
    for (const P of fresh) { const p = P.f.p; P.p = P.f.g === this.gid && p && typeof p === 'object' ? p : null; } const s = this.seat; if (!s || !this.R) return; if (this.phase === 'lobby' && this.R.st === 'P') { this.phase = 'play'; this.start = false; this.done = false; if (this.mode === 'coop') this.enterStage(); } if (this.phase !== 'play') return;
    if (this.mode === 'vs') { this.watchVs(now, s); for (const P of fresh) if (P.p) this.hearVs(P); return; }
    const on = this.seats.filter(q => q[0] === me ? G.state === 'play' && !Game.busy && !document.hidden : this.playing(q[0])); const down = q => q[0] === me ? Game.P?.dead : this.ps[q[0]].p.dn; this.leadP = (on.find(q => !down(q)) || on[0])?.[0] || null; this.mates(me); if (!Game.busy && Game.w && G.state === 'play') for (const P of fresh) if (this.playing(P.peer)) this.hear(P);
    const top = Math.max(0, ...this.seats.filter(q => q[0] !== me && this.ps[q[0]]?.p?.pl).map(q => num(this.ps[q[0]].p.ep)));
    if (this.ready && G.state === 'menu' && !Game.busy) { const o = this.seats.filter(q => q[0] !== me && !this.ps[q[0]]?.p?.hd); if (top >= this.ready || o.every(q => num(this.ps[q[0]]?.p?.rd) >= this.ready) || now - this.readyT > 12000) this.hop(Math.max(top, this.ready)); }
    else if (top > this.ep && G.state === 'play' && !Game.busy && !Game.cleared && !Game.over) { this.behind ||= now; if (now - this.behind > 4000) { UI.toast('The others moved on. Catching up.'); this.hop(top); } } else this.behind = 0;
  },
  playing(peer) { const p = this.ps[peer]?.p; return !!(p && p.pl && p.ep === this.ep && this.here(peer)); },
  // True while another page decides what bosses do and when the next wave comes.
  get led() { return this.on && this.mode === 'coop' && !!this.leadP && this.leadP !== this.me; },
  get ba() { return this.ps[this.leadP]?.p?.b || null; },
  // Has the page that decides already moved past this wave?
  waveOpen(ai, i) { const a = this.ps[this.leadP]?.p?.a; return !a || a[0] > ai || (a[0] === ai && (a[1] < 0 || a[1] > i)); },
  // More pets, tougher robots: each hit counts for a little less once there are three or more.
  get share() { const n = this.on && this.mode === 'coop' ? 1 + Game.mates.filter(m => !m.away).length : 1; return 1 / (1 + .45 * Math.max(0, n - 2)); },
  enterStage() {
    const s = this.seat, R = this.R, O = this.seats.filter(q => q[0] !== s[0] && this.ps[q[0]]?.p?.pl).map(q => this.ps[q[0]].p), b = this.back?.gid === this.gid ? this.back : null, ep = Math.max(R.n, ...O.map(p => clamp(num(p.ep), 0, 20999))); this.ep = ep; this.want = s[2]; this.drop = O.length > 0; UI.close(); UI.endTalk(true);
    const lvl = b || !O.length ? 0 : Math.min(...O.map(p => clamp(num(p.l, 1), 1, 60))); Game.start('coop', { lead: s[2], seed: R.s, dif: R.d, n: clamp(Math.floor(ep / 1000), 1, 20), run: b?.run }).then(() => { if (this.on && lvl > 2) Game.catchUp(lvl); }); this.back = null;
  },
  hop(ep) { this.ready = 0; this.behind = 0; this.ep = ep; this.drop = this.seats.some(q => q[0] !== this.me && num(this.ps[q[0]]?.p?.ep) === ep && this.ps[q[0]].p.pl); Game.n = clamp(Math.floor(ep / 1000), 1, 20); Game.over = false; Game.cleared = false; UI.endTalk(true); UI.boss(null); UI.close(); Game.stageStart(); },
  wait(ep) { this.ready = ep; this.readyT = performance.now(); },
  // Everyone went down: play the same stage again, or go back to whoever is still fighting in it.
  again() { const top = Math.max(0, ...this.seats.filter(q => q[0] !== this.me).map(q => { const p = this.ps[q[0]]?.p; return p?.pl && !p.dn ? num(p.ep) : 0; })); if (top >= this.ep) { this.hop(top); return; } this.wait(this.ep + 1); },
  input: () => ({ mx: 0, my: 0, fire: false, jumpHeld: false, aim: null, press: {}, hit: In.hit, push: In.push }),
  // Keep one partner in the game for every other seat.
  mates(me) {
    if (!Game.P) return; const L = Game.mates, seats = this.seats.filter(s => s[0] !== me); for (let i = L.length; i--;) { const M = L[i], s = seats.find(s => s[0] === M.peer && s[3] === M.seat && PETS[s[2]] === M.pet.id); if (!s) { if (!M.away) { FX.boom(M.x, M.cy, 90, M.col); UI.toast(`${M.pet.d.name} left. They can jump back in.`, M.pet.id); } L.splice(i, 1); } }
    for (const s of seats) { let M = L.find(m => m.peer === s[0]); const on = this.playing(s[0]); if (!M) { if (!on) continue; const a = this.ps[s[0]].p.s; if (!Array.isArray(a)) continue; M = new Player(num(a[0]), num(a[1]), this.input(), new Pet(PETS[s[2]], true)); Object.assign(M, { remote: true, away: false, peer: s[0], seat: s[3], col: NET_COL[s[2]] }); M.pet.x = M.x; M.pet.y = M.y; M.pet.owner = null; L.push(M); if (Game.stageT > 3) { FX.boom(M.x, M.cy, 110, M.col); UI.toast(`${M.pet.d.name} jumped in.`, M.pet.id); } } M.away = !on; M.tag = (this.ps[s[0]]?.name || M.pet.d.name).slice(0, 12).toUpperCase(); }
  },
  packet() {
    const r = Math.round, P = Game.P, hd = document.hidden ? 1 : 0, live = G.state === 'play' && !Game.busy && P?.pet && Game.mode === this.mode; if (this.mode === 'vs') { if (!live || !Game.vsO?.net) return { hd }; } else if (!live) return { ep: this.ep, pl: 0, hd, rd: this.ready, l: Game.runLvl || 1 };
    const p = P.pet, I = Game.overlay || P.dead ? NO_IN : P.in, g = { s: [r(P.x), r(P.y), r(P.vx), r(P.vy), P.face, r(p.ang * 100) / 100, r(p.hp), p.max], i: [r(I.mx * 10) / 10, I.my > 0 ? 1 : 0, I.fire ? 1 : 0, I.jumpHeld ? 1 : 0], c: [P.nJ || 0, P.nD || 0, P.nS || 0], dn: P.dead ? 1 : 0, hd }; if (this.mode === 'vs') { g.v = Game.vs.round; return g; }
    const F = Game.foes.filter(e => e.nid && !e.dead), D = F.filter(e => e.mine > 0).slice(0, 40), A = Game.w.arenas, a = A.findLastIndex(a => a.state > 0); Object.assign(g, { ep: this.ep, pl: hd ? 0 : 1, rd: 0, l: Game.runLvl, z: Game.sid, d: D.map(e => [e.nid, r(e.mine)]), x: Game.deadIds.slice(-260), a: [a, a >= 0 && A[a] === Game.arena ? Game.arena.i : -1, Game.w.boss?.on ? 1 : 0] });
    if (!this.led) { const B = Game.bossOn; if (B && !B.dead) g.b = [B.bn || 0, B.lastA || '', r(B.x), r(B.y), r(B.hp)]; if (this.k % 2) this.fp = F.filter(e => e.active && !e.boss && !(e.spawnT > 0)).slice(0, 24).map(e => [e.nid, r(e.x), r(e.y)]); g.f = this.fp; } return g;
  },
  hear(P) {
    const g = P.p, M = Game.mates.find(m => m.peer === P.peer); if (!M || !Array.isArray(g.s)) return; this.body(M, g); M.pet.down = !!g.dn; const W = Game.w, me = Game.P, arr = v => Array.isArray(v) ? v : [], quiet = Game.stageT < 1.5 || this.drop;
    if (this.drop && !g.dn) { this.drop = false; me.x = M.x; me.y = M.y; me.vx = me.vy = 0; me.inv = 3; me.safe = { x: M.x, y: M.y }; R.cam.x = M.x - R.vw / 2; R.cam.y = M.y - R.vh * .62; FX.rings.push({ x: me.x, y: me.cy, r: 150, t: 0, life: .5, c: me.pet.d.color }); }
    const [ai, wi, bo] = arr(g.a); for (let i = 0; i < ai && i < W.arenas.length; i++) if (W.arenas[i].state === 0) W.arenas[i].state = 2; const A = W.arenas[ai]; if (A?.state === 0) { if (wi < 0) A.state = 2; else if (!Game.arena && !me.dead) { A.i = Math.max(0, num(wi) - 1); A.skip = num(wi); Game.join(A, M); } }
    for (const id of arr(g.x)) { const e = Game.foes.find(e => e.nid === id && !e.dead); if (!e) continue; if ((quiet || (Game.arena && Game.arena.skip === Game.arena.i && Game.arena.wt < 1)) && !e.boss) { e.dead = true; Game.deadIds.push(id); } else { e.hp = 0; e.spawnT = 0; e.die({}); } }
    if (bo && W.boss && !W.boss.on && !me.dead) { Game.join(W.boss, M); Game.bossOn.fresh = true; } const B = Game.bossOn;
    for (const d of arr(g.d)) { const e = Array.isArray(d) && Game.foes.find(e => e.nid === d[0] && !e.dead); if (!e || e.spawnT > 0 || e.sleep || e.fresh) continue; const T0 = e.theirs ||= {}, k = num(d[1]) - (T0[g.z] || 0); if (k > 0) { T0[g.z] = d[1]; e.hp -= k; e.flash = .09; e.hitT = 3; e.active = true; if (e.hp <= 0) e.die({}); } }
    if (B?.fresh && !this.led) B.fresh = false; if (P.peer !== this.leadP || this.leadP === this.me) return;
    if (B && !B.dead && Array.isArray(g.b)) { if (B.fresh) { B.fresh = false; B.hp = clamp(num(g.b[4], B.max), 1, B.max); for (const Q of Object.values(this.ps)) for (const d of arr(Q.p?.d)) if (d[0] === B.nid) (B.theirs ||= {})[Q.p.z] = num(d[1]); } const dx = num(g.b[2], B.x) - B.x; if (!B.co || Math.abs(dx) > 500) B.x += dx * .15; }
    for (const f of arr(g.f)) { const e = Array.isArray(f) && Game.foes.find(e => e.nid === f[0] && !e.dead); if (!e || e.spawnT > 0) continue; e.active = true; const fx = num(f[1], e.x), fy = num(f[2], e.y), dx = fx - e.x, dy = fy - e.y; if (Math.hypot(dx, dy) > 260) { e.x = fx; e.y = fy; } else { e.x += dx * .25; if (e.fly) e.y += dy * .25; } }
  },
  watchVs(now, s) {
    const v = this.R.v; if (this.R.st === 'L') { this.phase = 'lobby'; this.start = false; G.state = 'menu'; Snd.intensity(0); UI.hud(false); UI.lobby(); return; } if (!v || Game.busy) return;
    if (v.r !== this.vr) { this.vr = v.r; if (v.f.some(f => f[0] === s[1]) && !v.o.includes(s[1])) { const L = v.f.map(([id, w]) => { const q = this.seats.find(q => q[1] === id); return { id, pet: PETS[w], peer: q?.[0] || '', me: id === s[1], col: NET_COL[w] }; }); UI.close(); if (Game.mode === 'vs' && Game.vsO?.net && Game.n === v.n && G.state === 'play') { Object.assign(Game.vsO, { list: L, r: v.r, q: v.q, sc: v.sc }); Game.vsRound(); UI.vsHud(); } else Game.vsStart({ net: true, list: L, stage: v.n, r: v.r, q: v.q, sc: v.sc }); } else { G.state = 'menu'; UI.hud(false); UI.vsNext(); } return; }
    if (Game.vs?.round !== v.r || Game.mode !== 'vs') return; for (const f of Game.fighters) if (f.remote && !f.pet.down) { const q = this.seats.find(q => q[1] === f.pid); if (!q || v.o.includes(f.pid)) Game.vsKO(f); else { f.peer = q[0]; f.tag = (this.ps[q[0]]?.name || f.pet.d.name).slice(0, 12).toUpperCase(); } }
    if (v.ph === 'O' && this.vo !== v.r) { this.vo = v.r; const w = Game.fighters.findIndex(f => f.pid === v.w); Game.vsAward(w, v.tm); Game.vs.score = Game.fighters.map(f => v.sc[f.pid] || 0); if (v.end) { const r = v.r; setTimeout(() => { if (this.on && this.vr === r && Game.mode === 'vs') Game.vsEnd(w); }, 2600); } }
  },
  hearVs(P) { const g = P.p; if (Game.busy || G.state !== 'play' || Game.mode !== 'vs' || g.v !== Game.vs?.round || !Array.isArray(g.s)) return; const f = Game.fighters.find(f => f.peer === P.peer); if (!f || f.pet.down) return; this.body(f, g); if (g.dn) Game.vsKO(f); },
  // Put another player's pet where their page says it is, and press the same buttons.
  body(f, g) {
    const s = g.s.map(v => num(v)), i = Array.isArray(g.i) ? g.i : [], I = f.in, c = Array.isArray(g.c) ? g.c : [], dx = s[0] - f.x, dy = s[1] - f.y; if (Math.hypot(dx, dy) > 220) { f.x = s[0]; f.y = s[1]; } else { f.x += dx * .35; f.y += dy * .35; } f.vx = s[2]; f.vy = s[3]; if (Math.abs(s[4]) === 1) f.face = s[4]; f.pet.max = Math.max(1, s[7]); f.pet.hp = clamp(s[6], g.dn ? 0 : 1, f.pet.max);
    I.mx = clamp(num(i[0]), -1, 1); I.my = i[1] ? 1 : 0; I.fire = !!i[2]; I.jumpHeld = !!i[3]; I.aim = s[5]; const was = f.cnt || c; f.cnt = c; if (c[0] > was[0]) I.push('jump'); if (c[1] > was[1]) { f.dashCd = 0; I.push('dash'); } if (c[2] > was[2]) { f.pet.spec = 0; I.push('special'); }
  },
  tick(dt) { for (const f of this.mode === 'vs' ? Game.fighters || [] : Game.mates) if (f.remote) { const p = f.in.press; for (const k in p) if ((p[k] -= dt) <= 0) delete p[k]; } }
};

Object.defineProperty(Game, 'pals', { get() { return this.mates.filter(m => !m.away && !m.dead); } }); // partners who are here and still up
Object.assign(Game, {
  mates: [],
  // Who a robot goes for: the closest pet that is still up.
  prey(e) { const P = this.P; if (!this.mates.length) return P; let b = P.dead ? null : P, d = b ? Math.hypot(P.x - e.x, P.y - e.y) : 1e9; for (const M of this.mates) { if (M.away || M.dead) continue; const k = Math.hypot(M.x - e.x, M.y - e.y); if (k < d) { d = k; b = M; } } return b || P; },
  // One of them walked into a fight, so bring the others along.
  join(a, M) { const P = this.P; if (!(P.x > a.x0 + 40 && P.x < a.x1 - 40 && Math.abs(P.y - a.y) < 700)) { P.x = clamp(M.x, a.x0 + 60, a.x1 - 60); P.y = a.y - 4; P.vx = P.vy = 0; P.inv = Math.max(P.inv, 1.5); FX.rings.push({ x: P.x, y: P.cy, r: 150, t: 0, life: .4, c: P.pet.d.color }); if (this.stageT > 2) UI.toast('Pulled in to help'); } if (a === this.w.boss) { a.on = true; this.lock = a; this.bossStart(a); } else { a.state = 1; this.arena = a; this.lock = a; Snd.intensity(1); } },
  // Out of lives, but someone else is still fighting.
  waitRevive(dt) { const P = this.P, M = this.pals[0]; if (!M && this.mates.some(m => !m.away)) { this.lose(); return; } P.reviveT = M ? P.reviveT - dt : 0; if (P.reviveT > 0) return; const p = P.pet; p.down = false; p.hp = p.max * .6; P.inv = 2.5; if (M) { P.x = M.x; P.y = M.y; } P.vx = P.vy = 0; Snd.play('revive'); FX.boom(P.x, P.cy, 150, p.d.color); },
  // Someone new in a late stage gets the power-ups the others have had time to collect.
  catchUp(lvl) { this.runLvl = lvl; for (let i = 1; i < lvl; i++) { const c = this.offer(3).find(p => !p.needs); if (c) this.ups[c.id] = (this.ups[c.id] || 0) + 1; } const p = this.party[0]; p.calc(); p.hp = p.max; UI.toast(`You start at level ${lvl}, with power-ups to match.`, p.id); }
});
