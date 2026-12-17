// VI. The Triadic Ballet (B1–B12, 26, 28, 28b) and the dancers' skeletons for VII.
// The twelve dances follow the reference performance ('Triadic Ballet performance.html'): the same three
// acts (yellow, pink, black), the same dancers in each scene, and the same floor patterns, keyed to the
// fraction of the scene so each dance plays complete in its (shorter) shot. Figures, costumes and dance
// clips come from src/triadic-figures.js; the costumes are re-inked for the printed look.
// Nobody walks on from the wings: from shot 19 every costume floats high in the sky in pieces, a slowly
// turning cluster of spheres, cones, discs and rings. A dancer's pieces fly down and assemble where it
// first stands; only then does it start to dance; at the end it stands still and its pieces fly back up.
// (Each part is skinned to its own 'proxy' bone, which is either at its place in the sky, on the dancing
// body, or in flight between them.) The dances run at half the reference's speed.
// Feet can draw lines (automatic in flow, a setting in perform).
// 26: the stage goes; every dancer assembles around the audience and they dance together.
// 28: they float upward and come apart into points, lines and planes (slowly).
// 28b: the big coloured pieces move around the audience: colour from how they meet. At its end the pieces
// fly back onto the dancers, who re-form; in 29 the costumes dissolve and leave the dancing linework.
// The music is new: a mechanical organ for each act (a march, a waltz, a slow minor dance), varied per
// scene and placed where the dancers are.
import * as THREE from 'three';
import { makeLib } from '../triadic-figures.js';
import { clamp, lerp, ease, smooth, seg, hash, dirAzEl, mixHex, hex2rgb, TAU, grid } from '../util.js';
import { SHOTS, shotIndex, BALLET } from '../score.js';
import { SC, STAGE_TOP, STAGE_R, FLOOR_Y } from './space.js';
import { ink } from '../print.js';

