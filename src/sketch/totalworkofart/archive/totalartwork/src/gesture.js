// Live performance layer: draw on the dome with a pointer (mouse, pen, touch, or a tracked point).
// A drag draws a line that sounds while it is drawn and is placed where it is drawn.
// A click does something different in every shot, in that shot's own vocabulary and colours:
//   Albers    01 stamps a square whose colour follows the plate (it recolours when the plate changes),
//             02 opens nested squares, 03 a displaced pair, 04–05 a small study, 06 a square that shrinks
//   Klee      07 releases a new point, 08–09 throws out a line, 10 a line in one of the ten behaviours
//   Kandinsky 12 two lines crossing with a form at the crossing, 13 an enclosed form, 14–15 a plane
//   Volume    19–20 a solid flies out where you click, 21–22 an arch rises
//   Ballet    yellow balls, pink discs and rings, black spirals and wires, in the costumes' colours
//   VII       28–30 a burst of fragments, 29 a white skeleton star, 31 fragments gather into a square
//   VIII      all of them, in turn
import * as THREE from 'three';
import { dirFromDisk, hash, clamp, mtof, TAU, ease, smooth } from './util.js';
import { ink } from './print.js';

const KIND = {
  '01': 'stamp', '02': 'open', '03': 'displace', '04': 'study', '05': 'study', '06': 'shrink',
  '07': 'point', '08': 'throw', '09': 'throw', '10': 'behaviour',
  '12': 'cross', '13': 'enclose', '14': 'plane', '15': 'plane',
  '19': 'solid', '20': 'solid', '22': 'arch3',
  '26': 'balls', '28': 'burst', '28b': 'plane', '29': 'star', '30': 'burst', '31': 'behaviour', '32': 'behaviour', '33': 'point',
};
const ACT_KIND = { yellow: 'balls', pink: 'discs', black: 'spirals' };
const CYCLE = ['stamp', 'study', 'point', 'behaviour', 'cross', 'enclose', 'plane', 'balls', 'discs', 'spirals', 'star', 'burst'];
const LIFE = 7;
const PERC = { stamp: 'bell', open: 'bell', displace: 'pluck', study: 'bell', shrink: 'bell', point: 'click', throw: 'pluck', behaviour: 'pluck', cross: 'wood', enclose: 'wood', plane: 'metal',
  solid: 'drum', arch3: 'drum', balls: 'wood', discs: 'metal', spirals: 'pluck', panel: 'bell', burst: 'click', star: 'click', gather: 'metal' };

