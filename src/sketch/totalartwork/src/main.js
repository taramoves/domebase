// Boot, the frame loop and the interface.
// Each frame: advance the clock -> build the state S -> every layer that is on for this shot draws what it
// owns (2D layers and/or 3D objects), then the shot's added layers and the performer's gestures -> the
// dome renderer composes and prints the domemaster -> the audio engine follows (continuous voices every
// frame, notes scheduled ahead on their own timer).
import * as THREE from 'three';
import { createDome, begin } from './dome.js';
import { SHOTS, SECTIONS, shotIndex, starts, total, since } from './score.js';
import { Transport } from './transport.js';
import { AudioEngine, Scheduler } from './audio.js';
import { WavWriter } from './wav.js';
import { Gestures } from './gesture.js';
import { MODULES, LAYER_NAMES } from './sections/index.js';
import { TRAILS } from './sections/ballet.js';
import { ED, applyDurs, setDur, resetDurs, layerOn, toggleLayer, remapOf, setSwap, extrasOf, addExtra, removeExtra, swapsEverywhere, clearShot, save, editsOf, clearAll } from './edits.js';
import { setRemap, REMAP } from './print.js';
import { TYPES, initExtras, drawExtras } from './extras.js';

const $ = (id) => document.getElementById(id);
const view = $('view');
const dome = createDome(view, { res2d: 1280, cube: 768 });
const tr = new Transport();
const audio = new AudioEngine();
const gest = new Gestures();
applyDurs();
// each module's 3D objects live in its own group, so a layer that is off is simply hidden
const ROOT = {};
for (const m of MODULES) { const g = new THREE.Group(); g.name = m.name; dome.scene.add(g); ROOT[m.name] = g; m.init?.(Object.create(dome, { scene: { value: g } })); }
gest.init(dome); initExtras(dome);
const active = (j, m) => SHOTS[j].mods.includes(m.name) && layerOn(SHOTS[j].n, m.name);
const sched = new Scheduler(audio, tr, MODULES.map((m) => ({ events: m.events ? (n, a, b, j, out) => { if (active(j, m)) m.events(n, a, b, j, out); } : null })));

const SEC_COL = ['#f2c230', '#f4f1ea', '#5cb8d6', '#c63a2f', '#9b8f7a', '#efb6c4', '#8a8a8a', '#e0a93a'];
const persist = { tiltOff: 0, guides: false, trails: 'auto' };
const view3 = { yaw: 0, tilt: 0, fwd: 0, side: 0, up: 0 };   // camera controls: the performer's own turn, tilt and position, on top of what the film asks
const cam3 = { ...view3 };                                      // what is shown: glides after view3
let camT = performance.now();
const CAM_LIM = { yaw: [-Math.PI, Math.PI], tilt: [-0.8, 1.2], fwd: [-12, 12], side: [-12, 12], up: [-1, 9] };
function setCam(k, v) { const [a, b] = CAM_LIM[k]; view3[k] = k === 'yaw' ? Math.atan2(Math.sin(v), Math.cos(v)) : Math.max(a, Math.min(b, v)); const el = $('cam_' + k); if (el && document.activeElement !== el) el.value = view3[k]; }
function moveCam(f, sd) { setCam('fwd', view3.fwd + f); setCam('side', view3.side + sd); }
function resetCam() { for (const k in CAM_LIM) setCam(k, 0); }