const PI = Math.PI, PS = 1.15, FIG = 1.4, WALL = 6.4, RATE = 0.5;   // stage-path scale, figure scale on stage, wall radius
// ---------- choreography, from the reference: [fraction of the scene, x, z] in stage metres, audience at +z ----------
const circle = (f0, f1, n, r, a0, cx = 0, cz = 0, dir = 1) => Array.from({ length: n + 1 }, (_, i) => [f0 + (f1 - f0) * i / n, cx + Math.sin(a0 + dir * i / n * PI * 2) * r, cz + Math.cos(a0 + dir * i / n * PI * 2) * r * 0.75]);
const spiral = (f0, f1, n, r0, r1, a0, turns, cx = 0, cz = 0) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n, r = r0 + (r1 - r0) * u, a = a0 + u * turns * PI * 2; return [f0 + (f1 - f0) * u, cx + Math.sin(a) * r, cz + Math.cos(a) * r * 0.75]; });
const mirror = (k) => k.map(([f, x, z]) => [f, -x, z]);
const W = 8.6;
const tri = (f0, f1, n, r, a, dir) => Array.from({ length: n + 1 }, (_, j) => { const u = j / n, ang = a + dir * u * PI * 2; return [f0 + (f1 - f0) * u, Math.sin(ang) * r, 0.1 + Math.cos(ang) * r * 0.75]; });
const CHOREO = {
  B1: [{ id: 'rundrock', k: [[0, -W, 0.8], [0.1, -1.5, 0.8], [0.16, -1.5, 0.8], [0.24, 0, 0], [0.32, 0, 0], [0.4, 1.8, -1.1], [0.46, -1.8, -1.1], [0.52, -1.8, 1.2], [0.58, 1.8, 1.2], [0.64, 1.8, -1.1], [0.7, 0, 0], [0.86, 0, 0], [1, W, 0]] }],
  B2: [{ id: 'rundrock', k: [[0, -W, -0.4], [0.08, -1.4, -0.4], [0.12, -1.4, -0.4], ...circle(0.15, 0.55, 12, 1.5, -PI / 2), [0.62, -2, 1.3], [0.72, 2, -1.1], [0.8, 0.8, 0.3], [0.92, 0.8, 0.3], [1, W, 0.3]] },
    { id: 'taucher', k: [[0, W, 0.4], [0.1, 1.4, 0.4], [0.12, 1.4, 0.4], ...circle(0.15, 0.55, 12, 1.5, PI / 2), [0.62, 2, 1.3], [0.72, -2, -1.1], [0.8, -0.8, 0.3], [0.92, -0.8, 0.3], [1, -W, 0.3]] }],
  B3: [{ id: 'gelb3', k: [[0, -W, 1], [0.12, -0.5, 1], [0.2, -0.5, 1], ...circle(0.22, 0.62, 10, 1.2, -0.4, 0, 0.2), [0.7, -1.6, -1], [0.8, -1.6, 1], [0.88, -1.6, 1], [1, -W, 1]] },
    { id: 'ballon', k: mirror([[0, -W, 1], [0.12, -0.5, 1], [0.2, -0.5, 1], ...circle(0.22, 0.62, 10, 1.2, -0.4, 0, 0.2, -1), [0.7, -1.6, -1], [0.8, -1.6, 1], [0.88, -1.6, 1], [1, -W, 1]]) }],
  B4: [{ id: 'kugelhaende', k: [[0, -W, -1.1], [0.1, -2, -1.1], [0.18, -2, 1.2], [0.26, -0.7, -1.1], [0.34, 0.7, 1.2], [0.42, 2, -1.1], [0.5, 2, 1.2], [0.58, 2, 1.2], [0.66, 0, 0], [0.8, 0, 0], [0.88, 0, 1.4], [1, W, 1.4]] }],
  B5: [{ id: 'harlekin', k: [[0, W, 1.2], [0.08, 2, 1.2], [0.16, -2, -1.1], [0.24, -2, 1.2], [0.32, 2, -1.1], ...circle(0.38, 0.58, 8, 0.8, 0), [0.64, -1.5, 0.5], [0.7, 1.5, 0.5], [0.76, 0, 1.5], [0.9, 0, 1.5], [1, -W, 1.5]] }],
  B6: [{ id: 'rosa6', k: [[0, -W, 0], [0.08, -2, 0], ...circle(0.1, 0.5, 14, 2, -PI / 2), ...spiral(0.5, 0.78, 12, 2, 0.05, -PI / 2, 1.5), [0.92, 0, 0], [1, W, 0]] }],
  B7: [{ id: 'taenzerin', k: [[0, W, 0.4], [0.1, 1.4, 0.4], [0.2, 1.4, 0.4], ...circle(0.22, 0.6, 12, 1.3, PI / 2, 0, 0.3), [0.66, 0, 0.3], [0.86, 0, 0.3], [1, W, 0.3]] },
    { id: 'bajazzo', k: [[0, -W, 0.4], [0.12, -1.4, 0.4], [0.2, -1.4, 0.4], ...circle(0.22, 0.6, 12, 1.3, -PI / 2, 0, 0.3), ...circle(0.64, 0.86, 8, 1.1, -PI / 2, 0, 0.3, -1), [1, W - 0.9, 0.3]] }],
  B8: [0, 1, 2].map((i) => { const ids = ['streifen', 'kugelrock', 'tuerke'], a0 = i * PI * 2 / 3;
    return { id: ids[i], k: [[0, -W - i * 0.9, 1], [0.1, -1.3 + i * 1.3, 1], [0.13, Math.sin(a0) * 1.3, 0.1 + Math.cos(a0) * 0.98], ...tri(0.15, 0.5, 12, 1.3, a0, 1),
      [0.55, -1.4 + i * 1.4, -1.1], [0.7, -1.4 + i * 1.4, 1.2], [0.78, -1.4 + i * 1.4, 1.2], ...tri(0.8, 0.92, 6, 1.3, a0 + PI, -1), [1, [W, -W, 0][i], [0.5, 0.5, -3.5][i]]] }; }),
  B9: [{ id: 'spirale', k: [[0, -W, -1], [0.1, -1.5, -1], ...spiral(0.14, 0.58, 12, 0.3, 2, 0, 1.75), ...spiral(0.6, 0.85, 8, 2, 0.1, PI * 1.5, -1), [0.9, 0, 0], [1, W, 0]] }],
  B10: [{ id: 'scheiben', front: true, k: [[0, -W, -0.8], [0.1, -1.5, -0.8], [0.3, 1.5, -0.8], [0.38, 1.5, -0.8], [0.55, -1.5, 0.8], [0.62, -1.5, 0.8], [0.75, -0.7, 0], [0.88, -0.7, 0], [1, -W, 0]] },
    { id: 'scheiben2', front: true, k: [[0, W, 0.8], [0.1, 1.5, 0.8], [0.3, -1.5, 0.8], [0.38, -1.5, 0.8], [0.55, 1.5, -0.8], [0.62, 1.5, -0.8], [0.75, 0.7, 0], [0.88, 0.7, 0], [1, W, 0]] }],
  B11: [{ id: 'draht', k: [[0, -W, 0], [0.12, 0, 0], [0.88, 0, 0], [1, W, 0]] },
    { id: 'goldkugel', k: [[0, -W, 0.8], [0.12, -1.6, 0], ...circle(0.15, 0.8, 16, 1.6, -PI / 2), [0.88, -1.6, 0], [1, -W, 0.8]] },
    { id: 'goldkugel2', k: [[0, W, 0.8], [0.12, 1.6, 0], ...circle(0.15, 0.8, 16, 1.6, PI / 2), [0.88, 1.6, 0], [1, W, 0.8]] }],
  B12: [{ id: 'abstrakte', front: true, k: [[0, -W, 0], [0.12, -1.5, 0], [0.2, -1.5, 0], [0.3, -1.5, 1.4], [0.38, -1.5, 1.4], [0.48, 1.5, 1.4], [0.56, 1.5, 1.4], [0.66, 1.5, -0.8], [0.74, 0, -0.8], [0.86, 0, 1.6], [1, 0, 1.6]] }],
};
/** the reference's placement: eased between keys, turning to face the way it travels */
function place(keys, f, front) {
  let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= f) i++;
  const [ta, xa, za] = keys[i], [tb, xb, zb] = keys[i + 1], D = Math.max(1e-4, tb - ta), u = clamp((f - ta) / D);
  const moving = Math.hypot(xb - xa, zb - za) > 1e-3, e = ease(u), x = xa + (xb - xa) * e, z = za + (zb - za) * e;
  let yaw = 0;
  if (moving && !front) { const ty = Math.atan2(xb - xa, zb - za), ramp = Math.min(0.8, D * 20 / 3) / 20, w = Math.min(1, (f - ta) / ramp, (tb - f) / ramp);
    yaw = ty * Math.max(0, Math.min(1, w * w * (3 - 2 * w))); if (Math.abs(ty) > PI * 0.999) yaw = ty * Math.max(0, w); }
  return { x, z, yaw };
}
/** stage metres -> world; off the platform the dancers step down to the open floor */
function stageWorld(x, z, out) {
  const X = x * PS, Z = z * PS, r = Math.hypot(X, Z);
  return out.set(SC.x + X, lerp(STAGE_TOP, FLOOR_Y, smooth(seg(r, STAGE_R - 0.1, STAGE_R + 1.3))), SC.z + Z);
}

// ---------- the company ----------
const ORDER = ['rundrock', 'taucher', 'gelb3', 'ballon', 'kugelhaende', 'harlekin', 'rosa6', 'taenzerin', 'bajazzo', 'streifen', 'kugelrock', 'tuerke', 'spirale', 'scheiben', 'scheiben2', 'goldkugel', 'goldkugel2', 'draht', 'abstrakte'];
let inst = {}, list = [], frags = null, lib = null, lastLive = null, simT = 0, trailI = null;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3();
/** foot lines: 'auto' follows the score (always in flow), 'on' / 'off' are the perform setting */
export const TRAILS = { mode: 'auto' };