export class Gestures {
  constructor() { this.strokes = []; this.accents = []; this.solids = []; this.down = null; this.n = 0; }
  /** 3D accents need the scene: a small pool of ink solids */
  init(dome) {
    this.group = new THREE.Group(); dome.scene.add(this.group);
    const geos = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(0.5, 0.5, 1, 32), new THREE.ConeGeometry(0.6, 1, 3), new THREE.SphereGeometry(0.5, 24, 12)];
    const arch = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(-0.3, 0), new THREE.Vector2(-0.3, 0.9)]); arch.absarc(0, 0.9, 0.3, Math.PI, 0, true); arch.lineTo(0.3, 0); arch.lineTo(0.5, 0); arch.lineTo(0.5, 1.4); arch.lineTo(-0.5, 1.4); arch.closePath();
    this.archGeo = new THREE.ExtrudeGeometry(arch, { depth: 0.3, bevelEnabled: false });
    this.pool = Array.from({ length: 16 }, (_, k) => { const m = new THREE.Mesh(geos[k % 4], ink('#ffffff', { transparent: true })); m.visible = false; this.group.add(m); return m; });
    this.geos = geos;
  }
  start(x, y, now) { this.down = { pts: [[x, y, now]], id: this.n++ }; this.strokes.push(this.down); }
  move(x, y, now) { if (this.down) { const p = this.down.pts, l = p[p.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 0.004) p.push([x, y, now]); } }
  /** ctx: { n, act, colors: () => [...], rot: Matrix4 (dome tilt/turn), engine } */
  end(now, ctx) {
    const d = this.down; this.down = null; if (!d) return;
    const p = d.pts, len = p.reduce((a, q, i) => i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0);
    if (len < 0.01 && now - p[0][2] < 0.35) { this.strokes.pop(); this.click(p[0][0], p[0][1], now, ctx); }
    else d.end = now;
  }
  click(x, y, now, ctx) {
    const k = this.n++;
    let kind = KIND[ctx.n] || (ctx.act && ACT_KIND[ctx.act]) || 'stamp';
    const cols = ctx.colors(), a = { x, y, t: now, k, kind, n: ctx.n, idx: k, cols: cols.slice() };
    if (kind === 'solid' || kind === 'arch3') this.solid(a, ctx);
    else this.accents.push(a);
    const e = ctx.engine; if (e?.ac) {
      const el = 1 - Math.hypot(x, y), dir = dirFromDisk(x, y);
      e.play({ kind: 'perc', perc: PERC[kind] || 'wood', f: mtof(52 + Math.round(el * 26) + [0, 4, 7, 12][k % 4]), gain: 0.16, dir, wet: 0.4 }, e.now);
      if (kind === 'enclose' || kind === 'study') [0, 4, 7].forEach((iv, j) => e.play({ kind: 'tone', midi: 55 + iv + Math.round(el * 12), dur: 1.8, attack: 0.05, release: 1.5, type: 'triangle', cutoff: 1800, gain: 0.035, dir, wet: 0.45 }, e.now + j * 0.03));
    }
  }
  solid(a, ctx) {
    const m = this.pool[a.k % this.pool.length], v = new THREE.Vector3(...dirFromDisk(a.x, a.y)).applyMatrix4(ctx.rot);
    if (a.kind === 'arch3') { m.geometry = this.archGeo; v.y = Math.min(v.y, -0.05); }
    else m.geometry = this.geos[a.k % 4];
    m.material.color.set(a.cols[a.k % a.cols.length] || '#ffffff');
    this.solids = this.solids.filter((s) => s.m !== m); this.solids.push({ ...a, m, dir: v.normalize(), spin: [hash(a.k, 1) - 0.5, hash(a.k, 2) - 0.5] });
  }
  /** continuous voice for the line being drawn */
  control(out, now) {
    const d = this.down; if (!d || d.pts.length < 2) return;
    const [x, y] = d.pts[d.pts.length - 1], r = Math.hypot(x, y), sp = d.pts.length > 3 ? Math.hypot(x - d.pts[d.pts.length - 3][0], y - d.pts[d.pts.length - 3][1]) : 0;
    out.gesture = { f: mtof(48 + (1 - clamp(r)) * 36), gain: 0.06 + Math.min(0.08, sp * 2), type: 'triangle', cutoff: 2400, dir: dirFromDisk(x, y), wet: 0.35, glide: 0.03 };
  }
  /** draw on the front layer; place the 3D solids. colorsNow: the shot's colours this frame */
  draw(c, now, light, colorsNow, S) {
    const ink2 = light ? '#151515' : '#f4f1ea';
    this.strokes = this.strokes.filter((s) => !s.end || now - s.end < 10);
    this.accents = this.accents.filter((a) => now - a.t < LIFE && now >= a.t);
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const s of this.strokes) {
      const age = s.end ? (now - s.end) / 10 : 0; c.globalAlpha = 1 - age; c.strokeStyle = ink2;
      const p = s.pts; c.lineWidth = 0.006; c.beginPath(); c.moveTo(p[0][0], p[0][1]); for (const q of p) c.lineTo(q[0], q[1]); c.stroke();
      if (!s.end) { const l = p[p.length - 1]; c.fillStyle = ink2; c.beginPath(); c.arc(l[0], l[1], 0.012, 0, 7); c.fill(); }
    }
    for (const a of this.accents) { const age = now - a.t; c.save(); c.globalAlpha = clamp((LIFE - age) / 2); drawAccent(c, a, age, colorsNow, ink2); c.restore(); }
    c.globalAlpha = 1;
    // 3D solids fly outward from where they were clicked
    this.solids = this.solids.filter((s) => now - s.t < 9);
    for (const m of this.pool) m.visible = false;
    for (const s of this.solids) {
      const age = now - s.t, m = s.m, g = ease(clamp(age * 1.5));
      if (s.kind === 'arch3') { m.position.copy(s.dir).multiplyScalar(9); m.position.y = -1.6; m.scale.set(3, 3 * g, 3); m.rotation.set(0, Math.atan2(-s.dir.x, -s.dir.z) + Math.PI, 0); }
      else { m.position.copy(s.dir).multiplyScalar(4 + age * 1.4); m.rotation.set(age * s.spin[0] * 2, age * s.spin[1] * 2, 0); m.scale.setScalar(1.1 * g); }
      m.material.opacity = clamp((9 - age) / 2); m.visible = true;
    }
    if (this.solids.length) S.three = true;
    return this.strokes.length > 0 || this.accents.length > 0;
  }
}

