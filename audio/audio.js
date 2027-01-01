/* Game audio: one sound-effect sprite + looping music with a combat layer. No dependencies.
   GameAudio.init({base:'audio/'})            call once at start; safe before any touch
   GameAudio.sfx('dog_bark',{vol,rate,pan})   unknown names are ignored
   GameAudio.music('world1',{fade:1})         music(null) stops
   GameAudio.intensity(0..1)                  fades the combat layer of world1..world5
   GameAudio.setVolume('master'|'music'|'sfx', 0..1)
   GameAudio.loop('saw') -> stop()            for held sounds
   To inline files, pass init({manifest:obj, urls:{'sfx.mp3':'data:...'}}). */
(function (root) {
  'use strict';
  var C, man, sprite, off = 0, base = '', urls = {}, bus = {}, vols = { master: 1, music: 0.6, sfx: 0.9 };
  var cur = null, want = null, wantOpt = null, level = 0, bufs = {}, order = [], voices = [], last = {}, lastV = {}, xpN = 0, xpT = 0;
  var MAXV = 24, LOW = /^(shot_parrot|shot_enemy|hit_|pickup_xp|pickup_coin|land|jump)/;
  function url(f) { return urls[f] || base + f; }
  function get(f) {
    return fetch(url(f)).then(function (r) { if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); })
      .then(function (b) { return new Promise(function (ok, no) { C.decodeAudioData(b, ok, no); }); });
  }
  function ramp(p, v, t) { var n = C.currentTime; if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(n); else { var x = p.value; p.cancelScheduledValues(n); p.setValueAtTime(x, n); } p.linearRampToValueAtTime(v, n + Math.max(0.01, t)); }
  function gain(v, to) { var g = C.createGain(); g.gain.value = v; g.connect(to); return g; }
  function warn(e) { if (root.console) console.warn('[audio]', e && e.message || e); }
  function init(o) {
    o = o || {}; if (C) return A.ready;
    var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return A.ready = Promise.resolve(false);
    base = o.base || ''; urls = o.urls || {}; C = A.ctx = new AC({ latencyHint: 'interactive' });
    var lim = C.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12; lim.connect(C.destination);
    bus.master = gain(vols.master, lim); bus.sfx = gain(vols.sfx, bus.master); bus.music = gain(vols.music, bus.master); bus.duck = gain(1, bus.music);
    ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown'].forEach(function (e) { root.addEventListener(e, unlock, { passive: true, capture: true }); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) C.suspend(); else C.resume(); });
    A.ready = (o.manifest ? Promise.resolve(o.manifest) : fetch(url('manifest.json')).then(function (r) { return r.json(); }))
      .then(function (m) { man = m; if (want) play(); return get('sfx.mp3'); })
      .then(function (b) { sprite = b; off = clickOffset(b); return true; }).catch(function (e) { warn(e); return false; });
    return A.ready;
  }
  /* some decoders keep MP3 encoder padding; the click at a known time shows how far everything moved */
  function clickOffset(b) {
    var d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.3 | 0), mx = 0, i;
    for (i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i]));
    if (mx < 0.05) return 0;
    for (i = 0; i < n; i++) if (Math.abs(d[i]) > mx * 0.5) break;
    var x = i / b.sampleRate - man.sfx.click; return Math.abs(x) < 0.002 ? 0 : x;
  }
  function unlock() { if (C && C.state !== 'running') C.resume().catch(function () {}); }
  function pick(name) {
    var s = man && man.sfx.sounds[name]; if (!s || !sprite) return null;
    var i = Math.random() * s.v.length | 0; if (s.v.length > 1 && i === lastV[name]) i = (i + 1) % s.v.length; lastV[name] = i;
    return { s: s, at: s.v[i][0] + off, len: s.v[i][1] };
  }
  function sfx(name, o) {
    o = o || {}; if (!C || C.state !== 'running' || document.hidden) return;
    var t = C.currentTime, p = pick(name); if (!p || t - (last[name] || -1) < 0.035) return; last[name] = t;
    voices = voices.filter(function (v) { return v.end > t; });
    if (voices.length >= MAXV) { if (LOW.test(name)) return; var v0 = voices.shift(); try { v0.src.stop(); } catch (e) {} }
    var rate = (o.rate || 1) * (/^(ui_|buddy|level|power|chest|skill|stage|boss|pickup|wave|warn|pet_level|human|revive)/.test(name) ? 1 : 0.95 + Math.random() * 0.1);
    if (name === 'pickup_xp' && !o.rate) { xpN = t - xpT < 0.6 ? Math.min(xpN + 1, 10) : 0; xpT = t; rate = Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][xpN] / 24); }
    var src = C.createBufferSource(), g = gain(p.s.vol * (o.vol == null ? 1 : o.vol), bus.sfx); src.buffer = sprite; src.playbackRate.value = rate;
    if (o.pan && C.createStereoPanner) { var pn = C.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, o.pan)); src.connect(pn); pn.connect(g); } else src.connect(g);
    src.start(t + (o.delay || 0), p.at, p.len); voices.push({ src: src, end: t + (o.delay || 0) + p.len / rate });
    src.onended = function () { g.disconnect(); };
    if (/^(boss_intro|boss_die|boss_phase|level_up|powerup_legendary|explode_big|ultimate|stage_clear)$/.test(name)) duck(0.45, Math.min(1.6, p.len));
  }
  function loop(name, o) {
    o = o || {}; var p = pick(name); if (!p) return function () {};
    var s = C.createBufferSource(), g = gain(0, bus.sfx); s.buffer = sprite; s.loop = true; s.loopStart = p.at + p.len * 0.3; s.loopEnd = p.at + p.len * 0.7; s.playbackRate.value = o.rate || 1;
    s.connect(g); s.start(0, p.at); ramp(g.gain, p.s.vol * (o.vol == null ? 1 : o.vol), 0.05);
    return function () { ramp(g.gain, 0, 0.12); s.stop(C.currentTime + 0.15); };
  }
  function duck(v, hold) { var p = bus.duck.gain, n = C.currentTime; p.cancelScheduledValues(n); p.setTargetAtTime(v, n, 0.03); p.setTargetAtTime(1, n + hold, 0.35); }
  function load(f) {
    if (!bufs[f]) { bufs[f] = get(f).catch(function (e) { delete bufs[f]; order.splice(order.indexOf(f), 1); throw e; }); order.push(f); while (order.length > 4) delete bufs[order.shift()]; }
    else { order.splice(order.indexOf(f), 1); order.push(f); }
    return bufs[f];
  }
  function music(name, o) { want = name || null; wantOpt = o || {}; if (C && man) play(); }
  function files(m) { return m.combat ? [m.file, m.combat] : [m.file]; }
  function play() {
    var name = want, o = wantOpt || {}, fade = o.fade == null ? 0.8 : o.fade; if (cur && cur.name === name && !o.restart) return;
    if (!name || !man.music[name]) { stop(cur, fade); cur = null; return; }
    var m = man.music[name];
    Promise.all(files(m).map(load)).then(function (bs) {
      if (want !== name || (cur && cur.name === name && !o.restart)) return;
      stop(cur, fade); var t = C.currentTime + 0.05, out = gain(cur ? 0 : 1, bus.duck); if (cur) ramp(out.gain, 1, fade);
      cur = { name: name, out: out, src: [] };
      bs.forEach(function (b, i) {
        var s = C.createBufferSource(); s.buffer = b; if (m.loopEnd) { s.loop = true; s.loopStart = m.loopStart; s.loopEnd = m.loopEnd; }
        var g = gain(i ? level : 1, out); if (i) cur.combat = g; s.connect(g); s.start(t, m.loopStart || 0); cur.src.push(s);
      });
    }).catch(warn);
  }
  function stop(c, fade) { if (!c) return; ramp(c.out.gain, 0, fade); c.src.forEach(function (s) { try { s.stop(C.currentTime + fade + 0.05); } catch (e) {} }); setTimeout(function () { c.out.disconnect(); }, fade * 1000 + 300); }
  function intensity(x, t) { x = Math.max(0, Math.min(1, +x || 0)); if (x === level) return; level = x; if (cur && cur.combat) ramp(cur.combat.gain, x, t == null ? (x ? 0.5 : 2.5) : t); }
  function preload(name) { if (C && man && man.music[name]) files(man.music[name]).forEach(function (f) { load(f).catch(warn); }); }
  function setVolume(k, v) { vols[k] = Math.max(0, Math.min(1, +v || 0)); if (bus[k]) ramp(bus[k].gain, vols[k], 0.05); }
  var A = { init: init, sfx: sfx, loop: loop, music: music, intensity: intensity, preload: preload, setVolume: setVolume, unlock: unlock, volumes: vols, ready: null, ctx: null,
    has: function (n) { return !!(man && man.sfx.sounds[n]); }, names: function () { return man ? Object.keys(man.sfx.sounds) : []; }, now: function () { return cur && cur.name; } };
  root.GameAudio = A;
})(window);