function make(id, key = id, recolor) {
  const def = lib.FIGS.find((f) => f.id === id), b = lib.build(def); b.key = key; b.name = def.name;
  b.mixer = new THREE.AnimationMixer(b.group);
  b.dance = b.mixer.clipAction(b.clips[0]); b.idle = b.mixer.clipAction(b.clips[1] || b.clips[0]); b.dance.play(); b.idle.play(); b.idle.setEffectiveWeight(0);
  b.mesh.material = b.mesh.material.map((m) => { let c = '#' + m.color.getHexString(); if (recolor?.[c.slice(1)]) c = recolor[c.slice(1)]; return ink(c, { side: m.side, shared: true }); });
  b.cols = [...new Set(b.mesh.material.map((m) => '#' + m.color.getHexString()))];
  // the line colour: its most saturated costume colour
  b.lineCol = b.cols.map((c) => { const [r, g, bl] = hex2rgb(c); return [c, Math.max(r, g, bl) - Math.min(r, g, bl)]; }).sort((a, z) => z[1] - a[1])[0][0];
  b.group.visible = false; inst[key] = b; return b;
}

// ---------- assembling from parts ----------
const _P = new THREE.Vector3(), _S = new THREE.Vector3(), _p1 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _s1 = new THREE.Vector3(), _M = new THREE.Matrix4(), _M2 = new THREE.Matrix4();
const _sph = new THREE.Sphere(), _sph2 = new THREE.Sphere();
function setupForm(b, k) {
  const sk = b.mesh.skeleton, inv = sk.boneInverses, si = b.mesh.geometry.attributes.skinIndex, prox = [], pinv = [];
  b.origBones = sk.bones;
  b.form = b.parts.map((c, ci) => {
    const map = new Map(), items = [];
    for (const o of c.bones) { const pb = new THREE.Bone(); pb.matrixAutoUpdate = false; pb.matrixWorldAutoUpdate = false; map.set(o, prox.length); items.push({ o, p: pb }); prox.push(pb); pinv.push(inv[o].clone()); }
    const first = map.get(items[0].o);
    for (let v = c.start; v < c.start + c.count; v++) for (let j = 0; j < 4; j++) { const x = si.getComponent(v, j); si.setComponent(v, j, map.has(x) ? map.get(x) : first); }
    return { ...c, items, h: hash(k, ci, 515), arc: 0.5 + 1.4 * hash(k, ci, 516) };
  });
  si.needsUpdate = true;
  b.mesh.bind(new THREE.Skeleton(prox, pinv), b.mesh.bindMatrix);
  b.sph0 = b.mesh.boundingSphere.clone();
  // the pieces float high in the sky, one loose cluster per dancer, all around overhead
  const N = ORDER.length, a = lerp(-2.7, 2.7, k / (N - 1)) + 0.1 * (hash(k, 1) - 0.5), el = 0.95 + 0.4 * hash(k, 2), R = 15 + 4 * hash(k, 3);
  const cx = Math.sin(a) * Math.cos(el) * R, cy = Math.sin(el) * R, cz = -Math.cos(a) * Math.cos(el) * R;
  b.home = new THREE.Vector3(cx, cy, cz); b.spinW = (0.04 + 0.05 * hash(k, 4)) * (hash(k, 5) < 0.5 ? -1 : 1); b.inv = inv;
  const order = b.form.map((c, i) => i).sort((i, j) => b.form[j].r - b.form[i].r);
  order.forEach((ci, rank) => {
    const c = b.form[ci], h = (j) => hash(k, ci, j), anchor = c.items[0].o;
    const scale = clamp(clamp(c.r * 3, 0.35, 1.2) / Math.max(c.r, 0.01), 1, 6);
    const ang = rank * 2.39996 + h(1), rad = 0.5 * Math.sqrt(rank), up = (h(5) - 0.5) * 1.0;
    _p1.set(cx + Math.cos(ang) * rad, cy + up, cz + Math.sin(ang) * rad);
    _q1.setFromEuler(new THREE.Euler((h(2) - 0.5) * 0.9, h(3) * TAU, (h(4) - 0.5) * 0.9));
    const cl = c.centre.clone().applyMatrix4(inv[anchor]);             // the part's centre in its bone's frame
    const H = new THREE.Matrix4().compose(_p1, _q1, _s1.setScalar(scale)).multiply(_M.makeTranslation(-cl.x, -cl.y, -cl.z)).multiply(inv[anchor]);
    for (const it of c.items) it.H = H.clone().multiply(_M2.copy(inv[it.o]).invert());
  });
}
/** the sky cluster's motion: a slow turn about its own centre, a gentle bob; g grows it in (19) */
const _CL = new THREE.Matrix4(), _T1 = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _cs = new THREE.Vector3(), _cp = new THREE.Vector3();
function clusterMatrix(b, T, g) {
  _cp.copy(b.home); _cp.y += 0.35 * Math.sin(T * 0.21 + b.spinW * 40);
  _cq.setFromAxisAngle(Y, b.spinW * T); _cs.setScalar(Math.max(1e-4, g));
  return _CL.compose(_cp, _cq, _cs).multiply(_T1.makeTranslation(-b.home.x, -b.home.y, -b.home.z));
}
/** F: 0 = all in the sky, 1 = the dancing body. g: the clusters appearing (19). mode 'body': parts grow and
 *  shrink where they sit on the body instead of flying (the re-forming at the end of 28b, the dissolve of 29) */
