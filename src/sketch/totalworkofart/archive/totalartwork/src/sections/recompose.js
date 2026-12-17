// VII. Deconstruction and recomposition (29–31), and the hand-over to the line (start of 32).
// 29: the dancers (as skeletons, still dancing) and the broken architecture (as edges) become white linework.
// 30: the lines keep moving and split; halves, end points and a few small planes drift apart independently.
// 31: the pieces find each other again and join into ten long lines across the dome: the ten lines of
//     shot 10, laid on a sphere around the audience, so that in 32 they become those flat lines again.
import * as THREE from 'three';
import { clamp, lerp, ease, smooth, seg, hash, mixHex, dirAzEl, diskFromDir, dirFromDisk, TAU, mtof, grid } from '../util.js';
import { SHOTS, shotIndex } from '../score.js';
import { ensembleLines } from './klee.js';
import space from './space.js';
import ballet from './ballet.js';
import { ink, setFlat } from '../print.js';

const CAP_STICK = 4200, CAP_DOT = 1300, CAP_QUAD = 260;
let sticks, dots, quads;
const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color();
let iS = 0, iD = 0, iQ = 0;
const MINR = 2.6;   // nothing comes closer to the audience than this
const keepOut = (p) => { const L = p.length(); if (L < MINR) p.multiplyScalar(MINR / Math.max(L, 1e-3)); return p; };
function stick(a, b, r, col, op = 1) {
  if (iS >= CAP_STICK) return; a = keepOut(a.clone()); b = keepOut(b.clone()); _v.subVectors(b, a); const L = _v.length(); if (L < 1e-4) return;
  _q.setFromUnitVectors(UP, _v.divideScalar(L)); _w.addVectors(a, b).multiplyScalar(0.5); _m.compose(_w, _q, _s.set(r, L, r));
  sticks.setMatrixAt(iS, _m); sticks.setColorAt(iS++, _c.set(col).multiplyScalar(op));
}
function dot(p, r, col, op = 1) { if (iD >= CAP_DOT) return; _m.compose(keepOut(p.clone()), _q.identity(), _s.setScalar(r)); dots.setMatrixAt(iD, _m); dots.setColorAt(iD++, _c.set(col).multiplyScalar(op)); }
function quad(p, q, s, col, op = 1) { if (iQ >= CAP_QUAD) return; s = Math.min(s, 0.7); _m.compose(keepOut(p.clone()), q, _s.set(s, s, s)); quads.setMatrixAt(iQ, _m); quads.setColorAt(iQ++, _c.set(col).multiplyScalar(op)); }

// ---------- the pieces of 30, from the frozen linework ----------
function pieces(segs, u) {
  const out = [];
  segs.forEach(([a, b, kind], i) => {
    const h = (j) => hash(i, j, 909), e = ease(seg(u, 0.05 + 0.3 * h(1), 0.65 + 0.3 * h(1)));
    for (let half = 0; half < 2; half++) {
      const A = a.clone().lerp(b, half * 0.5), B = a.clone().lerp(b, half * 0.5 + 0.5), c = A.clone().add(B).multiplyScalar(0.5), d = B.clone().sub(A);
      const V = new THREE.Vector3(h(2 + half) - 0.5, h(4 + half) - 0.4, h(6 + half) - 0.5).normalize().multiplyScalar(e * (1 + 5 * h(8 + half)));
      const ax = new THREE.Vector3(h(10) - 0.5, h(11) - 0.5, h(12) - 0.5).normalize();
      d.applyAxisAngle(ax, e * (h(13 + half) - 0.5) * 5).multiplyScalar(1 - 0.35 * e * (half ? 1 : 0.6));
      c.add(V); out.push({ a: c.clone().addScaledVector(d, -0.5), b: c.clone().addScaledVector(d, 0.5), r: kind === 'body' ? 0.035 : 0.02, i });
    }
  });
  return out;
}
const dotOf = (seg, i, u) => { const h = (j) => hash(i, j, 707), e = ease(seg2(u, h(1))); return seg[0].clone().add(new THREE.Vector3(h(2) - 0.5, h(3) - 0.5, h(4) - 0.5).multiplyScalar(e * 6)); };
const seg2 = (u, h) => seg(u, 0.1 + 0.3 * h, 0.7 + 0.3 * h);

