// Boot and the frame loop.
(async () => {
  UI.screen('<div class="wrap" id="load"><h1 style="font-size:clamp(38px,13vh,84px)">Feral Five</h1><div class="bar"><i id="lbar"></i></div><p class="dim">Letting the pets out</p></div>');
  try { await loadAll(v => { const b = $('lbar'); if (b) b.style.transform = `scaleX(${v})`; }); } catch (e) { UI.screen(`<div class="wrap"><h2>The game files did not load</h2><p>${esc(e.message)}. Check the connection and reload.</p></div>`); return; }
  Save.load(); document.title = G.data.config.title; Screen.init(); R.init(); In.init(); window.GameAudio?.init({ base: 'audio/' }); applyVol(); Online.init(); Net.init();
  $('bPause').addEventListener('click', () => UI.pause());
  const tap = e => { if (UI.talkQ?.block) { UI.nextLine(); e.stopPropagation(); } }; $('talk').addEventListener('pointerdown', tap); $('pad').addEventListener('pointerdown', tap);
  addEventListener('keydown', e => { if (UI.talkQ?.block && ['Space', 'Enter'].includes(e.code)) { e.preventDefault(); UI.nextLine(); } else if (UI.pick && /^Digit[123]$/.test(e.code)) UI.pick(UI.cardIds[+e.code[5] - 1]); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { UI.pause(); Save.write(); } }); addEventListener('pagehide', () => Save.write());
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, e => { if (!e.repeat) { G.prevDown = G.lastDown; G.lastDown = performance.now(); } }, true);
  let last = performance.now(), acc = 0, slow = 0, n = 0;
  const loop = now => {
    requestAnimationFrame(loop); let dt = Math.min(.1, (now - last) / 1000); last = now; if (G.manual) return; if (G.state === 'play') {
      acc += dt; let k = 0; while (acc >= 1 / 60 && k++ < 4) { tick(); acc -= 1 / 60; if (G.state !== 'play') { acc = 0; break; } } if (k > 4) acc = 0; R.frame(dt); UI.tick();
      if (++n > 90) { slow += dt > 1 / 42 ? 1 : -1; slow = clamp(slow, 0, 90); if (slow > 80 && R.q > .55) { R.q -= .15; R.size(); slow = 0; n = 0; } } // drop resolution on slower phones
    } else acc = 0;
  };
  window.tick = () => { G.time += 1 / 60; In.update(1 / 60); if (In.split) In2.update(1 / 60); if (Net.on) Net.tick(1 / 60); if (In.hit('pause')) UI.pause(); if (Game.bossIntro) { In.press = {}; In.mx = 0; In.fire = false; In.jumpHeld = false; } if (G.state === 'play') Game.step(1 / 60); };
  requestAnimationFrame(loop); UI.title(); G.ready = true;
})();