function applyForm(b, F, g, T, mode) {
  const CL = F >= 1 ? null : clusterMatrix(b, T, g);
  for (const c of b.form) {
    const k = F >= 1 ? 1 : F <= 0 ? 0 : ease(seg(F, c.h * 0.45, c.h * 0.45 + 0.55));
    let Cw = null;
    if (mode === 'body' && k < 1) { const a = c.items[0].o; Cw = _P.copy(c.centre).applyMatrix4(b.inv[a]).applyMatrix4(b.origBones[a].matrixWorld); }
    for (const it of c.items) {
      const M = it.p.matrixWorld, B = b.origBones[it.o].matrixWorld;
      if (k >= 1) { M.copy(B); continue; }
      if (mode === 'body') {   // grow in place (k = 0: nothing)
        const s = Math.max(1e-4, k);
        M.makeTranslation(Cw.x, Cw.y, Cw.z).multiply(_M.makeRotationY((1 - k) * 2.5 * (c.h - 0.5))).multiply(_M2.makeScale(s, s, s)).multiply(_M.makeTranslation(-Cw.x, -Cw.y, -Cw.z)).multiply(B);
        continue;
      }
      M.multiplyMatrices(CL, it.H);
      if (k <= 0) continue;
      M.decompose(_p, _q, _S); B.decompose(_p1, _q1, _s1);
      _p1.lerpVectors(_p, _p1, k); _p1.y += Math.sin(k * PI) * c.arc; _q1.slerpQuaternions(_q, _q1, k); _s1.lerpVectors(_S, _s1, k);
      M.compose(_p1, _q1, _s1);
    }
  }
}
/** culling sphere: the body, the still life, or both while it assembles */
function setCull(b, F) {
  const m = b.mesh;
  if (F >= 1) { m.boundingSphere.copy(b.sph0); return; }
  _sph.set(b.home, 5.5);
  if (F > 0) { _sph2.copy(b.sph0).applyMatrix4(m.matrixWorld); _sph.union(_sph2); _sph.radius += 1.5; }
  m.boundingSphere.copy(_sph).applyMatrix4(_M.copy(m.matrixWorld).invert());
}

/** a dance without entrances or exits: the dancer assembles standing still where it first stands, starts
 *  dancing once it is whole, stops where it last stands and comes apart there */
function danceOf(c, f) {
  let k = c.k.slice(); const off = (e) => Math.abs(e[1]) > W - 1.1 || Math.abs(e[2]) > 3.2;
  let fIn = 0, fOut = 1;
  if (off(k[0])) { fIn = Math.max(0.14, k[1][0]); k = [[0, k[1][1], k[1][2]], [fIn, k[1][1], k[1][2]], ...k.slice(2).filter((e) => e[0] > fIn + 1e-4)]; }
  const n = k.length;
  if (off(k[n - 1])) { fOut = Math.min(0.86, k[n - 2][0]); k[n - 1] = [1, k[n - 2][1], k[n - 2][2]]; }
  const p = place(k, f, c.front);
  p.F = Math.min(fIn ? smooth(seg(f, 0.01, fIn - 0.01)) : 1, fOut < 1 ? 1 - smooth(seg(f, fOut + 0.02, 0.99)) : 1);
  p.w = (fIn ? smooth(seg(f, fIn, fIn + 0.03)) : 1) * (fOut < 1 ? 1 - smooth(seg(f, fOut - 0.03, fOut)) : 1);   // dancing, or standing
  p.fIn = fIn;
  return p;
}
/** pose the body: the dance clip at time td (seconds of dancing), blended with standing by w */
function poseClip(b, td, w, T) {
  const D = b.dance.getClip().duration || 1, Di = b.idle.getClip().duration || 1;
  b.dance.time = ((td * RATE) % D + D) % D; b.idle.time = ((T * RATE) % Di + Di) % Di;
  b.dance.setEffectiveWeight(w); b.idle.setEffectiveWeight(1 - w); b.mixer.update(0);
}
// 26: a ring around the audience, breathing in and out, turning slowly
function ringPos(k, t, out) {
  const N = list.length, a = k / N * TAU + 0.035 * t + 0.1 * Math.sin(t * 0.5 + k * 1.7), r = 5.3 + 0.55 * Math.sin(t * 0.45 + k * PI);
  return out.set(Math.sin(a) * r, 0.35, -Math.cos(a) * r);
}
// 28: where each one floats up to (and where its skeleton dances in VII)
function highPos(k, t, out) { ringPos(k, t, out); return out.set(out.x * 1.2, 2.2 + 3.6 * hash(k, 33), out.z * 1.2); }
const faceIn = (b, p, wob) => b.group.rotation.set(0, Math.atan2(-p.x, -p.z) + wob, 0);