// ---------- state for one frame ----------
function makeState(live) {
  const i = tr.i, sh = SHOTS[i];
  return {
    i, n: sh.n, sec: sh.sec, u: tr.u, t: tr.t, dur: sh.dur, T: tr.T, live,
    back: dome.back, front: dome.front, THREE, scene: dome.scene, dome,
    three: false, useFront: false, tilt: 0, yaw: 0, fade: 1, light: false,
    in: (a, b = a) => i >= shotIndex[a] && i <= shotIndex[b],
    since: (n0) => since(n0, i, tr.t),
  };
}
let remapKey = '', lastS = null;
/** the colours on screen now, for the gestures: what the shot's layers are showing, then its added layers */
function colorsNow(S) {
  const out = [];
  for (const m of [...MODULES].reverse()) if (active(S.i, m) && m.accentColors) out.push(...m.accentColors(S));   // the most specific layer first (dancers before the stage)
  for (const x of extrasOf(S.n)) if (x.on) out.push(...(x.colors || []));
  return [...new Set(out)].filter((c) => typeof c === 'string');
}
function renderFrame(S, gpu = true) {
  TRAILS.mode = tr.mode === 'flow' || exporting ? 'auto' : persist.trails;   // foot lines: the score decides in flow; a setting in perform
  const sh = SHOTS[S.i], rk = sh.n + JSON.stringify(remapOf(sh.n));
  if (rk !== remapKey) { remapKey = rk; setRemap(remapOf(sh.n)); }
  begin(dome.back, '#000');
  const fc = begin(dome.front);
  for (const m of MODULES) { const on = active(S.i, m); ROOT[m.name].visible = on; if (on) m.frame(S); }
  const xs = extrasOf(sh.n);
  drawExtras(xs, 'back', S, dome.back.ctx);
  const fx = drawExtras(xs, 'front', S, fc);
  const g = gest.draw(fc, S.live, S.light, colorsNow(S), S);
  if (persist.guides) { fc.strokeStyle = '#ff2d55'; fc.lineWidth = 0.004; fc.beginPath(); fc.arc(0, 0, 0.995, 0, 7); fc.stroke(); fc.fillStyle = '#ff2d55'; fc.beginPath(); fc.moveTo(0, 0.99); fc.lineTo(-0.03, 0.93); fc.lineTo(0.03, 0.93); fc.fill(); }
  S.useFront = S.useFront || g || fx || persist.guides;
  // camera: glide toward the controls (exactly on them while rendering frames)
  const now = performance.now(), gl = exporting ? 1 : 1 - Math.exp(-Math.min(0.2, (now - camT) / 1000) * 3.5); camT = now;
  for (const k in cam3) { let d = view3[k] - cam3[k]; if (k === 'yaw') d = Math.atan2(Math.sin(d), Math.cos(d)); cam3[k] += d * gl; }
  S.tilt = (S.tilt || 0) + persist.tiltOff + cam3.tilt; S.yaw = (S.yaw || 0) + cam3.yaw;
  // forward and sideways follow the way the camera is turned
  S.cam = [-Math.sin(cam3.yaw) * cam3.fwd + Math.cos(cam3.yaw) * cam3.side, cam3.up, -Math.cos(cam3.yaw) * cam3.fwd - Math.sin(cam3.yaw) * cam3.side];
  if (gpu) dome.render(S); lastS = S;
}

// ---------- loop ----------
// The clock and the note scheduler run on their own timer, so the music keeps time even when frames
// drop; the picture is drawn on animation frames from whatever the clock says.
let last = performance.now(), exporting = false, liveT = 0;
setInterval(() => {
  const now = performance.now(), dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (exporting) return;
  liveT += dt; tr.step(dt);
  if (audio.ac) sched.tick();
}, 20);
// adaptive quality: when frames take too long the dome is drawn smaller (and the cube faces with it)
const Q = { auto: true, q: 1, ema: 16, lastF: performance.now(), slow: 0, fast: 0, base: 1024 };
function adapt(now) {
  const dt = Math.min(200, now - Q.lastF); Q.lastF = now; Q.ema += (dt - Q.ema) * 0.08;
  if (!Q.auto || exporting || document.hidden) return;
  if (Q.ema > 25) { Q.slow += dt; Q.fast = 0; } else if (Q.ema < 15) { Q.fast += dt; Q.slow = 0; } else { Q.slow = Q.fast = 0; }
  if (Q.slow > 1200 && Q.q > 0.5) { Q.q = Math.max(0.5, Q.q * 0.85); Q.slow = 0; fit(); }
  if (Q.fast > 4000 && Q.q < 1) { Q.q = Math.min(1, Q.q / 0.85); Q.fast = 0; fit(); }
}
function frame(now) {
  requestAnimationFrame(frame);
  if (exporting) return;
  adapt(now);
  const S = makeState(liveT);
  renderFrame(S);
  if (audio.ac) {
    const map = {};
    if (tr.playing) for (const m of MODULES) if (active(S.i, m)) m.control?.(S, map);
    gest.control(map, liveT);
    audio.control(map);
  }
  ui(S);
}

