// Touch, keyboard, mouse and gamepad all feed one set of actions.
const In = {
  mx: 0, my: 0, fire: false, jumpHeld: false, aim: null, press: {}, last: 'touch',
  keys: {}, stick: null, fireT: null, touchJump: false, mouse: null,
  hit(a) { if (this.press[a]) { this.press[a] = 0; return true; } return false; },
  push(a) { this.press[a] = .13; },
  init() {
    const map = { Space: 'jump', KeyW: 'jump', ArrowUp: 'jump', KeyK: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyL: 'dash', KeyE: 'special', KeyI: 'special', Escape: 'pause', KeyP: 'pause' };
    addEventListener('keydown', e => { if (e.target.closest?.('input,select,textarea')) return; this.last = 'keys'; if (!e.repeat) { if (this.split) { const a = KEYS1[e.code], b = KEYS2[e.code]; if (a) this.push(a); if (b) In2.push(b); } else if (map[e.code]) this.push(map[e.code]); } this.keys[e.code] = true; if (G.state === 'play' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Period', 'Comma'].includes(e.code)) e.preventDefault(); document.body.classList.add('keys'); });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; this.stick = this.fireT = null; this.touchJump = false; this.mouse && (this.mouse.down = false); });
    const pad = $('pad'), knob = $('knob'), base = $('stick');
    const moveStick = e => { const s = this.stick, dx = ex(e) - s.x, dy = ey(e) - s.y, d = Math.hypot(dx, dy), m = 52; const k = d > m ? m / d : 1; s.dx = dx * k / m; s.dy = dy * k / m; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; };
    pad.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') { this.mouse = { x: ex(e), y: ey(e), down: true }; this.last = 'keys'; document.body.classList.add('keys'); return; }
      document.body.classList.remove('keys'); this.last = 'touch';
      if (this.stick || ex(e) > Screen.w * .55) return;
      const r = box($('controls')); this.stick = { id: e.pointerId, x: ex(e), y: ey(e), dx: 0, dy: 0 }; base.style.left = ex(e) - r.left + 'px'; base.style.top = ey(e) - r.top + 'px'; base.classList.add('on'); pad.setPointerCapture(e.pointerId);
    });
    pad.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { if (this.mouse || this.last === 'keys') this.mouse = { x: ex(e), y: ey(e), down: this.mouse?.down }; return; } if (this.stick?.id === e.pointerId) moveStick(e); });
    const end = e => { if (e.pointerType === 'mouse') { if (this.mouse) this.mouse.down = false; return; } if (this.stick?.id === e.pointerId) { this.stick = null; knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = ''; } };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end); addEventListener('contextmenu', e => { if (G.state === 'play') e.preventDefault(); });
    const btn = (id, down, up, move) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { } b.classList.add('down'); down(e); }); const u = e => { b.classList.remove('down'); up?.(e); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); if (move) b.addEventListener('pointermove', move); };
    btn('bFire', e => { this.fireT = { x: ex(e), y: ey(e) }; }, () => { this.fireT = null; }, e => { const f = this.fireT; if (!f) return; const dx = ex(e) - f.x, dy = ey(e) - f.y; f.aim = Math.hypot(dx, dy) > 26 ? Math.atan2(dy, dx) : null; });
    btn('bJump', () => { this.push('jump'); this.touchJump = true; }, () => { this.touchJump = false; });
    btn('bDash', () => this.push('dash')); btn('bSpec', () => this.push('special'));
  },
  update(dt) {
    for (const k in this.press) if (this.press[k] > 0) this.press[k] -= dt; else delete this.press[k];
    if (this.split) { const k = this.keys, g = pads(); this.mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); this.my = k.KeyS ? 1 : 0; this.fire = !!(k.KeyF || this.mouse?.down); this.aim = null; this.jumpHeld = !!(k.KeyW || k.Space); if (g[1]) this.pad(g[0]); return; }
    const k = this.keys; let mx = 0, my = 0;
    if (k.KeyA || k.ArrowLeft) mx--; if (k.KeyD || k.ArrowRight) mx++; if (k.KeyS || k.ArrowDown) my++;
    this.fire = !!(k.KeyJ || k.KeyF || this.fireT || this.mouse?.down); this.aim = this.fireT?.aim ?? null; this.jumpHeld = !!(k.Space || k.KeyW || k.ArrowUp || k.KeyK || this.touchJump);
    if (this.stick) { mx = Math.abs(this.stick.dx) > .22 ? clamp(this.stick.dx * 1.35, -1, 1) : 0; my = this.stick.dy > .6 ? 1 : this.stick.dy < -.6 ? -1 : 0; }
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
  update(dt) { for (const k in this.press) if (this.press[k] > 0) this.press[k] -= dt; else delete this.press[k]; const k = In.keys, g = pads(); this.mx = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0); this.my = k.ArrowDown ? 1 : 0; this.fire = !!(k.Comma || k.Numpad1); this.aim = null; this.jumpHeld = !!k.ArrowUp; if (g.length) this.pad(g[1] || g[0]); }
};
