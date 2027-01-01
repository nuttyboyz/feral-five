// Shared helpers, seeded random, data loading, save file, sprite sheets.
const G = { data: {}, sheets: {}, imgs: {}, ahead: {}, state: 'load', time: 0 };
const T = 64;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sign = v => v < 0 ? -1 : 1;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Seeded generator. G.rng drives anything that affects play; Math.random is only for looks.
class RNG {
  constructor(seed) { this.s = seed >>> 0; }
  next() { let t = this.s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a, b) { return a + this.next() * (b - a); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  pick(a) { return a[Math.floor(this.next() * a.length)]; }
  weighted(list, w) { let s = 0; for (const i of list) s += w(i); let r = this.next() * s; for (const i of list) { r -= w(i); if (r <= 0) return i; } return list[list.length - 1]; }
}
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);

const PETS = ['dog', 'cat', 'parrot', 'hamster', 'turtle'];

// ---- Save: one versioned object, so cloud saves can be added later.
const SAVE_KEY = 'bite-the-hand-save';
const Save = {
  d: null,
  fresh() {
    return { v: 1, savedAt: 0, pets: Object.fromEntries(PETS.map(p => [p, { lvl: 1, xp: 0, pts: 0, skills: {} }])), seen: {}, rescued: {}, stats: { runs: 0, kills: 0, freed: 0, wins: 0 }, best: { score: 0, stage: 0, arcade: 0 }, daily: {}, vs: { w: 0, l: 0 }, run: null, runDaily: null, net: null,
      settings: { gore: G.data.config?.defaultGore || 'full', clean: false, music: .6, sfx: .9, shake: true, wide: false, difficulty: 'easy' } };
  },
  load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { }
    const f = this.fresh();
    if (s && s.v === 1) { for (const k in f) if (s[k] === undefined) s[k] = f[k]; for (const p of PETS) s.pets[p] ||= f.pets[p]; s.settings = { ...f.settings, ...s.settings }; s.best = { ...f.best, ...s.best }; s.stats = { ...f.stats, ...s.stats }; this.d = s; if (s.run?.mode === 'daily') { s.runDaily = s.run; s.run = null; } }
    else this.d = f;
  },
  write() { this.d.savedAt = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.d)); } catch { } }
};
// Extra ranks of a skill add 40% of the first rank each. Skills that only switch something on have one rank.
const maxRank = n => Object.entries(n.fx).some(([k, v]) => v % 1 && !k.startsWith('f_')) ? 4 : 1;
const rankMul = r => 1 + .4 * (r - 1);
const setting = k => Save.d.settings[k];
const petNeed = l => Math.round(G.data.config.petXp.base + G.data.config.petXp.step * (l - 1) + G.data.config.petXp.curve * (l - 1) ** 2);
const runNeed = l => Math.round(G.data.config.runXp.base + G.data.config.runXp.step * (l - 1));