function frozenSegs(S) {   // the linework now: skeletons of the (unseen) dancers and edges of the broken architecture
  const segs = []; space.edges(S, segs); ballet.skeleton(segs);
  return segs.filter((g, i) => g[2] === 'body' || hash(i, 404) < 0.55);   // thin the architecture a little
}

// ---------- 31–32: the ten lines of shot 10, on a sphere of radius LR, cut into straight chunks ----------
const LR = 8;
let CHUNKS = null;
function chunks() {
  if (CHUNKS) return CHUNKS; CHUNKS = [];
  const toW = (p) => new THREE.Vector3(...dirFromDisk(p.x, p.y)).multiplyScalar(LR);
  for (const L of ensembleLines(1)) { const P = L.pts, st = 5;
    for (let j = 0; j + st < P.length; j += st) if (P[j].on) CHUNKS.push({ a: toW(P[j]), b: toW(P[j + st]), r: P[j].w * Math.PI / 4 * LR }); }
  return CHUNKS;
}

export const recompose = {
  name: 'recompose',
  init(dome) {
    const mat = ink('#ffffff', { flat: 1 });
    sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1), mat, CAP_STICK);
    dots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, CAP_DOT);
    quads = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), ink('#ffffff', { flat: 1, side: THREE.DoubleSide }), CAP_QUAD);
    for (const I of [sticks, dots, quads]) { I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.frustumCulled = false; I.visible = false; I.setColorAt(0, new THREE.Color(1, 1, 1)); dome.scene.add(I); }
  },
  frame(S) {
    sticks.visible = dots.visible = quads.visible = false;
    if (!S.in('29', '32')) return;
    const n = S.n, u = S.u; iS = iD = iQ = 0; S.three = true;
    if (n === '29') {
      const segs = frozenSegs(S), op = smooth(seg(u, 0, 0.3));
      for (const [a, b, k] of segs) stick(a, b, (k === 'body' ? 0.035 : 0.02) * op, '#ffffff');
    }
    if (n === '30' || n === '31') {
      // the linework keeps moving (the dancers keep dancing) while it comes apart
      const segs = frozenSegs(S), P = pieces(segs, n === '30' ? u : 1), C = n === '31' ? chunks() : null;
      S.back.ctx.fillStyle = '#000000'; S.back.ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
      P.forEach((p, i) => {
        let a = p.a, b = p.b, r = p.r;
        if (C) { const t = C[i % C.length], k = ease(seg(u, 0.04 + 0.3 * hash(i, 3), 0.5 + 0.3 * hash(i, 3)));
          a = a.clone().lerp(t.a, k); b = b.clone().lerp(t.b, k); r = lerp(r, t.r, k); if (i >= C.length) r *= 1 - smooth(seg(u, 0.55, 0.85)); }
        if (r > 1e-3) stick(a, b, r, '#ffffff');
      });
      if (C) for (let j = P.length; j < C.length; j++) { const g = smooth(seg(u, 0.7 + 0.15 * hash(j, 8), 0.95)); if (g > 0.01) stick(C[j].a, C[j].b, C[j].r * g, '#ffffff'); }   // the gaps close
      const dotOn = n === '30' ? smooth(seg(u, 0.1, 0.3)) : 1 - smooth(seg(u, 0, 0.4));
      segs.forEach((sg, i) => {
        if (i % 2) return;
        if (dotOn > 0.01) dot(dotOf(sg, i, n === '30' ? u : 1), 0.06 * dotOn, '#ffffff');
        if (hash(i, 5) < 0.12) {   // a few lines become little planes (and go again in 31)
          const e = n === '30' ? ease(seg(u, 0.2, 0.9)) : 1, c = sg[0].clone().lerp(sg[1], 0.5).add(new THREE.Vector3(hash(i, 6) - 0.5, hash(i, 7) - 0.3, hash(i, 8) - 0.5).multiplyScalar(e * 7));
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e * 3 * hash(i, 9), e * 3 * hash(i, 10), 0)), s = sg[0].distanceTo(sg[1]) * 0.5 * Math.min(1, e * 2) * (n === '31' ? 1 - smooth(seg(u, 0, 0.5)) : 1);
          if (s > 0.01) quad(c, q, s, '#ffffff');
        }
      });
    }
    if (n === '32') {   // the 3D lines hand over to the flat lines drawn by klee (identical on the dome), thinning away
      const g = 1 - smooth(seg(u, 0, 0.12));
      if (g > 0.01) for (const c of chunks()) stick(c.a, c.b, c.r * g, '#ffffff');
    }
    for (const [I, c] of [[sticks, iS], [dots, iD], [quads, iQ]]) { I.count = c; I.visible = c > 0; I.instanceMatrix.needsUpdate = true; if (I.instanceColor) I.instanceColor.needsUpdate = true; }
  },

  // ---------- music ----------
  events(n, a, b, j, out) {
    const D = SHOTS[j].dur;
    if (n === '29') {   // sparse: ticks at the joints, a few held tones
      grid(a, b, 0.75, 0, (q, t) => { if (hash(q, 29) < 0.55) out.push({ t, kind: 'perc', perc: 'click', f: 3000, gain: 0.12, dir: dirAzEl(hash(q, 1) * TAU, 0.2 + 0.6 * hash(q, 2)), wet: 0.2 }); });
      grid(a, b, 6, 1, (q, t) => out.push({ t, kind: 'tone', midi: [50, 57, 45, 52][q % 4], dur: 3, attack: 0.5, release: 2, type: 'sine', gain: 0.06, dir: [0, 0.4, -1], wet: 0.6 }));
    }
    if (n === '30') grid(a, b, 0.125, 0, (q, t) => {   // disjointed: scattered fragments of the organ's pitches
      if (hash(q, 30) > 0.24) return; const p = [62, 64, 66, 67, 69, 71, 73, 74][Math.floor(hash(q, 3) * 8)] + 12 * (Math.floor(hash(q, 4) * 3) - 1);
      out.push({ t: t + 0.06 * hash(q, 5), kind: hash(q, 6) < 0.5 ? 'organ' : 'tone', midi: p, f: mtof(p), type: 'triangle', dur: 0.08 + 0.3 * hash(q, 7), attack: 0.005, release: 0.2, gain: 0.06, dir: dirAzEl(hash(q, 8) * TAU, hash(q, 9) * 1.3), wet: 0.35 });
    });
    if (n === '31') {   // the fragments resolve: irregular -> regular -> D major
      const beat = 0.25;
      grid(a, b, beat, 0, (q, t) => { const u = t / D, order = smooth(seg(u, 0.1, 0.7)); if (hash(q, 31) > 0.25 + 0.75 * order) return;
        const chord = u < 0.5 ? [62, 66, 69, 73] : [62, 66, 69, 74], p = order > hash(q, 2) ? chord[q % 4] + 12 * ((q >> 2) % 2) : 60 + Math.floor(hash(q, 3) * 24);
        out.push({ t: t + (1 - order) * 0.1 * hash(q, 4), kind: 'organ', midi: p, dur: beat * 0.9, gain: 0.05 + 0.03 * order, dir: dirAzEl(lerp(hash(q, 5) * TAU, (q % 7) / 7 * TAU, order), 0.4), wet: 0.4 }); });
      const t = 0.9 * D; if (t >= a && t < b) [57, 64, 69].forEach((m, k) => out.push({ t: t + k * 0.08, kind: 'tone', midi: m, dur: 3, attack: 0.6, release: 2.5, type: 'sine', gain: 0.04, dir: dirAzEl(k / 3 * TAU, 0.5), wet: 0.5 }));
    }
  },
};
export default recompose;
