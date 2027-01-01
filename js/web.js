// The copy outside Claude. It gives the game the one thing it asks Claude for, a "room" with the other players in it,
// using PeerJS: its free server introduces browsers to each other, and then they talk directly, everyone to everyone.
// Each game has a numbered door. Its host keeps the door, and whoever knocks is told who is inside.
(() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js', NAME = 'feral-five-nuttyboyz-v2', DOORS = 6, MAX = 5;
  const id0 = () => 'ff' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36), wait = ms => new Promise(r => setTimeout(r, ms)), now = () => performance.now(); let S = null, mine = {}, n = 0, tick = 0, still = id0();
  const open = s => [...s.links].filter(([, L]) => L.some(c => c.open)).map(([id]) => id), spot = (s, k) => `${NAME}-${s.mode}-${k}`;
  const end = () => { const s = S; S = null; still = id0(); if (!s) return; try { s.door?.destroy(); } catch { } try { s.main?.destroy(); } catch { } };
  const keep = p => p.on('disconnected', () => setTimeout(() => { try { if (!p.destroyed) p.reconnect(); } catch { } }, 1500)); // the introducer hung up; running games do not need it, newcomers do
  const wire = (s, c) => {
    const id = c.peer; c.on('open', () => { if (s !== S || (s.links.size >= 9 && !s.links.has(id))) { c.close(); return; } const L = s.links.get(id) || []; L.push(c); s.links.set(id, L); });
    c.on('data', m => { if (s !== S || !m || typeof m !== 'object' || !(m.n > (s.seen[id] || 0))) return; s.seen[id] = m.n; s.far[id] = { peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: true, presence: m.p && typeof m.p === 'object' ? m.p : {} }; if (Array.isArray(m.l)) for (const q of m.l.slice(0, 8)) if (typeof q === 'string' && q.length < 60 && q.startsWith('ff') && q !== s.me && !s.links.has(q)) { const t = s.heard[q] ||= now(); if (s.me < q || now() - t > 5000) dial(s, q); } });
    const off = () => { const L = (s.links.get(id) || []).filter(x => x !== c); if (L.length) s.links.set(id, L); else { s.links.delete(id); delete s.far[id]; } }; c.on('close', off); c.on('error', off);
  };
  const dial = (s, id) => { if (id === s.me || s.links.has(id) || s.dialed[id] > now() - 8000 || s.main.disconnected) return; s.dialed[id] = now(); const c = s.main.connect(id, { reliable: false, serialization: 'json' }); if (c) wire(s, c); };
  // Try to take a door. Taken already means there is a game behind it.
  const claim = (s, k) => new Promise(ok => { const p = new Peer(spot(s, k)); let done = false; const fin = v => { if (done) return; done = true; if (!v) try { p.destroy(); } catch { } ok(v); }; p.on('connection', c => c.on('open', () => { const L = open(s); try { c.send({ ids: [s.me, ...L], full: L.length + 1 >= MAX }); } catch { } setTimeout(() => c.close(), 2000); })); p.on('open', () => { if (s !== S) { done = true; p.destroy(); ok(null); } else fin(p); }); p.on('error', e => { if (e.type === 'unavailable-id' || !done) fin(null); }); keep(p); setTimeout(() => fin(null), 8000); });
  const knock = (s, k) => new Promise(ok => { const c = s.main.connect(spot(s, k), { reliable: true, serialization: 'json' }); let done = false; const fin = v => { if (done) return; done = true; ok(v); setTimeout(() => { try { c?.close(); } catch { } }, 300); }; c?.on('data', m => fin(m && Array.isArray(m.ids) ? { ids: m.ids.filter(q => typeof q === 'string' && q.length < 60).slice(0, 8), full: !!m.full } : null)); c?.on('error', () => fin(null)); setTimeout(() => fin(null), 5000); });
  const enter = async (s, ids) => { for (const q of ids) dial(s, q); for (let i = 0; i < 60 && s === S && !open(s).length; i++) await wait(100); return s === S && open(s).length > 0; };
  const search = async (s, order) => {
    let free = null; for (const k of order) {
      if (s !== S) return; if (open(s).length) { free?.p.destroy(); s.k = s.hinted ?? k; s.ok = true; return; } const p = await claim(s, k); if (s !== S) { p?.destroy(); return; }
      if (p) { if (free) { p.destroy(); break; } free = { k, p }; continue; } // one free door can hide a game behind the next, so look at two
      const r = await knock(s, k); if (r && !r.full && await enter(s, r.ids)) { free?.p.destroy(); s.k = k; s.ok = true; return; }
    }
    if (s !== S) { free?.p.destroy(); return; } if (free) { s.k = free.k; s.door = free.p; s.ok = true; } else setTimeout(() => { if (s === S) search(s, order); }, 3000);
  };
  const room = {
    peers: () => [{ peer: S?.me || still, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine }, ...(S ? open(S).map(id => S.far[id]).filter(Boolean) : [])],
    connected: () => true, onPeers: () => () => { }, settled: () => !!S?.ok, end, hint: () => S && { k: S.k, ids: open(S) },
    async presence(o) { mine = { ...mine, ...o }; for (const k in mine) if (mine[k] === null) delete mine[k]; },
    find(mode, hint) {
      end(); const s = S = { mode, me: id0(), k: 0, links: new Map(), far: {}, seen: {}, heard: {}, dialed: {}, ok: false, door: null, probe: now() + 12000 }, k0 = Number.isInteger(hint?.k) ? clamp(hint.k, 0, DOORS - 1) : 0, order = [k0, ...Array.from({ length: DOORS }, (_, i) => i).filter(i => i !== k0)]; s.main = new Peer(s.me); keep(s.main); s.main.on('connection', c => wire(s, c));
      s.main.on('open', () => { if (s !== S || s.began) return; s.began = true; if (hint?.ids?.length) { s.hinted = k0; for (const q of hint.ids.slice(0, 5)) if (typeof q === 'string') dial(s, q); } search(s, order); }); s.main.on('error', e => { if (s === S && !s.began && e.type !== 'peer-unavailable') setTimeout(() => { if (s === S && !s.began) room.find(mode, hint); }, 4000); });
    },
    next() { if (S) room.find(S.mode, { k: (S.k + 1) % DOORS }); },
    // The host keeps the door, so newcomers find the game. Someone waiting alone also looks behind the other doors now and then.
    async door(host, alone) {
      const s = S; if (!s?.ok || host === null || s.busy) return; if (!host) { if (s.door) { s.door.destroy(); s.door = null; } return; } const t = now(); s.busy = true;
      try {
        if (!s.door && t > (s.retry || 0)) { s.retry = t + 3000; const p = await claim(s, s.k); if (p && s === S) s.door = p; else if (s === S) { const r = await knock(s, s.k); if (r) for (const q of r.ids) dial(s, q); } }
        else if (alone && t > s.probe) { s.probe = t + 12000; for (const k of [0, 1, 2]) { if (k === s.k || s !== S || open(s).length) continue; const p = await claim(s, k); if (p) { p.destroy(); continue; } const r = await knock(s, k); if (r && !r.full && await enter(s, r.ids)) break; } }
      } finally { s.busy = false; }
    }
  };
  setInterval(() => { const s = S; if (!s) return; const m = { n: ++n, p: mine }; if (++tick % 20 === 0) m.l = open(s); for (const L of s.links.values()) { const c = L.find(c => c.open); if (c && (c.dataChannel?.bufferedAmount || 0) < 65536) try { c.send(m); } catch { } } }, 50);
  addEventListener('pagehide', end);
  const lib = () => new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = no; document.head.append(s); });
  if (!window.claude) window.claude = { use: async n => { if (n !== 'room') return null; await lib(); return room; } };
})();