// ---- Loading
async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); return r.json(); }
// Resolves with a downloaded picture, or null after two failed tries.
function fetchImg(u, tries = 2) { return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => tries > 1 ? setTimeout(() => fetchImg(u, tries - 1).then(res), 900) : res(null); i.src = u; }); }
async function loadImg(u, early) { const i = await early || await fetchImg(u); try { await i?.decode?.(); } catch { } return i; }
const within = (p, s) => Promise.race([p, new Promise(r => setTimeout(r, s * 1000))]);
// Every picture a stage needs. Bosses, robots, humans and backdrops load with their stage and are let go after it, which keeps memory low on phones.
const tileId = (n, world) => G.man.sheets['tiles_s' + n]?.file ? 'tiles_s' + n : 'tiles_' + world; // a stage's own floor if it has one
function stageArt(n, mode) {
  const S = G.data.stages[n - 1], world = Math.min(5, Math.ceil(n / 4)), all = Object.keys(G.data.enemies).filter(id => !id.startsWith('boss_') && id !== 'leash');
  if (mode === 'vs') return [...new Set([...['far', 'mid', 'near'].map(k => bgId(n, world, k)), tileId(n, world)])];
  const foes = mode === 'arcade' ? all : [...S.foes, 'quad', 'turret', 'cuddlebot', ...(n >= 6 ? ['brute'] : []), ...(S.boss === 'clucker' ? ['toaster', 'vacbot', 'bomber'] : []), ...(S.boss === 'fineprint' ? ['contract'] : []), ...(n === 1 ? ['vacbot', 'toaster'] : [])];
  return [...new Set([...foes, 'leash_drone', 'human_a', 'human_b', ...(S.owner && mode !== 'arcade' ? ['owner_' + S.owner] : []), ...(mode === 'arcade' ? [] : [S.boss, 'boss_' + S.boss]), ...['far', 'mid', 'near'].map(k => bgId(n, world, k)), tileId(n, world)])];
}
// Download the next stage's pictures early, during the boss fight or on the title screen. They are kept packed until the stage needs them.
function warmStage(n, mode) { const ids = stageArt(n, mode); for (const id in G.ahead) if (!ids.includes(id)) delete G.ahead[id]; for (const id of ids) { const s = G.man.sheets?.[id]; if (s?.file && !G.imgs[id]) G.ahead[id] ||= fetchImg('art/' + s.file); } }
async function loadAll(progress) {
  const names = ['config', 'pets', 'skills', 'powerups', 'enemies', 'bosses', 'stages', 'story'];
  await Promise.all(names.map(async n => { G.data[n] = await getJSON(`data/${n}.json`); }));
  try { G.man = await getJSON('art/manifest.json'); } catch { G.man = { sheets: {} }; }
  for (const [id, v] of Object.entries(G.man.images || {})) G.man.sheets[id] = { cellW: v.w, cellH: v.h, cols: 1, ...v };
  const late = new Set([...G.data.bosses.map(b => b.id), ...Object.keys(G.data.enemies), 'leash_drone', 'vet']); for (const id in G.man.sheets) if (late.has(id) || /^(boss_|human_|owner_|bg_|tiles_|portrait_|icon_|ui_|glow_|logo)/.test(id)) G.man.sheets[id].boot = false; // loaded per stage
  const L = Object.entries(G.man.sheets || {}).filter(([, s]) => s.boot !== false && s.file); let done = 0;
  const B = G.man.bits, cut = B && loadImg('art/' + B.file).then(im => { if (im) for (const [id, [x, y, w, h]] of Object.entries(B.at)) { const cv = G.imgs[id] = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, -x, -y); } });
  await within(Promise.all(L.map(async ([id, s]) => { G.imgs[id] = await loadImg('art/' + s.file); progress(++done / Math.max(1, L.length)); }).concat(cut)), 60);
}
// Boss sheets and world backdrops load when their stage starts, which keeps memory low on phones.
// Waits at most 10 seconds. After that the stage starts with drawn stand-ins, and late pictures appear when they arrive.
async function needSheets(ids, evict) {
  if (evict) { for (const id in G.imgs) if (G.man.sheets[id]?.boot === false && !ids.includes(id)) delete G.imgs[id]; G.want = new Set(ids); }
  const want = G.want, early = G.ahead; G.ahead = {};
  await within(Promise.all(ids.map(async id => { const s = G.man.sheets?.[id]; if (!s?.file || G.imgs[id]) return; const im = await loadImg('art/' + s.file, early[id]); if (im && G.want === want) G.imgs[id] = im; })), 10);
}
// Backdrop layer (far, mid or near) for a stage: its own picture if there is one, else the world's.
const bgId = (n, world, k) => G.man.sheets?.[`bg_s${n}_${k}`] ? `bg_s${n}_${k}` : `bg_${world}_${k}`;
// Draw one animation frame, feet at (x, y). Returns false when the sheet is not there, so the caller can draw a stand-in.
function spr(c, id, anim, t, x, y, flip, scale = 1, rot = 0, sx = 1, sy = 1) {
  const s = G.man.sheets?.[id], im = G.imgs[id]; if (!s || !im) return false;
  let a = s.anims?.[anim] || s.anims?.idle || Object.values(s.anims || {})[0] || { start: 0, count: 1, fps: 1 };
  let f = Math.floor(t * (a.fps || 10)); f = a.loop === false ? Math.min(f, a.count - 1) : f % a.count; if (f < 0) f = 0;
  const cols = s.cols || Math.floor(im.width / s.cellW) || 1, i = a.start + f;
  const cw = s.cellW || im.width, ch = s.cellH || im.height, k = scale * (s.scale || 1);
  c.save(); c.translate(x, y); if (rot) c.rotate(rot); if ((s.faces === 'left') !== !!flip) c.scale(-1, 1); c.scale(k * sx, k * sy);
  c.drawImage(im, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch, -(s.anchorX ?? cw / 2), -(s.anchorY ?? ch), cw, ch);
  c.restore(); return true;
}
// Draw a single picture centred on (x, y), "size" world units on its longer side. False when it is missing.
function pic(c, id, x, y, size, rot = 0, sx = 1, sy = 1) {
  const im = G.imgs[id]; if (!im) return false; const k = size / Math.max(im.width, im.height), w = im.width * k, h = im.height * k;
  if (!rot && sx === 1 && sy === 1) { c.drawImage(im, x - w / 2, y - h / 2, w, h); return true; }
  c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(sx, sy); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore(); return true;
}
// Sound goes through one place and stays silent if the audio files are missing.
const Snd = {
  play(n, o) { window.GameAudio?.sfx(n, o); },
  music(n) { window.GameAudio?.music(n); },
  preload(n) { window.GameAudio?.preload(n); },
  intensity(v) { window.GameAudio?.intensity(v); }
};