// rope physics (the Diver's tassels), as on the reference's figures page
const GRAV = new THREE.Vector3(0, -9.8, 0), _w = new THREE.Vector3(), _c = new THREE.Vector3();
function stepChains(b, dt) {
  for (const ch of b.chains) {
    const N = ch.bones.length, L = ch.segL * N, root = ch.root.clone().applyMatrix4(ch.parentBone.matrixWorld), rest = ch.dir.clone().transformDirection(ch.parentBone.matrixWorld);
    ch.parentBone.getWorldPosition(_c);
    if (!ch.tipP) { ch.tipP = root.clone().addScaledVector(rest, L); ch.tipPrev = ch.tipP.clone();
      ch.p = Array.from({ length: N + 1 }, (_, k) => root.clone().addScaledVector(rest, ch.segL * k)); ch.q = ch.p.map((v) => v.clone());
      const r = (i) => hash(N, i, b.key.length); ch.damp = 0.988 + r(1) * 0.008; ch.ph = r(2) * 6.283; ch.f = 0.8 + r(3) * 1.6; ch.amp = 0.5 + r(4); ch.g = 0.85 + r(5) * 0.3; ch.bend = 0.22 + r(6) * 0.16; ch.k = 0.002 + r(7) * 0.003; }
    const tip = ch.tipP; _v.subVectors(tip, ch.tipPrev).multiplyScalar(ch.damp); ch.tipPrev.copy(tip); tip.add(_v).addScaledVector(GRAV, dt * dt * ch.g);
    tip.x += Math.sin(simT * ch.f + ch.ph) * ch.amp * dt * dt; tip.z += Math.cos(simT * ch.f * 1.37 + ch.ph * 1.9) * ch.amp * dt * dt;
    _w.copy(root).addScaledVector(rest, L); tip.lerp(_w, ch.k);
    const keepOut = (p, minR) => { const dx = p.x - _c.x, dz = p.z - _c.z, d = Math.hypot(dx, dz); if (d < minR && p.y < root.y) { const s = minR / (d || 1e-6); p.x = _c.x + dx * s; p.z = _c.z + dz * s; } };
    keepOut(tip, 0.3 * b.group.scale.x); _v.subVectors(tip, root); tip.copy(root).addScaledVector(_v, L / (_v.length() || 1e-6));
    ch.p[0].copy(root); ch.p[N].copy(tip);
    for (let k = 1; k < N; k++) { const p = ch.p[k], q = ch.q[k]; _v.subVectors(p, q).multiplyScalar(ch.damp); q.copy(p); p.add(_v).addScaledVector(GRAV, dt * dt * 0.3); _w.copy(root).lerp(tip, k / N); p.lerp(_w, 1 - ch.bend); keepOut(p, 0.27 * b.group.scale.x); }
    for (let it = 0; it < 3; it++) for (let k = 1; k <= N; k++) { _v.subVectors(ch.p[k], ch.p[k - 1]); const d = _v.length() || 1e-6; ch.p[k].copy(ch.p[k - 1]).addScaledVector(_v, ch.segL / d); }
    for (let k = 0; k < N; k++) { const bone = ch.bones[k]; bone.parent.getWorldQuaternion(_q).invert(); _v.subVectors(ch.p[k + 1], ch.p[k]).normalize().applyQuaternion(_q); bone.quaternion.setFromUnitVectors(ch.dir, _v); bone.updateMatrixWorld(true); }
  }
}
const DANCE26 = 0.34, REFORM = [0.72, 0.9];   // 26: when the company starts dancing; 28b: when they re-form
const resetChains = () => { for (const b of list) for (const ch of b.chains) ch.tipP = null; };

// ---------- foot lines ----------
const TRAIL_T = 4.5, TRAIL_DT = 1 / 18, CAP_TR = 3600;
// when the score draws them (fractions of the shot); 28 starts with them and lets them go
const TRAIL_AUTO = { B2: [0.15, 0.62], B6: [0.08, 0.86], B8: [0.12, 0.52], B9: [0.12, 0.88], B11: [0.14, 0.84], '26': [0.36, 1.2], '28': [-1, 0.22] };
let trailT = null;
function trailStrength(S) {
  const sh = SHOTS[S.i], dancing = !!sh.cast || S.n === '26' || S.n === '28';
  if (TRAILS.mode === 'off' || !dancing) return 0;
  if (TRAILS.mode === 'on') return S.n === '28' ? 1 - smooth(seg(S.u, 0.05, 0.22)) : 1;
  const w = TRAIL_AUTO[S.n]; if (!w) return 0;
  return Math.min(smooth(seg(S.u, w[0], w[0] + 0.05)), 1 - smooth(seg(S.u, w[1] - 0.05, w[1])));
}
function recordTrails(S) {
  const T = S.T;
  if (trailT == null || T < trailT - 1e-6 || T - trailT > 0.6) for (const b of list) b.trail = [[], []];   // a jump: start afresh
  trailT = T;
  for (const b of list) {
    if (!b.trail) b.trail = [[], []];
    ['Foot_L', 'Foot_R'].forEach((f, j) => {
      const tr = b.trail[j];
      while (tr.length && T - tr[0].T > TRAIL_T) tr.shift();
      if (!b.on || !b.group.visible) { if (tr.length && !tr[tr.length - 1].brk) tr.push({ T, brk: true }); return; }
      if (tr.length && !tr[tr.length - 1].brk && T - tr[tr.length - 1].T < TRAIL_DT) return;
      tr.push({ T, p: b.bones[f].getWorldPosition(new THREE.Vector3()), r: b.group.scale.x });
    });
  }
}
function drawTrails(S, k) {
  let n = 0;
  if (k > 0.005) {
    const m4 = new THREE.Matrix4(), col = new THREE.Color(), mid = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (const b of list) { if (!b.trail) continue; col.set(b.lineCol);
      for (const tr of b.trail) for (let i = 1; i < tr.length && n < CAP_TR; i++) {
        const A = tr[i - 1], B = tr[i]; if (A.brk || B.brk) continue;
        const age = clamp((S.T - B.T) / TRAIL_T), r = 0.022 * B.r * k * Math.pow(1 - age, 0.6); if (r < 1e-4) continue;
        d.subVectors(B.p, A.p); const L = d.length(); if (L < 1e-4) continue;
        q.setFromUnitVectors(Y, d.divideScalar(L)); mid.addVectors(A.p, B.p).multiplyScalar(0.5);
        trailI.setMatrixAt(n, m4.compose(mid, q, sc.set(r, L + r, r))); trailI.setColorAt(n++, col);
      } }
  }
  trailI.count = n; trailI.visible = n > 0; trailI.instanceMatrix.needsUpdate = true; if (trailI.instanceColor) trailI.instanceColor.needsUpdate = true;
}

