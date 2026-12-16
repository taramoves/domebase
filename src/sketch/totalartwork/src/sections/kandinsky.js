// III. Line and plane, after Kandinsky's Point and Line to Plane (shots 12–15), and their return in 32–33.
// At the end of 15 every plane hands its exact pose to the volumes of 19 (volume.js), which extrude it.
// Every plane is defined once in 3D (a flat polygon facing the audience). In 12–13 it is drawn on the
// 2D layer as its exact projection; from 14 the 3D mesh takes over, so the handoff is invisible and the
// planes can then expand, overlap, pass behind one another, tilt and move in depth.
import * as THREE from 'three';
import { clamp, lerp, ease, smooth, seg, hash, mixHex, dirFromDisk, diskFromDir, dirAzEl, TAU, window4 } from '../util.js';
import { SHOTS, shotIndex } from '../score.js';
import { ink, setFlat } from '../print.js';
import { ensembleLines, mainLine, strokePts } from './klee.js';

export const KP = { red: '#d63a2f', yellow: '#f2c12e', blue: '#2557b8', pink: '#ef9cbf', green: '#2f7a57', orange: '#f08a24', violet: '#7b5ea7', ink: '#151515', sky: '#5cb8d6' };
export const PAPER = '#ece4d0', NIGHT = '#12141c';
const PAL = [KP.red, KP.yellow, KP.blue, KP.pink, KP.green, KP.orange, KP.violet, KP.ink, KP.sky];

// ---------- 12: the lines ----------
let LINES = null;       // [{ pts (from section II), A, B, E0, E1, w, born: [u0, u1] }]
function chordEnds(A, B) {   // extend the line A->B to the rim (r = 0.985)
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const b = A[0] * ux + A[1] * uy, c = A[0] ** 2 + A[1] ** 2 - 0.985 ** 2, d = Math.sqrt(Math.max(0, b * b - c));
  return [[A[0] + ux * (-b - d), A[1] + uy * (-b - d)], [A[0] + ux * (-b + d), A[1] + uy * (-b + d)]];
}
function buildLines() {
  const src = [mainLine('10', 1), ...ensembleLines(1).map((l) => ({ pts: l.pts }))];
  LINES = src.map((l, i) => {
    // straighten onto the line's main direction (through its centre): every point slides sideways onto it
    const keep = l.pts.filter((p) => !l.s || p.s > l.s - 6), N = keep.length;
    let cx = 0, cy = 0; for (const p of keep) { cx += p.x / N; cy += p.y / N; }
    let sxx = 0, syy = 0, sxy = 0; for (const p of keep) { const dx = p.x - cx, dy = p.y - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), d = [Math.cos(th), Math.sin(th)];
    const proj = keep.map((p) => (p.x - cx) * d[0] + (p.y - cy) * d[1]), t0 = Math.min(...proj), t1 = Math.max(...proj);
    const A = [cx + d[0] * t0, cy + d[1] * t0], B = [cx + d[0] * t1, cy + d[1] * t1];
    const [E0, E1] = chordEnds(A, B);
    return { pts: keep, proj: proj.map((t) => [cx + d[0] * t, cy + d[1] * t]), A, B, E0, E1, w: [0.004, 0.007, 0.012, 0.005, 0.02, 0.004, 0.009][i % 7], old: true, mainHead: i === 0 };
  });
  for (let k = 0; k < 5; k++) {   // new long lines, swept in from the rim
    const a = 0.4 + k * 1.37 + 0.3 * hash(k, 31), b = a + 2.2 + 1.1 * hash(k, 32);
    const E0 = [Math.sin(a) * 0.985, Math.cos(a) * 0.985], E1 = [Math.sin(b) * 0.985, Math.cos(b) * 0.985];
    LINES.push({ A: E0, B: E1, E0, E1, w: [0.006, 0.014, 0.004, 0.024, 0.008][k], old: false, born: [0.3 + k * 0.05, 0.5 + k * 0.05] });
  }
}
function segX(p, p2, q, q2) {
  const r = [p2[0] - p[0], p2[1] - p[1]], s = [q2[0] - q[0], q2[1] - q[1]], d = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(d) < 1e-9) return null;
  const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / d, u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / d;
  return t > 0 && t < 1 && u > 0 && u < 1 ? [p[0] + t * r[0], p[1] + t * r[1]] : null;
}