// ---------- interface ----------
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const strip = $('strip');
function buildStrip() {
  strip.querySelectorAll('.chip').forEach((c) => c.remove());
  const tot = total();
  SHOTS.forEach((s, i) => { const c = document.createElement('div'); c.className = 'chip'; c.dataset.i = i; c.style.width = (s.dur / tot * 100) + '%'; c.style.background = s.act ? { yellow: '#f3cf3a', pink: '#efb6c4', black: '#55555c' }[s.act] : SEC_COL[s.sec]; const ed = editsOf(s.n); c.textContent = s.n + (ed ? ' ✎' : ''); c.title = `${SECTIONS[s.sec].id} · ${s.n} ${s.title}` + (ed ? ` · saved edits: ${ed}` : ''); if (ed) c.classList.add('edited'); strip.appendChild(c); });
  $('totalT').textContent = `${SHOTS.length} shots · ${fmt(tot)}`;
}
function buildList() {
  const ol = $('shots'); ol.innerHTML = '';
  SHOTS.forEach((s, i) => {
    const li = document.createElement('li'); li.dataset.i = i;
    const first = i === 0 || SHOTS[i - 1].sec !== s.sec;
    li.innerHTML = `${first ? `<div class="sec">${SECTIONS[s.sec].id} · ${SECTIONS[s.sec].title}${SECTIONS[s.sec].after ? ' — ' + SECTIONS[s.sec].after : ''}</div>` : ''}<span class="n">${s.n}</span><span class="ti">${s.title}</span><input type="number" min="3" max="600" step="1" value="${s.dur}" aria-label="Length of shot ${s.n} in seconds"><span class="nt">${s.note}</span><details><summary>Edit layers and colours${badge(s.n)}</summary><div class="ed"></div></details>`;
    li.querySelector('.ti').onclick = () => { tr.go(i, 0); };
    li.querySelector('input').onchange = (e) => { const v = Math.max(3, +e.target.value || s.dur); const u = tr.u; s.dur = v; if (tr.i === i) tr.t = u * v; setDur(s.n, v); buildStrip(); };
    const det = li.querySelector('details');
    det.ontoggle = () => { if (det.open) { if (!tr.playing) tr.go(i, s.dur * 0.5); buildEditor(i, det.querySelector('.ed')); } };
    ol.appendChild(li);
  });
}
function badge(n) { const e = ED[n]; if (!e) return ''; const k = (e.off?.length || 0) + (e.remap?.length || 0) + (e.extra?.length || 0); return k ? ` · ${k} change${k > 1 ? 's' : ''}` : ''; }
function refreshBadge(i) { const li = $('shots').querySelector(`li[data-i="${i}"] summary`); if (li) li.textContent = 'Edit layers and colours' + badge(SHOTS[i].n); buildStrip(); }

// ---------- shot editor ----------
/** the colours a shot uses: render a few moments of it and count every colour that is drawn */
function collectColors(i) {
  const keep = { i: tr.i, t: tr.t, playing: tr.playing }; tr.playing = false;
  const count = new Map(), solid = new Map(); REMAP.collect = count; const keepPairs = REMAP.pairs; setRemap([]);
  for (const u of [0.12, 0.4, 0.65, 0.9]) {
    tr.go(i, u * SHOTS[i].dur); renderFrame(makeState(liveT));
    dome.scene.traverseVisible((o) => {
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) { if (!m.userData?.flat || !m.color || (o.isInstancedMesh && m.color.getHex() === 0xffffff)) continue;
        const h = '#' + m.color.getHexString(); solid.set(h, (solid.get(h) || 0) + 1); }
    });
  }
  for (const [h, k] of count) count.set(h, k * 6);   // a 2D fill (a sky, a field) outweighs one 3D object
  for (const [h, k] of solid) count.set(h, (count.get(h) || 0) + k);
  REMAP.collect = null; remapKey = ''; tr.go(keep.i, keep.t); tr.playing = keep.playing;
  const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const out = [];
  for (const [c] of [...count.entries()].sort((a, b) => b[1] - a[1])) {
    if (!/^#[0-9a-f]{6}$/.test(c)) continue; const A = hex(c);
    if (out.every((o) => { const B = hex(o); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) > 22; })) out.push(c);
    if (out.length >= 12) break;
  }
  for (const [f] of remapOf(SHOTS[i].n)) if (!out.includes(f)) out.push(f);
  return out;
}
function buildEditor(i, box) {
  const s = SHOTS[i], n = s.n;
  box.innerHTML = '';
  const h = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; box.appendChild(e); return e; };
  h('h4', 'Core elements'); h('div', s.els, 'els');
  // layers
  h('h4', 'Layers');
  for (const mod of s.mods) {
    const l = h('label'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = layerOn(n, mod);
    cb.onchange = () => { toggleLayer(n, mod, cb.checked); refreshBadge(i); }; l.append(cb, LAYER_NAMES[mod] || mod);
  }
  // colours
  h('h4', 'Colours in this shot (click one to swap it everywhere in the shot)');
  const sw = h('div', null, 'sw');
  const cols = collectColors(i), map = Object.fromEntries(remapOf(n));
  cols.forEach((c) => {
    const l = document.createElement('label'); if (map[c]) l.className = 'swapped';
    const inp = document.createElement('input'); inp.type = 'color'; inp.value = map[c] || c; inp.title = map[c] ? `${c} → ${map[c]}` : c;
    inp.oninput = () => { setSwap(n, c, inp.value); l.className = inp.value !== c ? 'swapped' : ''; refreshBadge(i); };
    l.append(inp, c.slice(1)); sw.appendChild(l);
  });
  const row = h('div'); row.style.display = 'flex'; row.style.gap = '6px'; row.style.flexWrap = 'wrap';
  const b1 = document.createElement('button'); b1.textContent = 'Reset colours'; b1.onclick = () => { ED[n] && (ED[n].remap = []); save(); refreshBadge(i); buildEditor(i, box); };
  const b2 = document.createElement('button'); b2.textContent = 'Use these swaps in every shot'; b2.onclick = () => { swapsEverywhere(n); toast('Colour swaps copied to every shot'); };
  const b3 = document.createElement('button'); b3.textContent = 'Reset this shot'; b3.onclick = () => { clearShot(n); refreshBadge(i); buildEditor(i, box); };
  row.append(b1, b2, b3);
  // added layers
  h('h4', 'Added layers');
  for (const x of extrasOf(n)) box.appendChild(extraRow(i, x, box));
  const add = h('div'); add.style.display = 'flex'; add.style.gap = '6px';
  const sel = document.createElement('select'); sel.innerHTML = Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join('');
  const ba = document.createElement('button'); ba.textContent = '+ Add layer';
  ba.onclick = () => { const T = TYPES[sel.value]; addExtra(n, sel.value, { colors: T.colors.slice(), size: T.size, opacity: T.opacity ?? 1, place: T.place || 'back' }); refreshBadge(i); buildEditor(i, box); };
  add.append(sel, ba);
}
function extraRow(i, x, box) {
  const n = SHOTS[i].n, d = document.createElement('div'); d.className = 'xl';
  const upd = () => save();
  const r1 = document.createElement('div'); r1.className = 'row';
  const on = document.createElement('input'); on.type = 'checkbox'; on.checked = x.on; on.onchange = () => { x.on = on.checked; upd(); };
  const name = document.createElement('b'); name.textContent = TYPES[x.type]?.label || x.type;
  const pl = document.createElement('select'); pl.innerHTML = '<option value="back">behind</option><option value="front">in front</option>'; pl.value = x.place || 'back'; pl.onchange = () => { x.place = pl.value; upd(); };
  const rm = document.createElement('button'); rm.textContent = 'Remove'; rm.onclick = () => { removeExtra(n, x.id); refreshBadge(i); buildEditor(i, box); };
  r1.append(on, name, pl, rm);
  const r2 = document.createElement('div'); r2.className = 'row';
  (x.colors || []).forEach((c, k) => { const inp = document.createElement('input'); inp.type = 'color'; inp.value = c; inp.oninput = () => { x.colors[k] = inp.value; upd(); }; r2.appendChild(inp); });
  const plus = document.createElement('button'); plus.textContent = '+'; plus.title = 'Add a colour'; plus.onclick = () => { x.colors.push('#ffffff'); upd(); buildEditor(i, box); }; r2.appendChild(plus);
  const r3 = document.createElement('div'); r3.className = 'row';
  const slider = (lab, key, min, max, step) => { const l = document.createElement('label'); const inp = document.createElement('input'); inp.type = 'range'; Object.assign(inp, { min, max, step }); inp.value = x[key] ?? 0; inp.oninput = () => { x[key] = +inp.value; upd(); }; l.append(lab, inp); r3.appendChild(l); };
  slider('Size', 'size', 0.1, 3, 0.01); slider('Opacity', 'opacity', 0, 1, 0.01); slider('Speed', 'speed', 0, 4, 0.01);
  if (['field', 'square', 'rings'].includes(x.type)) { slider('x', 'x', -0.9, 0.9, 0.01); slider('y', 'y', -0.9, 0.9, 0.01); }
  d.append(r1, r2, r3); return d;
}