// ---------- 28, 28b: costumes break into points, lines and planes; the big ones carry the colour ----------
const FR_PER = 22, FR_GEO = ['box', 'line', 'plane', 'ball', 'tetra'];
const BONE_NAMES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'UpperArm_R', 'LowerArm_L', 'LowerArm_R', 'Hand_L', 'Hand_R', 'UpperLeg_L', 'UpperLeg_R', 'LowerLeg_L', 'LowerLeg_R', 'Foot_L', 'Foot_R'];
const LINKS = [['Hips', 'Spine'], ['Spine', 'Chest'], ['Chest', 'Neck'], ['Neck', 'Head'], ['Chest', 'UpperArm_L'], ['Chest', 'UpperArm_R'], ['UpperArm_L', 'LowerArm_L'], ['UpperArm_R', 'LowerArm_R'], ['LowerArm_L', 'Hand_L'], ['LowerArm_R', 'Hand_R'], ['Hips', 'UpperLeg_L'], ['Hips', 'UpperLeg_R'], ['UpperLeg_L', 'LowerLeg_L'], ['UpperLeg_R', 'LowerLeg_R'], ['LowerLeg_L', 'Foot_L'], ['LowerLeg_R', 'Foot_R']];
function buildFrags(scene) {
  const g = { box: new THREE.BoxGeometry(1, 1, 1), line: new THREE.BoxGeometry(0.12, 1, 0.12), plane: new THREE.PlaneGeometry(1, 1), ball: new THREE.SphereGeometry(0.5, 16, 10), tetra: new THREE.TetrahedronGeometry(0.6) };
  const m = ink('#ffffff', { side: THREE.DoubleSide });
  const I = {}; for (const k of FR_GEO) { I[k] = new THREE.InstancedMesh(g[k], m, ORDER.length * FR_PER); I[k].instanceMatrix.setUsage(THREE.DynamicDrawUsage); I[k].frustumCulled = false; I[k].visible = false; scene.add(I[k]); }
  return I;
}
const _e3 = new THREE.Euler(), _fq = new THREE.Quaternion(), _fv = new THREE.Vector3(), _fs = new THREE.Vector3(), _fm = new THREE.Matrix4(), _fc = new THREE.Color();
/** one piece: 28 (u = shot progress) flies out of the body; 28b (v) the big ones grow and travel; white/fade for 29 */
function fragment(b, k, f, S, phase, v, t26, white, fade, cnt) {
  const h = (j) => hash(k, f, j), dir = _p.set(h(2) - 0.5, h(3) - 0.5, h(4) - 0.5).normalize(), out = 0.6 + 3.2 * h(5);
  const geo = FR_GEO[Math.floor(h(6) * FR_GEO.length)], s0 = (0.1 + 0.26 * h(7)) * (geo === 'line' ? 4 : 1);
  let e = 1, scale = s0, spin = 0;
  if (phase === 28) {
    const st = 0.2 + 0.012 * k + 0.2 * h(1); e = ease(seg(v, st, st + 0.38)); if (e <= 0) return;
    b.bones[BONE_NAMES[f % BONE_NAMES.length]].getWorldPosition(_fv).addScaledVector(dir, e * out); scale = s0 * Math.min(1, e * 3);
  } else {
    // 28b and after: from where 28 left it, swirling around the audience; about a third grow large
    const tb = S.since('28b'), big = h(20) < 0.32, g = big ? ease(seg(v, 0.04 + 0.25 * h(21), 0.42 + 0.25 * h(21))) : 0;
    highPos(k, t26, _fv).addScaledVector(dir, out);
    const w = (0.025 + 0.06 * h(22)) * (h(23) < 0.5 ? -1 : 1), R0 = Math.hypot(_fv.x, _fv.z) || 1, R1 = big ? 8 + 7 * h(24) : R0, R = lerp(R0, R1, ease(seg(v, 0, 0.35)));
    const a = Math.atan2(_fv.x, -_fv.z) + w * Math.max(0, tb);
    _fv.set(Math.sin(a) * R, _fv.y + (big ? ((h(25) - 0.35) * 14 + 2) * ease(seg(v, 0, 0.4)) + 0.7 * Math.sin(tb * 0.18 + h(26) * 6) : 0), -Math.cos(a) * R);
    scale = s0 * (big ? 1 + (5 + 10 * h(27)) * g : 1 - smooth(seg(v, 0, 0.25)) * 0.85); spin = Math.max(0, tb) * 0.08 * (h(28) - 0.5);
    // the end of 28b: every piece flies back to its dancer and goes into the body as it re-forms
    const back = ease(seg(v, REFORM[0] - 0.14 + 0.08 * h(30), REFORM[0] + 0.12 + 0.06 * h(30)));
    if (back > 0) { b.bones[BONE_NAMES[f % BONE_NAMES.length]].getWorldPosition(_fs); _fv.lerp(_fs, back); scale = lerp(scale, s0, back) * (1 - smooth(seg(back, 0.85, 1))); }
    if (scale < 1e-3) return;
  }
  _fq.setFromEuler(_e3.set(e * h(8) * 6 + spin, e * h(9) * 6 + spin * 1.3, e * h(10) * 3));
  scale *= (1 - 0.6 * white) * fade; if (scale < 1e-3) return;
  const I = frags[geo], ii = cnt[geo]++; I.setMatrixAt(ii, _fm.compose(_fv, _fq, _fs.setScalar(scale))); I.setColorAt(ii, _fc.set(mixHex(b.cols[Math.floor(h(11) * b.cols.length)], '#ffffff', white)));
}