// ---------- intersections (12) and planes (13–16) ----------
let CROSS = null, PLANES = null, HERO = null;
function build() {
  buildLines();
  const X = [];
  for (let i = 0; i < LINES.length; i++) for (let j = i + 1; j < LINES.length; j++) {
    const p = segX(LINES[i].E0, LINES[i].E1, LINES[j].E0, LINES[j].E1); if (p && Math.hypot(...p) < 0.9) X.push({ p, i, j });
  }
  X.sort((a, b) => Math.hypot(...a.p) - Math.hypot(...b.p));
  CROSS = X.filter((x, k) => k < 4 || hash(x.i, x.j, 3) < 0.55).slice(0, 26).map((x, k, arr) => ({ ...x, kind: ['circle', 'triangle', 'square'][Math.floor(hash(x.i, x.j) * 3)], s: 0.018 + 0.022 * hash(x.j, x.i), at: 0.45 + 0.5 * k / arr.length }));
  // enclosed triangles from triples of lines
  const tris = [];
  for (let a = 0; a < LINES.length; a++) for (let b = a + 1; b < LINES.length; b++) for (let c = b + 1; c < LINES.length; c++) {
    const L = (k) => [LINES[k].E0, LINES[k].E1];
    const p = segX(...L(a), ...L(b)), q = segX(...L(b), ...L(c)), r = segX(...L(a), ...L(c)); if (!p || !q || !r) continue;
    const area = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
    const cen = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3];
    if (area > 0.006 && area < 0.09 && Math.hypot(...cen) < 0.85) tris.push({ v: [p, q, r], area, cen });
  }
  tris.sort((x, y) => y.area - x.area);
  const chosen = []; for (const t of tris) { if (chosen.every((c) => Math.hypot(c.cen[0] - t.cen[0], c.cen[1] - t.cen[1]) > 0.28)) chosen.push(t); if (chosen.length >= 8) break; }
  // planes: triangles, then circles and squares at some crossings
  const defs = chosen.map((t, k) => ({ kind: 'tri', v2: t.v, cen: t.cen, col: PAL[(k * 3 + 1) % PAL.length] }));
  CROSS.filter((x, k) => k % 3 === 0).slice(0, 7).forEach((x, k) => defs.push(k % 2 ? { kind: 'square', cen: x.p, s: 0.07 + 0.06 * hash(k, 41), rot: hash(k, 42) * 1.5, col: [KP.red, KP.ink, KP.orange][k % 3] } : { kind: 'circle', cen: x.p, s: 0.06 + 0.08 * hash(k, 43), col: [KP.blue, KP.violet, KP.sky, KP.pink][k % 4], rings: k % 4 === 0 }));
  // the hero: a red square at the front that will become the first folded plane in IV
  defs.push({ kind: 'square', cen: [0.06, 0.42], s: 0.11, rot: 0.2, col: KP.red, hero: true });
  PLANES = defs.map((d, k) => makePlane(d, k, defs.length));
  HERO = PLANES.find((p) => p.hero);
}
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function basisAt(c) { const up = Math.abs(c.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0); const e1 = new THREE.Vector3().crossVectors(up, c).normalize(); if (Math.abs(c.y) > 0.98) e1.set(1, 0, 0); const e2 = new THREE.Vector3().crossVectors(c, e1).normalize(); return [e1, e2]; }
/** a plane: flat polygon at distance R, facing the centre; local 2D outline in units of distance */
function makePlane(d, k, n) {
  const R = 12 - 4 * k / n, c = V(dirFromDisk(...d.cen)).normalize(), [e1, e2] = basisAt(c);
  const onPlane = (xy) => { const p = V(dirFromDisk(...xy)).normalize(); const t = R / Math.max(0.2, p.dot(c)); p.multiplyScalar(t).sub(c.clone().multiplyScalar(R)); return [p.dot(e1), p.dot(e2)]; };
  let loc;
  if (d.kind === 'tri') loc = d.v2.map(onPlane);
  else {
    const ang = d.s * Math.PI / 2, h = R * Math.tan(ang);      // angular size from the 2D size
    if (d.kind === 'circle') loc = Array.from({ length: 64 }, (_, i) => [Math.cos(i / 64 * TAU) * h, Math.sin(i / 64 * TAU) * h]);
    else loc = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const r = d.rot || 0; return [(a * Math.cos(r) - b * Math.sin(r)) * h * 0.72, (a * Math.sin(r) + b * Math.cos(r)) * h * 0.72]; });
  }
  const shape = new THREE.Shape(loc.map(([a, b]) => new THREE.Vector2(a, b)));
  const mat = ink(d.col, { side: THREE.DoubleSide, transparent: true, flat: 1 });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), mat);
  const g = new THREE.Group(); g.add(mesh);
  if (d.rings) for (let r = 0; r < 3; r++) { const rm = new THREE.Mesh(new THREE.RingGeometry(Math.hypot(...loc[0]) * (1.15 + r * 0.22), Math.hypot(...loc[0]) * (1.22 + r * 0.22), 64), ink(PAL[(r * 2 + 3) % 9], { side: THREE.DoubleSide, transparent: true, flat: 1 })); rm.position.z = -0.01 * (r + 1); g.add(rm); }
  const rest = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(e1, e2, c));
  g.visible = false;
  return { ...d, k, R, c, e1, e2, loc, g, mesh, mat, rest, born: 0.05 + 0.7 * k / n, hsize: Math.max(...loc.map((p) => Math.hypot(...p))) };
}
/** draw the plane's projection on the 2D layer (12–13), grown from its centre by k */
function drawPlane2D(cx, p, k, alpha) {
  if (k <= 0) return;
  const pts = [], M = p.loc.length, C3 = p.c.clone().multiplyScalar(p.R);
  const proj = (a, b) => { const w = C3.clone().addScaledVector(p.e1, a * k).addScaledVector(p.e2, b * k); return diskFromDir(w.x, w.y, w.z); };
  for (let i = 0; i < M; i++) { const [a0, b0] = p.loc[i], [a1, b1] = p.loc[(i + 1) % M], steps = M > 8 ? 1 : 10; for (let s = 0; s < steps; s++) pts.push(proj(lerp(a0, a1, s / steps), lerp(b0, b1, s / steps))); }
  cx.globalAlpha = alpha; cx.fillStyle = p.col; cx.beginPath(); pts.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y))); cx.closePath(); cx.fill();
  if (p.rings) for (let r = 0; r < 3; r++) { const [x, y] = proj(0, 0), rr = Math.hypot(...p.loc[0]) * (1.185 + r * 0.22) * k, [ex] = proj(rr, 0); cx.strokeStyle = PAL[(r * 2 + 3) % 9]; cx.lineWidth = Math.abs(ex - x) * 0.06; cx.beginPath(); cx.arc(x, y, Math.abs(ex - x), 0, TAU); cx.stroke(); }
  cx.globalAlpha = 1;
}
function drawCross(cx, x, k) {
  const s = x.s * easeBack(k), [px, py] = x.p; if (s <= 0) return;
  cx.fillStyle = x.kind === 'circle' ? KP.blue : x.kind === 'triangle' ? KP.yellow : KP.red; cx.beginPath();
  if (x.kind === 'circle') cx.arc(px, py, s, 0, TAU);
  else if (x.kind === 'triangle') { cx.moveTo(px, py - s * 1.2); cx.lineTo(px + s * 1.04, py + s * 0.6); cx.lineTo(px - s * 1.04, py + s * 0.6); cx.closePath(); }
  else cx.rect(px - s * 0.85, py - s * 0.85, s * 1.7, s * 1.7);
  cx.fill();
}
const easeBack = (t) => { t = clamp(t); const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

// ---------- 3D motion of the planes (14, 15, 16, 32, 33) ----------
const HERO_POS = new THREE.Vector3(...dirAzEl(0, 0.6)).multiplyScalar(5), HERO_HALF = 1;
export const HERO_POSE = { pos: HERO_POS, half: HERO_HALF, quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3().crossVectors(HERO_POS.clone().normalize(), new THREE.Vector3(1, 0, 0)).normalize(), HERO_POS.clone().normalize())), col: KP.red };
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color(), _c2 = new THREE.Color();
function pose(p, S) {
  const n = S.n, u = S.u, h = (k) => hash(p.k, k);
  let depth = 1, roll = 0, tiltA = 0, tiltB = 0, grow = 1, az = 0, el = 0, lit = 0, col = p.col, op = 1;
  if (n === '14' || n === '15') {
    const e = n === '14' ? ease(u) : 1;
    grow = 1 + e * (0.3 + 1.4 * h(1)); roll = e * (h(2) - 0.5) * 1.6; depth = 1 + e * (h(3) - 0.5) * 0.7;
    az = e * (h(4) - 0.5) * 0.5; el = e * (h(5) - 0.5) * 0.25;
    const newCol = h(6) < 0.6 ? PAL[Math.floor(h(7) * 9)] : p.col;
    col = n === '14' ? mixHex(p.col, newCol, smooth(seg(u, 0.35 + 0.3 * h(8), 0.6 + 0.3 * h(8)))) : newCol;
  }
  if (n === '15') {
    const e = ease(u);
    tiltA = e * (h(9) - 0.5) * 2.4; tiltB = e * (h(10) - 0.5) * 1.6; depth *= 1 + e * (h(11) - 0.5) * 1.1 + 0.25 * e * Math.sin(S.since('15') * (0.2 + 0.3 * h(12)) + h(13) * 6);
    roll += e * 0.25 * Math.sin(S.since('15') * 0.3 + h(14) * 6); lit = smooth(seg(u, 0.1, 0.7));
  }
  if (n === '32' || n === '33') {
    const t = S.since('32'), e = n === '32' ? smooth(seg(u, 0.1, 0.5)) : 1;
    op = e * (n === '33' ? 1 - smooth(seg(u, 0.3, 0.8)) : 1); grow = 0.55 * (n === '33' ? 1 - 0.7 * smooth(seg(u, 0.2, 0.8)) : 1);
    tiltA = 0.6 * Math.sin(t * 0.25 + h(9) * 6); roll = t * 0.1 * (h(2) - 0.5); lit = 0.5; depth = 0.9 + 0.3 * h(3);
  }
  return { depth, roll, tiltA, tiltB, grow, az, el, lit, col, op };
}