let lastI = -1;
function ui(S) {
  const tot = total();
  $('ph').style.left = (S.T / tot * 100) + '%';
  $('time').textContent = `${fmt(S.T)} / ${fmt(tot)}`;
  if (S.i !== lastI) {
    lastI = S.i; const sh = SHOTS[S.i];
    $('nowSec').textContent = SECTIONS[sh.sec].id; $('nowShot').textContent = `${sh.n} ${sh.title}`;
    strip.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-current', String(+c.dataset.i === S.i)));
    document.querySelectorAll('#shots li').forEach((l) => l.classList.toggle('cur', +l.dataset.i === S.i));
  }
  if (document.activeElement !== $('prog')) $('prog').value = S.u;
  $('bPlay').textContent = tr.playing ? '❚❚' : '▶';
  $('nowShot').style.color = tr.mode === 'perform' && tr.t >= tr.dur ? 'var(--acc)' : '';   // holding at the end of a shot
  if ((ui.k = (ui.k || 0) + 1) % 20 === 0) $('fps').textContent = `${Math.round(1000 / Q.ema)} fps · ${Math.round(Q.q * 100)}%`;
}
const toast = (m, ms = 2200) => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms); };

function play() { audio.init(); audio.ac.resume(); if (tr.ended) { tr.go(0); } tr.playing = true; tr.epoch++; }
function pause() { tr.playing = false; audio.stopAll(); audio.releaseAll(); }
function setMode(m) { tr.mode = m; $('mFlow').setAttribute('aria-pressed', String(m === 'flow')); $('mPerform').setAttribute('aria-pressed', String(m === 'perform')); if (m === 'flow' && tr.t > tr.dur) tr.go(tr.i + 1); toast(m === 'flow' ? 'Flow: plays through on its own' : 'Perform: each shot holds at its end until you cue the next (→)'); }
function setRate(lg) { tr.rate = 2 ** lg; $('rate').value = lg; $('rateV').textContent = tr.rate.toFixed(2) + '×'; }
const jump = (fn) => { fn(); if (tr.playing) audio.stopAll(); };

