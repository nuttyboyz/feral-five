// Page size, full screen, and playing sideways on a phone that is held upright.
const Screen = {
  w: innerWidth, h: innerHeight, turned: false,
  get phone() { return matchMedia('(pointer:coarse)').matches; },
  get full() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  init() { addEventListener('resize', () => this.fit()); for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { this.fit(); if ($('fsBtn')) UI.settings(); }); this.fit(); },
  fit() {
    const was = this.turned, W = innerWidth, H = innerHeight, t = this.turned = !!setting('wide') && this.phone && H > W; this.w = t ? H : W; this.h = t ? W : H; const s = document.documentElement.style, c = document.body.classList; s.setProperty('--vw', this.w / 100 + 'px'); s.setProperty('--vh', this.h / 100 + 'px');
    c.toggle('turned', t); c.toggle('tall', this.w <= this.h); c.toggle('short', this.h <= 430); c.toggle('tiny', this.h <= 345); c.toggle('narrow', this.w <= 720); if (was !== t) In.free?.(); if (R.cv) { R.size(); R.size(); }
  },
  // Real full screen where the browser allows it. iPhones and some apps refuse, and then turning the game sideways still fills the whole page.
  async go(on) {
    Save.d.settings.wide = on; Save.write(); const d = document.documentElement, ok = f => { try { return Promise.resolve(f()).catch(() => { }); } catch { return Promise.resolve(); } };
    if (on) { if (!this.full) await ok(() => (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d, { navigationUI: 'hide' })); if (this.phone) await ok(() => screen.orientation?.lock?.('landscape')); } else { await ok(() => screen.orientation?.unlock?.()); if (this.full) await ok(() => (document.exitFullscreen || document.webkitExitFullscreen).call(document)); }
    this.fit();
  }
};
// Where a touch or an element is, in the game's own left-to-right terms, also when the page is turned.
const ex = e => Screen.turned ? e.clientY : e.clientX, ey = e => Screen.turned ? innerWidth - e.clientX : e.clientY;
const box = el => { const r = el.getBoundingClientRect(); return Screen.turned ? { left: r.top, top: innerWidth - r.right, right: r.bottom, bottom: innerWidth - r.left, width: r.height, height: r.width } : r; };