/** where plane p is this frame: position, rotation, uniform scale, colour, opacity, light */
function placeOf(p, S) {
  const P = pose(p, S), n = S.n, u = S.u;
  const dir = p.c.clone();
  if (P.az || P.el) dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), P.az).applyAxisAngle(p.e1, P.el);
  const pos = dir.multiplyScalar(p.R * P.depth), quat = p.rest.clone().multiply(_q2.setFromEuler(_e.set(P.tiltB, P.tiltA, P.roll)));
  let scale = P.depth * P.grow;
  if (p.hero && n === '15') {          // the red square settles in front of the audience
    const e = ease(seg(u, 0.55, 1));
    pos.lerp(HERO_POS, e); quat.slerp(HERO_POSE.quat, e); scale = lerp(scale, HERO_HALF / (p.hsize / Math.SQRT2), e);
    P.col = mixHex(P.col, KP.red, e); P.lit = lerp(P.lit, 1, e);
  }
  return { pos, quat, scale, col: P.col, op: P.op, lit: P.lit };
}
/** every plane as it stands at the very end of 15: where the volumes of 19 begin */
export function planesAtEnd() {
  const i = shotIndex['15'], D = SHOTS[i].dur, S = { n: '15', u: 1, t: D, since: () => D };
  return PLANES.map((p) => ({ p, ...placeOf(p, S) }));
}