$('bPlay').onclick = () => (tr.playing ? pause() : play());
$('bNext').onclick = () => jump(() => tr.next());
$('bPrev').onclick = () => jump(() => tr.prev());
$('mFlow').onclick = () => setMode('flow'); $('mPerform').onclick = () => setMode('perform');
$('rate').oninput = (e) => setRate(+e.target.value);
$('prog').oninput = (e) => tr.setU(+e.target.value);
$('bPanel').onclick = () => $('panel').classList.toggle('on'); $('bClose').onclick = () => $('panel').classList.remove('on');
$('bHide').onclick = () => document.body.classList.add('clean');
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); $('tab-score').hidden = b.dataset.tab !== 'score'; $('tab-set').hidden = b.dataset.tab !== 'set'; });
$('resetDur').onclick = () => { resetDurs(); buildList(); buildStrip(); };
$('resetAll').onclick = () => { clearAll(); remapKey = ''; buildList(); buildStrip(); toast('Every saved edit is cleared: all shots are as in the score'); };
// saved edits live in this browser and survive reloads: say so, so a changed shot is never a mystery
{ const ed = SHOTS.map((s) => [s.n, editsOf(s.n)]).filter(([, e]) => e);
  if (ed.length) setTimeout(() => toast(`Saved edits in this browser: ${ed.map(([n, e]) => n + ' (' + e + ')').join('; ')}. Score → Reset all saved edits to clear them.`, 9000), 600); }
$('res2d').onchange = () => fit();
$('cube').onchange = () => fit();
$('autoQ').onchange = (e) => { Q.auto = e.target.checked; if (!Q.auto) { Q.q = 1; fit(); } };
$('printOn').onchange = (e) => { dome.print.printOn.value = e.target.checked ? 1 : 0; };
$('grain').oninput = (e) => { dome.print.grain.value = +e.target.value; };
$('misreg').oninput = (e) => { dome.print.misreg.value = +e.target.value; };
$('tiltOff').oninput = (e) => { persist.tiltOff = +e.target.value; };
$('guides').onchange = (e) => { persist.guides = e.target.checked; };
$('trails').onchange = (e) => { persist.trails = e.target.value; };
for (const k in CAM_LIM) $('cam_' + k).oninput = (e) => { view3[k] = +e.target.value; };
$('camReset').onclick = resetCam;
$('vol').oninput = (e) => audio.setVolume(+e.target.value);
$('spatial').onchange = (e) => { audio.spatial = e.target.value; };
strip.addEventListener('pointerdown', (e) => { const r = strip.getBoundingClientRect(); jump(() => tr.seekGlobal((e.clientX - r.left) / r.width * total())); });
$('goFlow').onclick = () => { $('start').classList.add('gone'); setMode('flow'); play(); };
$('goPerform').onclick = () => { $('start').classList.add('gone'); setMode('perform'); play(); };

addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,select,textarea')) return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); tr.playing ? pause() : play(); }
  else if (e.shiftKey && k.startsWith('Arrow')) { e.preventDefault(); moveCam(k === 'ArrowUp' ? 0.5 : k === 'ArrowDown' ? -0.5 : 0, k === 'ArrowRight' ? 0.5 : k === 'ArrowLeft' ? -0.5 : 0); }
  else if (k === 'PageUp' || k === 'PageDown') { e.preventDefault(); setCam('up', view3.up + (k === 'PageUp' ? 0.25 : -0.25)); }
  else if (k === 'ArrowRight' || k === 'Enter') { e.preventDefault(); jump(() => tr.next()); }
  else if (k === 'ArrowLeft') { e.preventDefault(); jump(() => tr.prev()); }
  else if (k === 'ArrowUp') { e.preventDefault(); setRate(Math.min(2, +$('rate').value + 0.25)); }
  else if (k === 'ArrowDown') { e.preventDefault(); setRate(Math.max(-2, +$('rate').value - 0.25)); }
  else if (k >= '1' && k <= '8') jump(() => tr.go(SHOTS.findIndex((s) => s.sec === +k - 1)));
  else if (k === 'p' || k === 'P') setMode(tr.mode === 'flow' ? 'perform' : 'flow');
  else if (k === 's' || k === 'S') $('panel').classList.toggle('on');
  else if (k === 'h' || k === 'H') document.body.classList.toggle('clean');
  else if (k === 'Escape') document.body.classList.remove('clean');
  else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
  else if (k === '0') resetCam();
  else if (k === 'l' || k === 'L') { const o = ['auto', 'on', 'off'], v = o[(o.indexOf(persist.trails) + 1) % 3]; persist.trails = v; $('trails').value = v; toast(`Foot lines in perform: ${{ auto: 'as the score has them', on: 'always', off: 'off' }[v]}`); }
});

