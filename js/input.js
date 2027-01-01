// Touch, keyboard, mouse and gamepad all feed one set of actions.
const In = {
  mx: 0, my: 0, fire: false, jumpHeld: false, aim: null, press: {}, last: 'touch',
  keys: {}, stick: null, fireT: null, touchJump: false, mouse: null,
  hit(a) { if (this.press[a]) { this.press[a] = 0; return true; } return false; },
  push(a) { this.press[a] = .16; },
  init() {
    const map = { Space: 'jump', KeyW: 'jump', ArrowUp: 'jump', KeyK: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyL: 'dash', KeyE: 'special', KeyI: 'special', Escape: 'pause', KeyP: 'pause' };
    addEventListener('keydown', e => { if (!e.code || /^(Audio|Volume|Browser|Power|Media|Unidentified)/.test(e.code) || e.target.closest?.('input,select,textarea')) return; this.last = 'keys'; if (!e.repeat) { if (this.split) { const a = KEYS1[e.code], b = KEYS2[e.code]; if (a) this.push(a); if (b) In2.push(b); } else if (map[e.code]) this.push(map[e.code]); } this.keys[e.code] = true; if (G.state === 'play' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Period', 'Comma'].includes(e.code)) e.preventDefault(); document.body.classList.add('keys'); });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    // Every finger that is down, by its pointer id. A phone sometimes never says that a finger was lifted (a menu opens, the app is switched,
    // a system swipe). So lifting is listened for on the whole page, and the first finger of a new touch clears whatever was left behind.
    const pad = $('pad'), knob = $('knob'), base = $('stick'), held = this.held = new Map();
    const showStick = () => { const s = this.stick = [...held.values()].filter(h => h.stick).at(-1) || null; base.classList.toggle('on', !!s); if (!s) { knob.style.transform = base.style.left = base.style.top = ''; return; } const r = box($('controls')); base.style.left = s.x - r.left + 'px'; base.style.top = s.y - r.top + 'px'; knob.style.transform = `translate(${s.dx * 52}px,${s.dy * 52}px)`; };
    const grab = (e, h) => { held.get(e.pointerId)?.up?.(); held.set(e.pointerId, h); };
    const drop = id => { const h = held.get(id); if (!h) return; held.delete(id); h.up?.(); if (h.stick) showStick(); };
    this.free = () => { for (const id of [...held.keys()]) drop(id); this.stick = this.fireT = null; this.touchJump = false; showStick(); document.querySelectorAll('.act.down').forEach(b => b.classList.remove('down')); };
    const reset = () => { this.keys = {}; this.free(); if (this.mouse) this.mouse.down = false; };
    addEventListener('blur', reset); addEventListener('pagehide', reset); addEventListener('orientationchange', this.free); document.addEventListener('visibilitychange', reset);
    addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; if (e.isPrimary) this.free(); this.last = 'touch'; document.body.classList.remove('keys'); }, true);
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') held.get(e.pointerId)?.move?.(e); }, true);
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerType === 'mouse') { if (this.mouse) this.mouse.down = false; } drop(e.pointerId); }, true);
    for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { if (!e.touches.length) this.free(); }, { capture: true, passive: true });
    // the buttons
    const acts = {}, btn = (id, down, up, move) => { const b = $(id), go = e => { b.classList.add('down'); down(e); grab(e, { up: () => { b.classList.remove('down'); up?.(); }, move }); }; acts[id] = go; b.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType === 'mouse') e.stopPropagation(); go(e); }); };
    btn('bFire', e => { this.fireT = { x: ex(e), y: ey(e) }; }, () => { this.fireT = null; }, e => { const f = this.fireT; if (!f) return; const dx = ex(e) - f.x, dy = ey(e) - f.y; f.aim = Math.hypot(dx, dy) > 26 ? Math.atan2(dy, dx) : null; });
    btn('bJump', () => { this.push('jump'); this.touchJump = true; }, () => { this.touchJump = false; });
    btn('bDash', () => this.push('dash')); btn('bSpec', () => this.push('special'));
    // everywhere else: the left side is the stick, and a near miss on the right counts for the closest button
    pad.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { this.mouse = { x: ex(e), y: ey(e), down: true }; this.last = 'keys'; document.body.classList.add('keys'); return; }
      const x = ex(e), y = ey(e); let near = null, best = 1e9; for (const id in acts) { const r = box($(id)); if (!r.width) continue; const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2) - r.width / 2; if (d < best) { best = d; near = id; } }
      if (near && best < (x > Screen.w * .55 ? 40 : 0)) { acts[near](e); return; } if (x > Screen.w * .55) return;
      const s = { stick: true, x, y, dx: 0, dy: 0, move: e => { const dx = ex(e) - x, dy = ey(e) - y, d = Math.hypot(dx, dy), k = (d > 52 ? 52 / d : 1) / 52; s.dx = dx * k; s.dy = dy * k; if (this.stick === s) knob.style.transform = `translate(${s.dx * 52}px,${s.dy * 52}px)`; } }; grab(e, s); showStick();
    });
    pad.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (this.mouse || this.last === 'keys')) this.mouse = { x: ex(e), y: ey(e), down: this.mouse?.down }; });
    addEventListener('contextmenu', e => { if (G.state === 'play') e.preventDefault(); });
    for (const el of [pad, ...document.querySelectorAll('.act')]) for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // no zoom, text loupe or page swipe from the controls
    // Menu buttons. A browser makes a click only from the first finger, so with a thumb still on the stick a card or Pause would not react. A tap by any finger counts here.
    const taps = new Map(); let tapped = -1e9;
    addEventListener('pointerdown', e => { const b = e.pointerType !== 'mouse' && e.target.closest?.('button:not(.act)'); if (b) taps.set(e.pointerId, { b, x: e.clientX, y: e.clientY }); }, true);
    addEventListener('pointercancel', e => taps.delete(e.pointerId), true);
    addEventListener('pointerup', e => { const t = taps.get(e.pointerId); taps.delete(e.pointerId); if (!t || !t.b.isConnected || t.b.disabled || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 24) return; tapped = performance.now(); t.b.click(); });
    addEventListener('click', e => { if (e.isTrusted && performance.now() - tapped < 700 && e.detail && e.pointerType !== 'mouse') { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  },
  update(dt) {
    if (!this.stick) this.low = 0; if (!(Game.stopT > 0)) for (const k in this.press) if (this.press[k] > 0) this.press[k] -= dt; else delete this.press[k]; /* a press waits out a hit pause */
    if (this.split) { const k = this.keys, g = pads(); this.mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); this.my = k.KeyS ? 1 : 0; this.fire = !!(k.KeyF || this.mouse?.down); this.aim = null; this.jumpHeld = !!(k.KeyW || k.Space); if (g[1]) this.pad(g[0]); return; }
    const k = this.keys; let mx = 0, my = 0;
    if (k.KeyA || k.ArrowLeft) mx--; if (k.KeyD || k.ArrowRight) mx++; if (k.KeyS || k.ArrowDown) my++;
    this.fire = !!(k.KeyJ || k.KeyF || this.fireT || this.mouse?.down); this.aim = this.fireT?.aim ?? null; this.jumpHeld = !!(k.Space || k.KeyW || k.ArrowUp || k.KeyK || this.touchJump);
    if (this.stick) { mx = Math.abs(this.stick.dx) > .22 ? clamp(this.stick.dx * 1.35, -1, 1) : 0; const { dx, dy } = this.stick, low = this.low; /* crouching takes a clear pull down, and then you can lean sideways to sneak */ my = this.low = dy > (low ? .45 : .7) && dy > Math.abs(dx) * (low ? .6 : 1.25) ? 1 : 0; if (dy < -.6) my = -1; }
    this.mx = mx; this.my = my; const gp = pads()[0]; if (gp) this.pad(gp);
  },
  // Adds a controller on top of whatever the keys say.
  pad(gp) {
    const b = i => gp.buttons[i]?.pressed, was = this.gpWas || {}, now = {}, acts = { 0: 'jump', 1: 'dash', 2: 'dash', 3: 'special', 9: 'pause' };
    for (const i in acts) { now[i] = b(i); if (now[i] && !was[i]) { (acts[i] === 'pause' ? In : this).push(acts[i]); this.last = 'pad'; document.body.classList.add('keys'); } } this.gpWas = now;
    if (Math.abs(gp.axes[0]) > .25) this.mx = gp.axes[0]; if (gp.axes[1] > .6) this.my = 1; if (b(14)) this.mx = -1; if (b(15)) this.mx = 1; if (b(13)) this.my = 1;
    if (b(7) || b(6)) this.fire = true; if (b(0)) this.jumpHeld = true;
    if (Math.hypot(gp.axes[2] || 0, gp.axes[3] || 0) > .45) { this.aim = Math.atan2(gp.axes[3], gp.axes[2]); this.fire = true; }
  }
};

const pads = () => navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g?.connected) : [];
// Two players on one keyboard. Player 1 has the left side, player 2 the right. A lone controller goes to player 2.
const KEYS1 = { KeyW: 'jump', Space: 'jump', KeyG: 'dash', KeyH: 'special', Escape: 'pause', KeyP: 'pause' };
const KEYS2 = { ArrowUp: 'jump', Period: 'dash', Numpad2: 'dash', Slash: 'special', Numpad3: 'special' };
const In2 = {
  mx: 0, my: 0, fire: false, jumpHeld: false, aim: null, press: {}, hit: In.hit, push: In.push, pad: In.pad,
  update(dt) { if (!(Game.stopT > 0)) for (const k in this.press) if (this.press[k] > 0) this.press[k] -= dt; else delete this.press[k]; const k = In.keys, g = pads(); this.mx = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0); this.my = k.ArrowDown ? 1 : 0; this.fire = !!(k.Comma || k.Numpad1); this.aim = null; this.jumpHeld = !!k.ArrowUp; if (g.length) this.pad(g[1] || g[0]); }
};