export default {
  name: 'kandinsky',
  accentColors() { return PAL.filter((c) => c !== KP.ink); },
  init(dome) { build(); for (const p of PLANES) dome.scene.add(p.g); },
  frame(S) {
    const n = S.n, u = S.u, c = S.back.ctx;
    const show3d = S.in('14', '15') || S.in('32', '33');
    for (const p of PLANES) p.g.visible = false;
    if (!S.in('12', '15') && !S.in('32', '33')) return;
    // ----- ground -----
    if (S.in('12', '15')) {
      const g = n === '12' ? '#000000' : n === '15' ? mixHex(PAPER, NIGHT, smooth(seg(u, 0.25, 0.95))) : PAPER;
      c.fillStyle = g; c.fillRect(-1.1, -1.1, 2.2, 2.2);
      S.light = n !== '15' || u < 0.6;
    }
    // 12: the paper spreads out from the zenith; the lines are black on it and still white beyond it
    const wipe = n === '12' ? 1.03 * ease(seg(u, 0.18, 0.6)) : 0;
    if (wipe > 0) { c.fillStyle = PAPER; c.beginPath(); c.arc(0, 0, wipe, 0, TAU); c.fill(); }
    // ----- lines -----
    const drawLines = (ink) => {
      ink = ink || (n === '15' ? mixHex(KP.ink, '#f4f1ea', smooth(seg(u, 0.4, 0.95))) : n === '32' ? '#151515' : KP.ink);
      const st = n === '12' ? ease(seg(u, 0, 0.3)) : 1, ext = n === '12' ? ease(seg(u, 0.2, 0.45)) : 1;
      const fadeLines = n === '13' ? 1 - 0.45 * smooth(seg(u, 0.55, 1)) : n === '14' ? 0.55 * (1 - 0.5 * smooth(u)) : n === '15' ? 0.28 * (1 - smooth(seg(u, 0.5, 1))) : n === '32' ? 0.35 * smooth(seg(u, 0.4, 0.8)) : 1;
      const thick = n === '13' ? 1 + 1.5 * window4(u, 0.25, 0.5, 0.6, 0.9) : 1;
      LINES.forEach((L, li) => {
        if (L.old && st < 1) {         // still a drawn Klee line, straightening into its chord
          const n0 = L.pts.length - 1, pts = L.pts.map((p, k) => ({ x: lerp(p.x, L.proj[k][0], st), y: lerp(p.y, L.proj[k][1], st), w: lerp(p.w, L.w, st), on: st > 0.5 || p.on }));
          strokePts(c, pts, ink, 1, L.mainHead ? lerp(0.6, 0.02, st) : 0);   // the main line's tail was fading in 10; it fills in as it straightens
          if (st < 0.5) { const h = pts[n0]; c.globalAlpha = 1 - st / 0.5; c.fillStyle = ink; c.beginPath(); c.arc(h.x, h.y, L.mainHead ? 0.0108 : 0.01, 0, TAU); c.fill(); c.globalAlpha = 1; }
          return;
        }
        let a = L.A, b = L.B;
        if (L.old) { a = [lerp(L.A[0], L.E0[0], ext), lerp(L.A[1], L.E0[1], ext)]; b = [lerp(L.B[0], L.E1[0], ext), lerp(L.B[1], L.E1[1], ext)]; }
        else if (n === '12') { const g = ease(seg(u, ...L.born)); if (g <= 0) return; b = [lerp(L.E0[0], L.E1[0], g), lerp(L.E0[1], L.E1[1], g)]; }
        c.globalAlpha = fadeLines; c.strokeStyle = ink; c.lineCap = 'butt'; c.lineWidth = L.w * thick * (n === '32' ? 0.5 : 1);
        c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.globalAlpha = 1;
      });
    };
    if (n === '12' && wipe < 1.02) {   // white beyond the paper, black on it
      drawLines('#f4f1ea');
      if (wipe > 0) { c.save(); c.beginPath(); c.arc(0, 0, wipe, 0, TAU); c.clip(); drawLines(KP.ink); c.restore(); }
    } else if (S.in('12', '15') || n === '32') drawLines();
    // ----- small forms at the crossings -----
    if (n === '12' || n === '13') for (const x of CROSS) { const k = n === '12' ? seg(u, x.at, x.at + 0.06) : 1; c.globalAlpha = n === '13' ? 1 - smooth(seg(u, 0.5, 0.9)) : 1; drawCross(c, x, k); c.globalAlpha = 1; }
    // ----- planes, 2D (13) -----
    if (n === '13') for (const p of PLANES) drawPlane2D(c, p, ease(seg(u, p.born, p.born + 0.22)), 1);
    // ----- planes, 3D (14 on) -----
    if (!show3d) return;
    S.three = true;
    for (const p of PLANES) {
      if (p.hero && !S.in('14', '15')) continue;
      const P = placeOf(p, S); if (P.op <= 0.001) continue;
      const g = p.g; g.visible = true; g.position.copy(P.pos); g.quaternion.copy(P.quat); g.scale.setScalar(P.scale);
      g.traverse((o) => { if (!o.material) return; const m = o.material;
        if (o === p.mesh) { m.color.set(P.col); setFlat(m, 1 - 0.85 * P.lit); }
        m.opacity = P.op; m.transparent = P.op < 0.999; m.depthWrite = P.op > 0.5; });
    }
  },

  // ---------- music ----------
  events(n, a, b, j, out) {
    const D = SHOTS[j].dur;
    if (n === '12') CROSS.forEach((x, k) => { const t = (x.at + 0.01) * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: x.kind === 'circle' ? 'drum' : x.kind === 'triangle' ? 'metal' : 'wood', f: [196, 262, 330, 392, 440][k % 5] * (x.kind === 'circle' ? 0.5 : 1), gain: 0.16, dir: dirFromDisk(...x.p), wet: 0.3 }); });
    if (n === '13') PLANES.forEach((p, k) => { const t = (p.born + 0.04) * D; if (t >= a && t < b) {
      const root = [50, 53, 55, 57, 60, 62][k % 6], ch = p.kind === 'tri' ? [0, 4, 7] : p.kind === 'circle' ? [0, 3, 7, 10] : [0, 5, 7];
      ch.forEach((iv, m) => out.push({ t: t + m * 0.03, kind: 'tone', midi: root + iv, dur: 2.5, attack: 0.08, release: 2, type: 'triangle', cutoff: 1600, gain: 0.045, dir: dirFromDisk(...p.cen), wet: 0.45 }));
    } });
    if (n === '14') grid8(a, b, 2.5, (q, t) => { const p = PLANES[q % PLANES.length]; out.push({ t, kind: 'tone', midi: 48 + [0, 7, 12, 16, 19][q % 5], dur: 3, attack: 0.6, release: 2.5, type: 'sine', partials: [[1, 1], [2, 0.3]], gain: 0.05, dir: p.c.toArray(), dist: 4, wet: 0.5 }); });
    if (n === '15') grid8(a, b, 1.25, (q, t) => { const p = PLANES[(q * 5) % PLANES.length], far = hash(q, 15); out.push({ t, kind: 'tone', midi: 43 + [0, 7, 12, 14, 19, 24][q % 6], dur: 2, attack: 0.3, release: 2, type: 'triangle', cutoff: 1200, gain: 0.06, dir: p.c.toArray(), dist: 2 + far * 14, wet: 0.3 + far * 0.6 }); });
  },
  control(S, out) {
    if (S.n === '15') out.kdepth = { f: 55, gain: 0.05 * smooth(S.u), type: 'sine', dir: [0, 0.3, -1], wet: 0.7 };
  },
  get planes() { return PLANES; },
  get lines() { return LINES; },
};
function grid8(a, b, step, fn) { const k0 = Math.ceil(a / step - 1e-9), k1 = Math.ceil(b / step - 1e-9); for (let k = k0; k < k1; k++) fn(k, k * step); }