// ---------- gestures on the dome ----------
const toDisk = (e) => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; };
let turn = null;
view.addEventListener('pointerdown', (e) => {
  view.setPointerCapture(e.pointerId); const [x, y] = toDisk(e);
  if (e.shiftKey || e.button === 2) { turn = { x: e.clientX, y: e.clientY, yaw: view3.yaw, tilt: view3.tilt }; return; }
  if (e.altKey || e.button === 1) { e.preventDefault(); turn = { move: true, x: e.clientX, y: e.clientY, fwd: view3.fwd, side: view3.side }; return; }
  if (Math.hypot(x, y) <= 1) { audio.init(); gest.start(x, y, liveT); }
});
view.addEventListener('pointermove', (e) => {
  if (turn?.move) { const s = 14 / view.clientWidth; setCam('fwd', turn.fwd - (e.clientY - turn.y) * s); setCam('side', turn.side + (e.clientX - turn.x) * s); return; }
  if (turn) { const s = 3 / view.clientWidth; setCam('yaw', turn.yaw - (e.clientX - turn.x) * s); setCam('tilt', turn.tilt + (e.clientY - turn.y) * s); return; }
  const [x, y] = toDisk(e); const m = Math.hypot(x, y); gest.move(m > 1 ? x / m : x, m > 1 ? y / m : y, liveT);
});
const up = () => {
  turn = null; const S = makeState(liveT), sh = SHOTS[S.i]; if (lastS && lastS.i === S.i) { S.tilt = lastS.tilt; S.yaw = lastS.yaw; }
  const rot = new THREE.Matrix4().makeRotationY(S.yaw || 0).multiply(new THREE.Matrix4().makeRotationX(-(S.tilt || 0)));
  gest.end(liveT, { n: sh.n, act: sh.act, colors: () => colorsNow(S), rot, engine: audio });
};
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
view.addEventListener('contextmenu', (e) => e.preventDefault());
view.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });   // no autoscroll on middle-drag
view.addEventListener('wheel', (e) => { e.preventDefault(); if (e.altKey) setCam('up', view3.up - e.deltaY * 0.004); else setCam('tilt', view3.tilt + e.deltaY * 0.001); }, { passive: false });
view.addEventListener('dblclick', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); });

// ---------- MIDI: any note = next cue, CC1 = shot progress, CC2 = speed, CC7 = volume ----------
$('bMidi').onclick = async () => {
  if (!navigator.requestMIDIAccess) { $('midiSt').textContent = 'Web MIDI is not available in this browser.'; return; }
  try {
    const acc = await navigator.requestMIDIAccess(); const ins = [...acc.inputs.values()];
    ins.forEach((inp) => inp.onmidimessage = (m) => { const [st, a, b] = m.data, ty = st & 0xf0;
      if (ty === 0x90 && b > 0) jump(() => tr.next());
      else if (ty === 0xb0) { if (a === 1) tr.setU(b / 127); else if (a === 2) setRate(b / 127 * 4 - 2); else if (a === 7) { audio.setVolume(b / 127 * 1.2); $('vol').value = b / 127 * 1.2; } } });
    $('midiSt').textContent = ins.length ? `${ins.length} input${ins.length > 1 ? 's' : ''}: ${ins.map((i) => i.name).join(', ')}` : 'No MIDI inputs found.';
  } catch (err) { $('midiSt').textContent = 'MIDI access was not granted.'; }
};