export const ballet = {
  name: 'ballet',
  init(dome) {
    lib = makeLib(THREE);
    for (const id of ORDER) { if (id === 'scheiben2') make('scheiben', 'scheiben2', { f2b33a: '#f0912a', '7d9be6': '#9b6fd6' }); else if (id === 'goldkugel2') make('goldkugel', 'goldkugel2'); else make(id); }
    list = ORDER.map((k) => inst[k]); list.forEach((b, k) => { dome.scene.add(b.group); setupForm(b, k); });
    frags = buildFrags(dome.scene);
    trailI = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1), ink('#ffffff', { flat: 1 }), CAP_TR);
    trailI.instanceMatrix.setUsage(THREE.DynamicDrawUsage); trailI.frustumCulled = false; trailI.visible = false; trailI.setColorAt(0, new THREE.Color(1, 1, 1)); dome.scene.add(trailI);
  },
  frame(S) {
    for (const b of list) { b.group.visible = false; b.on = false; } for (const k in frags) frags[k].visible = false; trailI.visible = false;
    const n = S.n, u = S.u, i = S.i, sh = SHOTS[i];
    const dt = lastLive == null ? 0 : S.live - lastLive; lastLive = S.live; if (Math.abs(dt) > 0.25) resetChains();
    const homes = i >= shotIndex['19'] && i <= shotIndex['26'], later = i > shotIndex['26'] && i <= shotIndex['31'];
    if (!homes && !later) { trailT = null; return; }
    S.three = true;
    const g19 = n === '19' ? ease(seg(u, 0.3, 0.85)) : 1, t26 = S.since('26'), T = S.T || 0;
    const D26 = SHOTS[shotIndex['26']].dur, td26 = Math.max(0, t26 - DANCE26 * D26);   // in 26 everyone starts dancing together
    list.forEach((b, k) => {
      let F = 0, posed = false, vis = homes && g19 > 0.001, mode = null;
      const c = sh.cast?.includes(b.key) ? CHOREO[n].find((x) => x.id === b.key) : null;
      if (c) {
        const p = danceOf(c, u); stageWorld(p.x, p.z, b.group.position); b.group.rotation.set(0, p.yaw, 0); b.group.scale.setScalar(FIG);
        poseClip(b, Math.max(0, S.t - p.fIn * sh.dur), p.w, T); F = p.F; posed = true;
      } else if (n === '26') {
        ringPos(k, S.t, b.group.position); let sc = 1.5;
        if (b.key === 'abstrakte') { const a = ease(seg(u, 0, 0.22)); stageWorld(0, 1.6, _v); b.group.position.lerpVectors(_v, b.group.position, a); sc = lerp(FIG, 1.5, a); F = 1; }
        else F = ease(seg(u, 0.01 + 0.009 * k, 0.16 + 0.009 * k));
        faceIn(b, b.group.position, 0.4 * Math.sin(S.t * 0.7 + k) * smooth(seg(u, DANCE26, DANCE26 + 0.05))); b.group.scale.setScalar(sc);
        poseClip(b, td26, smooth(seg(u, DANCE26, DANCE26 + 0.04)), T); posed = true;
      } else if (later) {
        // 28: float up and come apart; 28b: re-form at the end; 29: the costumes dissolve, the dance goes on as lines
        const up = n === '28' ? ease(seg(u, 0.01 * k, 0.55 + 0.01 * k)) : 1;
        ringPos(k, t26, _v); highPos(k, t26, b.group.position); b.group.position.lerpVectors(_v, b.group.position, up);
        faceIn(b, b.group.position, 0.3 * Math.sin(t26 * 0.5 + k)); poseClip(b, td26, 1, T);
        const sc = n === '28' ? 1 - smooth(seg(u, 0.3 + 0.02 * k, 0.8 + 0.012 * k)) : 1;
        b.group.scale.setScalar(Math.max(0.001, lerp(1.5, 1.9, up) * (n === '28' ? sc : 1)));
        F = 1; posed = true; vis = n === '28' && sc > 0.002;
        if (n === '28b') { F = ease(seg(u, REFORM[0] + 0.006 * k, REFORM[1] + 0.006 * k)); mode = 'body'; vis = F > 0; }
        if (n === '29') { F = 1 - ease(seg(u, 0.04 + 0.006 * k, 0.4 + 0.006 * k)); mode = 'body'; vis = F > 0; }
      }
      if (!posed) { b.group.position.copy(b.home); b.group.rotation.set(0, 0, 0); b.group.scale.setScalar(1); }
      else vis = vis || (!later && F > 0);
      b.group.updateMatrixWorld(true);
      if (posed && F > 0 && b.chains.length && dt > 0) { const steps = Math.max(1, Math.round(dt / (1 / 120))); for (let s = 0; s < steps; s++) { simT += dt / steps; stepChains(b, dt / steps); } }
      if (vis) { applyForm(b, F, g19, T, mode); setCull(b, F); }
      b.group.visible = vis; b.on = later ? posed : posed && F > 0.6;
    });
    recordTrails(S); drawTrails(S, trailStrength(S));
    // fragments
    if (n === '28' || n === '28b') {
      const v = u, white = 0, fade = 1;
      const cnt = Object.fromEntries(FR_GEO.map((g) => [g, 0]));
      list.forEach((b, k) => { for (let f = 0; f < FR_PER; f++) fragment(b, k, f, S, n === '28' ? 28 : 29, v, t26, white, fade, cnt); });
      for (const g of FR_GEO) { const I = frags[g]; I.count = cnt[g]; I.instanceMatrix.needsUpdate = true; if (I.instanceColor) I.instanceColor.needsUpdate = true; I.visible = cnt[g] > 0; }
    }
  },
  /** stick-figure segments of every dancer on, as posed this frame (VII) */
  skeleton(out) { for (const b of list) { if (!b.on) continue; for (const [a, c] of LINKS) out.push([b.bones[a].getWorldPosition(new THREE.Vector3()), b.bones[c].getWorldPosition(new THREE.Vector3()), 'body']); } },
  accentColors(S) { const sh = SHOTS[S.i]; const ids = sh.cast || ORDER; return ids.flatMap((id) => (inst[id]?.cols || []).slice(0, 4)); },
  dancersOn() { return list.filter((b) => b.on).map((b) => b.group.position.clone()); },

  // ---------- music: a mechanical organ per act, varied per scene, placed at the dancers ----------
  events(n, a, b, j, out) {
    const sh = SHOTS[j], D = sh.dur;
    if (sh.cast) actMusic(sh.act, BALLET.findIndex((x) => x.n === n), n, a, b, D, out);
    if (n === '26') {
      // each dancer assembles with a pluck from where its pieces lay; then everyone dances to one march
      list.forEach((bb, k) => { const t = (0.1 + 0.009 * k) * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'pluck', midi: 62 + [0, 4, 7, 9, 12, 14, 16][k % 7], f: mtofb(62 + [0, 4, 7, 9, 12, 14, 16][k % 7]), gain: 0.09, dir: ringPos(k, t, _v).toArray(), dist: 6, wet: 0.4 }); });
      const tmp = []; actMusic('yellow', 12, n, a, b, D, tmp, (q, t) => ringPos(q % ORDER.length, t, _v).toArray());
      for (const ev of tmp) { const g = smooth(seg(ev.t / D, DANCE26 - 0.04, DANCE26 + 0.04)); if (g > 0.01) { ev.gain *= g; out.push(ev); } }
    }
    if (n === '28') {   // the music fragments with the costumes
      const tmp = []; actMusic('black', 14, n, a, b, D, tmp, (q) => dirAzEl(hash(q, 3) * TAU, hash(q, 4) * 1.2));
      for (const ev of tmp) { const u = ev.t / D; if (hash(Math.round(ev.t * 100), ev.midi) < ease(u) * 0.9) continue; ev.t += 0.25 * ease(u) * hash(ev.midi, 5); ev.dur *= 1 - 0.7 * ease(u); out.push(ev); }
    }
    if (n === '28b') {   // slow chords that change as the big pieces pass each other
      const prog = [[50, 57, 62, 66], [48, 55, 60, 64], [45, 52, 57, 62], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]];
      grid(a, b, 5, 0.5, (q, t) => { const u = t / D, ch = prog[q % prog.length], g = smooth(seg(u, 0, 0.15)) * (1 - smooth(seg(u, 0.82, 1)));
        ch.forEach((m, k) => out.push({ t: t + k * 0.35, kind: 'tone', midi: m + (k === 3 && q % 3 === 2 ? 2 : 0), dur: 4.5, attack: 1.6, release: 3, type: 'triangle', cutoff: 1400, gain: 0.045 * g, dir: dirAzEl(q * 0.9 + k * 1.6, 0.25 + 0.3 * hash(q, k)), wet: 0.55 })); });
      list.forEach((bb, k) => { const t = (REFORM[0] + 0.12 + 0.006 * k) * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'pluck', f: mtofb(62 + [0, 4, 7, 9, 12, 14, 16][k % 7]), gain: 0.08, dir: highPos(k, 0, _v).toArray(), dist: 7, wet: 0.45 }); });
      grid(a, b, 2.5, 1.2, (q, t) => { if (t / D > REFORM[0]) return; if (hash(q, 28) < 0.55) out.push({ t, kind: 'perc', perc: 'bell', f: [587.3, 659.3, 739.99, 880, 987.8][q % 5], gain: 0.04, dir: dirAzEl(hash(q, 2) * TAU, 0.3 + 0.5 * hash(q, 3)), wet: 0.6 }); });
    }
  },
};
export default ballet;
const mtofb = (m) => 440 * 2 ** ((m - 69) / 12);

