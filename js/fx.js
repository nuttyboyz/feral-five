// Particles, gore, decals, damage numbers. Looks only: nothing here changes how the game plays.
const GIBS = { meat: ['gib_flesh', 'gib_flesh2', 'gib_bone'], cog: ['gib_gear', 'gib_gear', 'gib_tooth'], bolt: ['gib_wire', 'gib_arm', 'gib_wire'], spring: ['gib_spring', 'gib_spring', 'gib_arm'], eye: ['gib_eye', 'gib_screen', 'gib_eye'], plate: ['gib_plate', 'gib_plate2', 'gib_plate'] };
const FX = {
  p: [], gibs: [], decals: [], nums: [], rings: [], tele: [], glowC: {},
  reset() { this.p = []; this.gibs = []; this.decals = []; this.nums = []; this.rings = []; this.tele = []; },
  add(o) { if (this.p.length > 420) this.p.shift(); this.p.push(Object.assign({ vx: 0, vy: 0, g: 0, life: .5, t: 0, r: 4, c: '#fff', drag: 0 }, o)); },
  sheet(id, x, y, size, rot = 0, a = 1) { const A = G.imgs[id] && G.man.sheets[id].anims.play; if (!A) return false; this.add({ k: 'sheet', id, x, y, r: size, rot, a, life: A.count / A.fps }); return true; },
  spark(x, y, n = 6, c = '#ffd27a', sp = 380) { for (let i = 0; i < n; i++) { const a = rnd(6.28), s = rnd(sp * .3, sp); this.add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 700, life: rnd(.18, .45), r: rnd(1.5, 3), c, glow: 1 }); } },
  smoke(x, y, n = 4, c = '60,56,60', r = 16) { for (let i = 0; i < n; i++) this.add({ k: 'smoke', x: x + rnd(-12, 12), y: y + rnd(-12, 12), vx: rnd(-50, 50), vy: rnd(-110, -20), life: rnd(.5, 1.1), r: rnd(r * .6, r * 1.5), c, drag: 1.5 }); },
  // Snugskin bleeds red; bare metal leaks oil. "reduced" shrinks it, "off" leaves only oil and sparks.
  gore(x, y, dir, amt, flesh) {
    const lvl = setting('gore'), red = flesh > 0 && lvl !== 'off'; const n = Math.round(amt * (lvl === 'full' ? 1 : .4)); if (amt >= 5) this.sheet(red ? 'fx_blood' : 'fx_oil', x + dir * 18, y, clamp(50 + amt * 4, 60, 190) * (lvl === 'full' ? 1 : .6), rnd(-.5, .5) + (dir > 0 ? 0 : Math.PI));
    for (let i = 0; i < n; i++) { const r = red && Math.random() < flesh + .15; const a = (dir > 0 ? 0 : Math.PI) + rnd(-.9, .9), s = rnd(120, 620); this.add({ k: 'drop', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - rnd(260), g: 1700, life: rnd(.5, 1.1), r: rnd(2, r ? 7 : 5), c: r ? (Math.random() < .5 ? '#c3101b' : '#8d0812') : '#17151c', stick: Math.random() < .55 }); }
  },
  gib(x, y, e) {
    const lvl = setting('gore'), n = lvl === 'full' ? clamp(Math.round(e.w * e.h / 520), 5, 22) : 4;
    for (let i = 0; i < n; i++) { if (this.gibs.length > 70) this.gibs.shift(); const meat = lvl !== 'off' && Math.random() < (e.flesh || 0) * .75; this.gibs.push({ x: x + rnd(-e.w / 3, e.w / 3), y: y - rnd(e.h), vx: rnd(-480, 480), vy: rnd(-820, -160), a: rnd(6), va: rnd(-14, 14), r: rnd(7, 12 + e.w * .1), k: meat ? 'meat' : ['plate', 'cog', 'bolt', 'spring', 'eye'][Math.floor(rnd(5))], t: 0, life: rnd(3.5, 6), hue: e.color || '#8d99a8', v: Math.floor(rnd(1000)) }); }
  },
  debris(x, y) { for (let i = 0; i < 6; i++) this.gibs.push({ x, y, vx: rnd(-300, 300), vy: rnd(-450, -80), a: rnd(6), va: rnd(-9, 9), r: rnd(8, 18), k: 'rock', t: 0, life: 2.2, v: 1 }); this.smoke(x, y, 4, '150,130,110', 20); },
  splat(x, y, r, c) { if (this.decals.length > 130) this.decals.shift(); this.decals.push({ x, y, r, c, s: Math.random() * 99 }); },
  boom(x, y, r, c = '#ffb347') { this.rings.push({ x, y, r, t: 0, life: .4, c }); this.add({ k: 'flash', x, y, r: r * 1.5, life: .16, c, glow: 1 }); const art = this.sheet(Math.random() < .5 ? 'fx_explosion' : 'fx_explosion_b', x, y, r * 2.5, rnd(6.28)); for (let i = 0; i < (art ? 5 : 12); i++) { const a = rnd(6.28), s = rnd(60, r * 3); this.add({ k: 'fire', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: rnd(.25, .6), r: rnd(r * .14, r * .34), c, drag: 3, glow: 1 }); } this.smoke(x, y, 6, '48,44,48', r * .3); this.spark(x, y, 10, '#ffe7a8', 640); },
  num(x, y, v, crit, c) { if (this.nums.length > 40) this.nums.shift(); this.nums.push({ x: x + rnd(-14, 14), y, vy: crit ? -190 : -130, t: 0, life: crit ? .85 : .6, v: typeof v === 'number' ? Math.max(1, Math.round(v)) : v, crit, c: c || (crit ? '#ffd23d' : '#fff') }); },
  update(dt) {
    const W = Game.w;
    for (let i = this.p.length; i--;) { const p = this.p[i]; p.t += dt; if (p.t >= p.life) { this.p.splice(i, 1); continue; } p.vy += p.g * dt; if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; } p.x += p.vx * dt; p.y += p.vy * dt; if (p.stick && p.vy > 0 && W && W.solid(Math.floor(p.x / T), Math.floor(p.y / T))) { this.splat(p.x, Math.floor(p.y / T) * T, p.r * rnd(1.6, 3.2), p.c); this.p.splice(i, 1); } }
    for (let i = this.gibs.length; i--;) { const g = this.gibs[i]; g.t += dt; if (g.t > g.life) { this.gibs.splice(i, 1); continue; } if (g.rest) continue; g.vy += 1700 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.a += g.va * dt; if (g.vy > 0 && W && W.at(Math.floor(g.x / T), Math.floor((g.y + g.r * .5) / T)) % 4) { g.y = Math.floor((g.y + g.r * .5) / T) * T - g.r * .5; if (g.k === 'meat' && Math.abs(g.vy) > 200) this.splat(g.x, g.y + g.r * .5, g.r * 1.4, '#8d0812'); g.vy *= -.35; g.vx *= .6; g.va *= .5; if (Math.abs(g.vy) < 60) { g.rest = 1; } } }
    for (const L of [this.nums, this.rings, this.tele]) for (let i = L.length; i--;) { const o = L[i]; o.t += dt; if (o.vy) { o.y += o.vy * dt; o.vy *= 1 - 3 * dt; } if (o.t >= o.life) L.splice(i, 1); }
  },
  glow(c, x, y, r, col, a = 1) { // cached soft light
    let g = this.glowC[col]; if (!g) { g = this.glowC[col] = document.createElement('canvas'); g.width = g.height = 64; const k = g.getContext('2d'), q = k.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, col); q.addColorStop(.35, col + '88'); q.addColorStop(1, col + '00'); k.fillStyle = q; k.fillRect(0, 0, 64, 64); }
    c.globalAlpha = clamp(a, 0, 1); c.drawImage(g, x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
  },
  drawBack(c, v) {
    for (const d of this.decals) { if (d.x < v.x - 60 || d.x > v.x + v.w + 60) continue; if (d.r > 6 && G.imgs.decal_blood) { const s = G.man.sheets.decal_blood, f = Math.floor(d.s) % 4, w = d.r * 4.4; c.globalAlpha = .9; c.drawImage(G.imgs[d.c === '#17151c' ? 'decal_oil' : 'decal_blood'], f * s.cellW, 0, s.cellW, s.cellH, d.x - w / 2, d.y - w * .1, w, w * .3); continue; } c.fillStyle = d.c; c.globalAlpha = .85; c.beginPath(); c.ellipse(d.x, d.y + 2, d.r * 1.5, d.r * .42, 0, 0, 7); c.fill(); if (d.r > 9) { c.fillRect(d.x - d.r * .5, d.y, d.r * .28, d.r * (.6 + (d.s % 1))); c.fillRect(d.x + d.r * .35, d.y, d.r * .2, d.r * (.3 + (d.s * 7 % 1))); } } c.globalAlpha = 1;
    for (const g of this.gibs) { if (g.x < v.x - 40 || g.x > v.x + v.w + 40) continue; c.save(); c.translate(g.x, g.y); c.rotate(g.a); c.globalAlpha = clamp((g.life - g.t) * 2, 0, 1); if (!pic(c, (GIBS[g.k] || [])[g.v % 3], 0, 0, g.r * 2.3)) this.gibShape(c, g); c.restore(); }
  },
  gibShape(c, g) {
    const r = g.r; c.lineWidth = 2; c.strokeStyle = '#15131a';
    if (g.k === 'meat') { c.fillStyle = '#a3131f'; c.beginPath(); c.ellipse(0, 0, r, r * .65, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#e8848a'; c.beginPath(); c.ellipse(-r * .2, -r * .15, r * .4, r * .22, 0, 0, 7); c.fill(); }
    else if (g.k === 'cog') { c.fillStyle = '#9aa5b1'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, q = i % 2 ? r : r * .74; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#2b2a33'; c.beginPath(); c.arc(0, 0, r * .3, 0, 7); c.fill(); }
    else if (g.k === 'eye') { c.fillStyle = '#e9edf2'; c.beginPath(); c.arc(0, 0, r * .7, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#ff3b30'; c.beginPath(); c.arc(r * .2, 0, r * .32, 0, 7); c.fill(); }
    else if (g.k === 'spring') { c.strokeStyle = '#c9d1da'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 7; i++) c.lineTo(-r + i * r / 3, i % 2 ? -r * .4 : r * .4); c.stroke(); }
    else if (g.k === 'bolt') { c.fillStyle = '#c39a4a'; c.fillRect(-r * .6, -r * .2, r * 1.2, r * .4); c.fillRect(-r * .8, -r * .4, r * .4, r * .8); }
    else { c.fillStyle = g.k === 'rock' ? '#75655a' : g.hue; c.beginPath(); c.moveTo(-r, -r * .4); c.lineTo(r * .7, -r * .6); c.lineTo(r, r * .3); c.lineTo(-r * .4, r * .6); c.closePath(); c.fill(); c.stroke(); }
  },
  draw(c, v) {
    for (const p of this.p) { if (p.glow || p.x < v.x - 80 || p.x > v.x + v.w + 80) continue; const k = p.t / p.life; if (p.k === 'sheet') { const s = G.man.sheets[p.id], f = Math.min(s.anims.play.count - 1, Math.floor(p.t * s.anims.play.fps)); c.save(); c.globalAlpha = p.a; c.translate(p.x, p.y); c.rotate(p.rot); const z = p.r / s.cellW; c.scale(z, z); c.drawImage(G.imgs[p.id], (f % s.cols) * s.cellW, Math.floor(f / s.cols) * s.cellH, s.cellW, s.cellH, -s.anchorX, -s.anchorY, s.cellW, s.cellH); c.restore(); } else if (p.k === 'smoke') { c.globalAlpha = .34 * (1 - k); c.fillStyle = `rgb(${p.c})`; c.beginPath(); c.arc(p.x, p.y, p.r * (1 + k * 1.4), 0, 7); c.fill(); } else { c.globalAlpha = 1; c.fillStyle = p.c; const l = clamp(Math.hypot(p.vx, p.vy) / 400, 1, 2.2); c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx)); c.beginPath(); c.ellipse(0, 0, p.r * l, p.r / l, 0, 0, 7); c.fill(); c.restore(); } }
    c.globalAlpha = 1; c.globalCompositeOperation = 'lighter';
    for (const p of this.p) { if (!p.glow) continue; const k = 1 - p.t / p.life; if (p.k === 'spark') { c.strokeStyle = p.c; c.globalAlpha = k; c.lineWidth = p.r; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); c.stroke(); } else this.glow(c, p.x, p.y, p.r * (p.k === 'fire' ? 1.6 + (1 - k) : 1), p.c, k); }
    for (const r of this.rings) { const k = r.t / r.life; c.globalAlpha = 1 - k; c.strokeStyle = r.c; c.lineWidth = 14 * (1 - k) + 1; c.beginPath(); c.arc(r.x, r.y, r.r * Math.sqrt(k), 0, 7); c.stroke(); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  },
  drawTele(c) {
    for (const t of this.tele) { const k = t.t / t.life; c.globalAlpha = (t.hot ? .5 : .25) + .3 * k; c.fillStyle = '#ff2b3d'; c.strokeStyle = t.hot ? '#ffe14a' : '#ff8a8a'; c.lineWidth = t.hot ? 4 : 2; if (t.k === 'circle') { c.beginPath(); c.arc(t.x, t.y, t.r, 0, 7); c.stroke(); c.beginPath(); c.arc(t.x, t.y, t.r * k, 0, 7); c.fill(); } else if (t.k === 'rect') { c.strokeRect(t.x, t.y, t.w, t.h); c.fillRect(t.x, t.y + t.h * (1 - k), t.w, t.h * k); } else if (t.k === 'line') { c.lineWidth = 2 + 5 * k; c.beginPath(); c.moveTo(t.x, t.y); c.lineTo(t.x + Math.cos(t.a) * t.r, t.y + Math.sin(t.a) * t.r); c.stroke(); } } c.globalAlpha = 1;
  },
  drawNums(c) { c.textAlign = 'center'; for (const n of this.nums) { const k = n.t / n.life; c.globalAlpha = k > .6 ? (1 - k) / .4 : 1; c.font = `${n.crit ? 34 : 23}px "Bowlby One",Impact,sans-serif`; c.lineWidth = 6; c.strokeStyle = '#120c16'; c.lineJoin = 'round'; c.strokeText(n.v, n.x, n.y); c.fillStyle = n.c; c.fillText(n.v, n.x, n.y); } c.globalAlpha = 1; }
};
