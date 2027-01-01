// The copy outside Claude. It gives the game the one thing it asks Claude for, a "room" with the other player in it,
// using PeerJS: its free server introduces two browsers, and then they talk to each other directly.
(() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js', me = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const S = { mine: {}, n: 0, far: null, seen: -1, peer: null, conn: null, mode: null, run: 0, subs: [] };
  const self = () => ({ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: S.mine }), list = () => S.far ? [self(), S.far] : [self()];
  const tell = () => { for (const f of S.subs) f({ peers: list(), joined: [], left: [], updated: [] }); };
  const stop = () => { S.run++; S.mode = null; S.far = null; S.seen = -1; clearTimeout(S.timer); const p = S.peer, c = S.conn; S.peer = S.conn = null; try { c?.close(); } catch { } try { p?.destroy(); } catch { } };
  const link = (c, run) => {
    c.on('open', () => { if (run !== S.run || (S.conn && S.conn !== c)) { c.close(); return; } S.conn = c; clearTimeout(S.timer); S.timer = setTimeout(() => { const q = S.mine.ff?.q; if (run === S.run && !S.far && q) find(q); }, 4000 + Math.random() * 2000); /* nothing heard: try again */ setTimeout(() => { if (run === S.run) S.peer?.disconnect(); }, 1500); }); // frees the waiting spot for the next two players
    c.on('data', m => { if (run !== S.run || S.conn !== c || !m || typeof m !== 'object' || typeof m.id !== 'string' || !(m.n > S.seen)) return; S.seen = m.n; S.far = { peer: m.id.slice(0, 40), by: null, isMe: false, sameTab: false, kind: 'viewer', guest: true, presence: m.p && typeof m.p === 'object' ? m.p : {} }; tell(); });
    c.on('close', () => { if (run !== S.run || S.conn !== c) return; const mode = S.mine.ff?.q; stop(); tell(); if (mode) find(mode); else if (Net.on) Net.lost(); });
  };
  // Whoever comes first holds the waiting spot. Whoever finds it taken calls the one who holds it.
  const find = mode => {
    stop(); S.mode = mode; const run = S.run, spot = `feral-five-nuttyboyz-v1-${mode}`, again = ms => { clearTimeout(S.timer); S.timer = setTimeout(() => { if (run === S.run && !S.conn) find(mode); }, ms + Math.random() * 1500); };
    const host = S.peer = new Peer(spot); host.on('connection', c => link(c, run));
    host.on('error', e => {
      if (run !== S.run || S.conn) return; if (e.type !== 'unavailable-id') { again(3000); return; }
      host.destroy(); const p = S.peer = new Peer(); p.on('open', () => { if (run === S.run) link(p.connect(spot, { reliable: false, serialization: 'json' }), run); }); p.on('error', () => { if (run === S.run && !S.conn) again(1500); }); again(9000);
    });
  };
  setInterval(() => { if (S.conn?.open && (S.conn.bufferSize || 0) < 20) try { S.conn.send({ id: me, n: ++S.n, p: S.mine }); } catch { } }, 50);
  const room = {
    peers: list, connected: () => true, onPeers(f) { S.subs.push(f); return () => { S.subs = S.subs.filter(g => g !== f); }; },
    async presence(o) { S.mine = { ...S.mine, ...o }; for (const k in S.mine) if (S.mine[k] === null) delete S.mine[k]; const f = S.mine.ff; if (!f) { if (S.peer || S.conn) setTimeout(() => { if (!S.mine.ff) stop(); }, 200); } else if (f.q && f.q !== S.mode) find(f.q); }
  };
  addEventListener('pagehide', stop);
  const lib = () => new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = no; document.head.append(s); });
  if (!window.claude) window.claude = { use: async n => { if (n !== 'room') return null; await lib(); return room; } };
})();