// ---------- the organ music ----------
const ACTM = {
  yellow: { bpm: 116, meter: 4, root: 62, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0, 5, 3, 4, 0] },
  pink: { bpm: 100, meter: 3, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 4, 0, 3, 5, 1, 4, 0] },
  black: { bpm: 74, meter: 4, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4, 0, 5, 6, 4] },
};
/** one scene's music: bass on the beat, chords after it, a melody per dancer (seeded by the scene) */
function actMusic(act, seed, n, a, b, D, out, dirFn) {
  const M = ACTM[act], beat = 60 / M.bpm, cast = CHOREO[n] || [];
  const deg = (d) => { const o = Math.floor(d / 7); return M.root + M.scale[((d % 7) + 7) % 7] + 12 * o; };
  const dirOf = (q, t, v) => { if (dirFn) return dirFn(q, t); const c = cast[v % Math.max(1, cast.length)]; if (!c) return [0, 0.2, -1]; const p = place(c.k, t / D, c.front); return stageWorld(p.x, p.z, _p).toArray(); };
  // a 2-bar motif per voice, repeated with variation every 4 bars
  const motif = (v) => Array.from({ length: M.meter * 4 }, (_, s) => hash(seed, v, s, 7) < (s % 2 ? 0.35 : 0.8) ? Math.floor(hash(seed, v, s, 8) * 7) - 2 : null);
  grid(a, b, beat / 2, 0, (q, t) => {
    const half = q % 2, bt = Math.floor(q / 2), inBar = bt % M.meter, bar = Math.floor(bt / M.meter), chord = M.prog[bar % M.prog.length];
    if (!half) {
      if (inBar === 0) out.push({ t, kind: 'organ', midi: deg(chord) - 24, dur: beat * 0.9, gain: 0.08, dir: dirOf(q, t, 0), wet: 0.25 });
      else if (M.meter === 3 || inBar === 2) [0, 2, 4].forEach((iv) => out.push({ t, kind: 'organ', midi: deg(chord + iv) - 12, dur: beat * 0.45, gain: 0.035, dir: dirOf(q, t, 0), wet: 0.3 }));
      else out.push({ t, kind: 'organ', midi: deg(chord + 4) - 24, dur: beat * 0.6, gain: 0.05, dir: dirOf(q, t, 0), wet: 0.25 });
    }
    const voices = Math.max(1, cast.length || 1);
    for (let v = 0; v < Math.min(voices, 3); v++) {
      const mo = motif(v), s = (q % mo.length), d = mo[s]; if (d == null) continue;
      const vary = Math.floor(bar / 4) % 2 ? (hash(seed, v, s, bar) < 0.3 ? 1 : 0) : 0;
      out.push({ t, kind: 'organ', midi: deg(chord + d + vary + v * 2) + (v === 1 ? -12 : 0), dur: beat * 0.45, gain: 0.05, dir: dirOf(q, t, v), wet: 0.3 });
    }
  });
}