// ---------- export: PNG frames and/or an ambisonic WAV, rendered offline ----------
// Frame by frame at the chosen frame rate, however long each frame takes, so the timing is exact at any size.
// The sound is rendered in 20-second chunks with an OfflineAudioContext (with 10 s of pre-roll so notes that
// began earlier still ring), from the same notes and the continuous voices sampled at every frame.
const SR = 48000, PRE = 10, CHUNK = 20;
async function renderSound(a0, a1, ctrl, order) {   // sample indices on the film's clock
  const N = (order + 1) ** 2, A0 = a0 / SR, A1 = a1 / SR, ctx = new OfflineAudioContext(N, a1 - a0, SR), e = AudioEngine.offline(ctx, order), st = starts();
  SHOTS.forEach((sh, j) => { const a = Math.max(0, A0 - st[j]), b = Math.min(sh.dur, A1 - st[j]); if (b <= a) return; const evs = [];
    for (const m of MODULES) if (m.events && active(j, m)) m.events(sh.n, a, b, j, evs);
    for (const ev of evs) e.play(ev, st[j] + ev.t - A0); });
  for (const c of ctrl) if (c.T >= A0 && c.T < A1) e.control(c.map, c.T - A0);
  return ctx.startRendering();
}
const tName = (T) => fmt(T).replace(':', 'm') + 's';
$('bExport').onclick = async () => {
  if (exporting) { exporting = false; return; }   // a second press stops
  if (!window.showDirectoryPicker) { $('exSt').textContent = 'Needs Chrome or Edge (folder access).'; return; }
  const pics = $('exPng').checked, snd = $('exWav').checked, order = +$('ambiOrder').value;
  if (!pics && !snd) { $('exSt').textContent = 'Choose frames, sound or both.'; return; }
  let dir; try { dir = await showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { return; }
  const size = +$('exSize').value, fps = +$('exFps').value, T0 = Math.max(0, +$('exFrom').value), T1 = Math.min(total(), +$('exTo').value);
  const keep = { i: tr.i, t: tr.t, mode: tr.mode };
  pause(); exporting = true; tr.mode = 'flow'; $('bExport').textContent = '■ Stop rendering';
  if (pics) { dome.setSize(size); dome.setRes2d(Math.min(4096, size)); dome.setCube(size >= 4096 ? 2048 : 1024); }
  const n0 = Math.round(T0 * fps), n1 = Math.round(T1 * fps), t0 = performance.now();
  let wav = null, ctrl = [], c0 = Math.round(T0 * SR);
  const flushSound = async (upTo) => {   // render and write the sound up to sample upTo
    while (c0 < upTo) { const c1 = Math.min(upTo, c0 + CHUNK * SR), a0 = Math.max(0, c0 - PRE * SR);
      const buf = await renderSound(a0, c1, ctrl, order); await wav.pushBuffer(buf, c0 - a0);
      c0 = c1; ctrl = ctrl.filter((c) => c.T >= c0 / SR - PRE); }
  };
  try {
    if (snd) { wav = new WavWriter((order + 1) ** 2, SR); await wav.open(await dir.getFileHandle(`sound_ambix_order${order}_${tName(T0)}-${tName(T1)}.wav`, { create: true })); }
    for (let f = n0; f < n1 && exporting; f++) {
      const T = f / fps; tr.seekGlobal(T); const S = makeState(T); renderFrame(S, pics);
      if (snd) { const map = {}; for (const m of MODULES) if (active(S.i, m)) m.control?.(S, map); ctrl.push({ T, map });
        if (T * SR >= c0 + CHUNK * SR) await flushSound(c0 + CHUNK * SR); }
      if (pics) { const blob = await new Promise((r) => view.toBlob(r, 'image/png'));
        const fh = await dir.getFileHandle(`dome_${String(f).padStart(6, '0')}.png`, { create: true }); const w = await fh.createWritable(); await w.write(blob); await w.close(); }
      if (f % 10 === 0) { const done = (f - n0 + 1) / (n1 - n0), el = (performance.now() - t0) / 1000;
        $('exSt').textContent = `Frame ${f - n0 + 1} of ${n1 - n0} (${fmt(T)}) · ${(el / Math.max(1e-3, f - n0 + 1)).toFixed(2)} s a frame · about ${fmt(el / done - el)} left`; }
    }
    if (snd) { await flushSound(Math.round((exporting ? T1 : tr.T) * SR)); await wav.close(); }
    $('exSt').textContent = `${exporting ? 'Done' : 'Stopped'}: ${pics ? n1 - n0 + ' frames at ' + fps + ' fps' : ''}${pics && snd ? ' and ' : ''}${snd ? `a ${(order + 1) ** 2}-channel AmbiX WAV (peak ${wav.peakDb.toFixed(1)} dBFS)` : ''}.`;
  } catch (err) { $('exSt').textContent = 'Stopped: ' + err.message; console.error(err); }
  exporting = false; $('bExport').textContent = 'Render to a folder…'; tr.mode = keep.mode; tr.go(keep.i, keep.t); fit();
};
// ---------- live recording: the ambisonic WAV (and, if chosen, the picture with a binaural mix as WebM) ----------
let rec = null, recWav = null;
$('bRec').onclick = async () => {
  if (rec || recWav) { stopRecording(); return; }
  audio.init(); await audio.ac.resume();
  const order = +$('ambiOrder').value, stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  let fh = null;
  if (window.showSaveFilePicker) { try { fh = await showSaveFilePicker({ suggestedName: `total-artwork-ambix-order${order}-${stamp}.wav`, types: [{ description: 'Multichannel WAV', accept: { 'audio/wav': ['.wav'] } }] }); } catch (e) { return; } }
  recWav = new WavWriter((order + 1) ** 2, audio.ac.sampleRate); recWav.name = `total-artwork-ambix-order${order}-${stamp}.wav`; await recWav.open(fh);
  const w = recWav; await audio.startTap(order, (f32) => w.push(f32));
  if ($('recVideo').checked) {
    const stream = new MediaStream([...view.captureStream(30).getVideoTracks(), ...audio.rec.stream.getAudioTracks()]), chunks = [];
    rec = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm', videoBitsPerSecond: 40e6 });
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })); a.download = `total-artwork-${stamp}.webm`; a.click(); rec = null; };
    rec.start(1000);
  }
  $('bRec').textContent = '■ Stop recording'; if (!tr.playing) play();
};
async function stopRecording() {
  if (rec) rec.stop();
  if (recWav) { const w = recWav; recWav = null; await audio.stopTap(); await w.close(w.name); toast(`Saved the ${w.N}-channel AmbiX WAV: ${fmt(w.frames / w.sr)}, peak ${w.peakDb.toFixed(1)} dBFS`); }
  $('bRec').textContent = '● Record';
}