const pick = (a, cols, j = 0) => { const C = cols.length ? cols : a.cols; return C[(a.idx + j) % C.length] || '#ffffff'; };
function drawAccent(c, a, age, colorsNow, ink2) {
  const { x, y } = a, g = ease(clamp(age * 2.5)), h = (i) => hash(a.k, i);
  c.translate(x, y);
  switch (a.kind) {
    case 'stamp': {   // the colour is chosen now, from the plate showing now
      const s = 0.07 * g; c.fillStyle = pick(a, colorsNow); c.fillRect(-s, -s, 2 * s, 2 * s); break; }
    case 'open': for (let j = 0; j < 4; j++) { const s = 0.12 * g * (1 + age * 0.25) * 0.72 ** j; c.fillStyle = pick(a, colorsNow, j); c.fillRect(-s, -s - j * 0.012, 2 * s, 2 * s); } break;
    case 'displace': { const s = 0.07 * g, d = 0.04 * smooth(clamp(age / 2)); c.fillStyle = pick(a, colorsNow); c.fillRect(-s, -s, 2 * s, 2 * s); c.fillStyle = pick(a, colorsNow, 1); c.fillRect(-s * 0.5 + d, -s * 0.5 + d * 0.6, s, s); break; }
    case 'study': for (let j = 0; j < 3; j++) { const s = 0.08 * g * 0.66 ** j; c.fillStyle = pick(a, colorsNow, j); c.fillRect(-s, -s + j * 0.02 * g, 2 * s, 2 * s); } break;
    case 'shrink': { const s = 0.09 * (1 - smooth(clamp(age / 3))) + 0.008; c.fillStyle = pick(a, colorsNow); c.fillRect(-s, -s, 2 * s, 2 * s); break; }
    case 'point': { const t = age * 0.6, px = Math.sin(t * 2 + h(1) * 6) * t * 0.15, py = Math.cos(t * 1.3 + h(2) * 6) * t * 0.15; c.fillStyle = ink2; c.beginPath(); c.arc(px, py, 0.011, 0, TAU); c.fill(); break; }
    case 'throw': case 'behaviour': {
      const L = 0.25 * ease(clamp(age / 1.5)), b = a.kind === 'throw' ? 1 : a.k % 5, ang = h(3) * TAU; c.rotate(ang); c.strokeStyle = ink2; c.lineWidth = 0.005;
      if (b === 1) { c.beginPath(); c.moveTo(0, 0); for (let s = 0; s <= 1; s += 0.05) c.lineTo(s * L, Math.sin(s * 6) * 0.03 * s); c.stroke(); }
      else if (b === 0) { c.beginPath(); c.moveTo(0, 0); c.lineTo(L, 0); c.stroke(); }
      else if (b === 2) { c.setLineDash([0.012, 0.01]); c.beginPath(); c.moveTo(0, 0); c.lineTo(L, 0); c.stroke(); c.setLineDash([]); }
      else if (b === 3) { for (let s = 0; s < 1; s += 0.1) { c.lineWidth = 0.002 + 0.012 * Math.abs(Math.sin(s * 9)); c.beginPath(); c.moveTo(s * L, 0); c.lineTo((s + 0.1) * L, 0); c.stroke(); } }
      else { c.beginPath(); c.moveTo(0, 0); for (let s = 1; s <= 8; s++) c.lineTo(s / 8 * L, (s % 2 ? 1 : -1) * 0.025); c.stroke(); }
      break; }
    case 'cross': { const L = 0.2 * g; c.strokeStyle = ink2; c.lineWidth = 0.004; c.rotate(h(4) * 3); c.beginPath(); c.moveTo(-L, 0); c.lineTo(L, 0); c.moveTo(-L * 0.7, -L * 0.7); c.lineTo(L * 0.7, L * 0.7); c.stroke();
      c.fillStyle = pick(a, colorsNow); c.beginPath(); c.arc(0, 0, 0.022 * ease(clamp(age * 3 - 0.3)), 0, TAU); c.fill(); break; }
    case 'enclose': { const s = 0.06 * g, sh = a.k % 3; c.fillStyle = pick(a, colorsNow); c.beginPath();
      if (sh === 0) { c.moveTo(0, -s * 1.2); c.lineTo(s * 1.05, s * 0.6); c.lineTo(-s * 1.05, s * 0.6); c.closePath(); } else if (sh === 1) c.arc(0, 0, s, 0, TAU); else c.rect(-s, -s, 2 * s, 2 * s); c.fill(); break; }
    case 'plane': { const s = 0.09 * g, d = age * 0.02; c.rotate(h(5) * 3 + age * 0.15 * (h(6) - 0.5)); c.translate(d, -d); c.fillStyle = pick(a, colorsNow); if (a.k % 2) { c.beginPath(); c.arc(0, 0, s, 0, TAU); c.fill(); } else c.fillRect(-s * 1.3, -s * 0.5, s * 2.6, s); break; }
    case 'balls': for (let j = 0; j < 5; j++) { const an = j / 5 * TAU + h(7) * 6, r = 0.07 * ease(clamp(age)); c.fillStyle = pick(a, colorsNow, j); c.beginPath(); c.arc(Math.cos(an) * r, Math.sin(an) * r + age * 0.01 * j, 0.018 * g, 0, TAU); c.fill(); } break;
    case 'discs': for (let j = 0; j < 3; j++) { c.strokeStyle = pick(a, colorsNow, j); c.lineWidth = 0.012; c.beginPath(); c.arc(0, 0, (0.025 + j * 0.022) * g * (1 + age * 0.1), 0, TAU); c.stroke(); } c.fillStyle = pick(a, colorsNow, 3); c.beginPath(); c.arc(0, 0, 0.018 * g, 0, TAU); c.fill(); break;
    case 'spirals': { c.strokeStyle = pick(a, colorsNow); c.lineWidth = 0.004; c.beginPath(); const T = 3 * TAU * ease(clamp(age / 1.5)); for (let t = 0; t <= T; t += 0.15) { const r = 0.004 + t * 0.006; c.lineTo(Math.cos(t + age) * r, Math.sin(t + age) * r); } c.stroke(); break; }
    case 'panel': for (let j = 0; j < 4; j++) { const s = 0.1 * g * 0.7 ** j; c.fillStyle = pick(a, colorsNow, j); c.fillRect(-s, -s - j * 0.01, 2 * s, 2 * s); } break;
    case 'burst': for (let j = 0; j < 14; j++) { const an = hash(a.k, j) * TAU, r = 0.18 * ease(clamp(age / 2)) * (0.4 + hash(a.k, j, 2)), s = 0.01 + 0.012 * hash(a.k, j, 3); c.fillStyle = j % 3 ? '#f4f1ea' : pick(a, colorsNow, j); c.save(); c.translate(Math.cos(an) * r, Math.sin(an) * r); c.rotate(age * (j - 7) * 0.3); c.fillRect(-s, -s * (j % 4 ? 0.3 : 1), 2 * s, 2 * s * (j % 4 ? 0.3 : 1)); c.restore(); } break;
    case 'star': { c.strokeStyle = '#f4f1ea'; c.lineWidth = 0.003; c.beginPath(); for (let j = 0; j < 9; j++) { const an = j / 9 * TAU + h(8), r = 0.12 * g * (0.5 + hash(a.k, j)); c.moveTo(0, 0); c.lineTo(Math.cos(an) * r, Math.sin(an) * r); } c.stroke(); break; }
    case 'gather': for (let j = 0; j < 12; j++) { const an = hash(a.k, j) * TAU, r = 0.18 * (1 - ease(clamp(age / 2))), tx = ((j % 4) - 1.5) * 0.02, ty = (Math.floor(j / 4) - 1) * 0.02; c.fillStyle = pick(a, colorsNow, j); c.fillRect(Math.cos(an) * r + tx - 0.009, Math.sin(an) * r + ty - 0.009, 0.018, 0.018); } break;
  }
}