// ---------- layout ----------
function fit() {
  if (exporting) return;   // the export sets its own sizes
  const r = $('stage').getBoundingClientRect(), css = Math.min(r.width, r.height), px = Math.max(256, Math.round(Math.min(2048, css * Math.min(devicePixelRatio, 2)) * Q.q));
  dome.setSize(px); view.style.width = view.style.height = css + 'px';
  // the 2D layers need no more pixels than the dome shows (uploading them is the costliest part of a frame)
  const r2 = Math.min(+$('res2d').value, Q.auto ? Math.max(512, Math.ceil(px * 1.1 / 128) * 128) : 4096);
  if (r2 !== dome.back.size) dome.setRes2d(r2);
  // a cube face only needs about half the dome's pixels across (90° of the 180° image)
  const want = +$('cube').value || Math.max(256, Math.min(1024, Math.round(px * 0.56 / 64) * 64));
  if (Math.abs(want - dome.cubeSize) / dome.cubeSize > 0.12) dome.setCube(want);
}
new ResizeObserver(fit).observe($('stage'));
fit(); buildStrip(); buildList(); setRate(0);
requestAnimationFrame(frame);
$('load').textContent = `${SHOTS.length} shots · ${fmt(total())} · press play to begin`;
// for the console: __film.sheet([['07', 0.5], ['12', 0.3]]) shows a contact sheet of those moments (click it to close)
async function sheet(list, cols = 4, s = 220) {
  $('start').classList.add('gone'); const wasPlaying = tr.playing; tr.playing = false;
  const rows = Math.ceil(list.length / cols), c = document.createElement('canvas'); c.width = cols * s; c.height = rows * (s + 16);
  const x = c.getContext('2d'); x.fillStyle = '#333'; x.fillRect(0, 0, c.width, c.height); x.font = '12px sans-serif';
  for (let k = 0; k < list.length; k++) {
    const [n, u] = list[k], i = shotIndex[n]; tr.go(i, u * SHOTS[i].dur);
    renderFrame(makeState(liveT));
    const cx = (k % cols) * s, cy = Math.floor(k / cols) * (s + 16); x.drawImage(view, cx, cy, s, s); x.fillStyle = '#fff'; x.fillText(`${n} u=${u}`, cx + 4, cy + s + 12);
  }
  let im = $('sheetimg'); if (!im) { im = document.createElement('img'); im.id = 'sheetimg'; im.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#222;max-width:100vw;max-height:100vh;cursor:pointer'; im.onclick = () => im.remove(); document.body.appendChild(im); }
  im.src = c.toDataURL(); tr.playing = wasPlaying; return 'ok';
}
/** __film.bench('25') -> average milliseconds to draw one frame of that shot (GPU included) */
function bench(n, frames = 20) {
  const i = shotIndex[n], gl = dome.renderer.getContext(), px = new Uint8Array(4); tr.go(i, SHOTS[i].dur * 0.5);
  const t0 = performance.now(); for (let k = 0; k < frames; k++) { tr.t += 0.033; renderFrame(makeState(liveT + k * 0.033)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  return +((performance.now() - t0) / frames).toFixed(1);
}
window.__film = { tr, dome, audio, SHOTS, starts, sheet, bench, gest, colorsNow: () => colorsNow(lastS), Q, renderSound, WavWriter, makeState, renderFrame, MODULES, active };
// ---------- sound stops when the page is closed or hidden ----------
// (a hidden tab or a closed preview pane keeps the page alive; the music should not keep playing)
let pausedByHide = false;
document.addEventListener('visibilitychange', () => {
  if (exporting || rec || recWav) return;
  if (document.hidden) { if (tr.playing) { pause(); pausedByHide = true; } audio.ac?.suspend(); }
  else { audio.ac?.resume(); pausedByHide = false; }
});
addEventListener('pagehide', () => { try { pause(); audio.ac?.close(); } catch (e) { /* already closed */ } });
