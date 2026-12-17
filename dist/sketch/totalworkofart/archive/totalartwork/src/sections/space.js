// V. Open space and stage (20, 22), the world the ballet is danced in (B1–B12), the objects left when the
// floor and stage dissolve (26), their breakdown (28), and their outlines for the linework (29–31).
// A vast open space: a gridded floor running to the horizon under a flat printed sky; monumental
// staircases, round arches, an arcade, lattices and a stepped ziggurat rise out of it in 20, and a round
// stage is painted flush on the floor. The camera is at seated eye height, looking out over the stage
// to the buildings around it. The sky and the stage floor take the colour of each act of the ballet.
// Everything is instanced by colour (a handful of draw calls), and nothing is re-posed while it stands still.
import * as THREE from 'three';
import { clamp, lerp, ease, smooth, seg, hash, mixHex, dirAzEl, TAU, mtof, grid } from '../util.js';
import { SHOTS, shotIndex } from '../score.js';
import { NIGHT } from './kandinsky.js';
import { ink, remapCss } from '../print.js';

export const FLOOR_Y = -1.15;                             // the camera sits 1.15 above the floor: seated eye height
export const SC = new THREE.Vector3(0, FLOOR_Y, -5.6);    // stage centre, on the floor
export const STAGE_TOP = FLOOR_Y + 0.02, STAGE_R = 3.3, STAGE_TILT = 0.42;   // the stage is flush with the floor
const BAU = { red: '#c63a2f', yellow: '#f2c230', blue: '#2a4c9c', white: '#efece3', black: '#1b1b1d', pink: '#e9a6b6', orange: '#e8902a', grey: '#9a9da3' };
export const ACT = { yellow: { bg: '#f3cf3a', floor: '#d9b52a' }, pink: { bg: '#efb6c4', floor: '#d998aa' }, black: { bg: '#16161a', floor: '#26262c' } };
const OPEN = { sky: '#bcd0d8', floor: '#d9d2c2' };

// ---------- the architecture: a list of boxes and arches ----------
const EL = [];
/** a box standing on y0 (base), centred at x, z, turned by ry */
const box = (x, y0, z, sx, sy, sz, col, ry, born, grp = '') => EL.push({ kind: 'box', p: new THREE.Vector3(x, y0, z), s: new THREE.Vector3(sx, sy, sz), col, ry, born, grp });
const arch = (x, y0, z, sc, depth, col, ry, born, grp = '') => EL.push({ kind: 'arch', p: new THREE.Vector3(x, y0, z), s: new THREE.Vector3(sc, sc, depth), col, ry, born, grp });
/** a staircase of solid steps, rising along direction ry (0 = away from the audience, toward -z) */
function stair(x0, z0, ry, n, w, rise, run, col, born, grp) {
  const dx = -Math.sin(ry), dz = -Math.cos(ry);
  for (let k = 0; k < n; k++) box(x0 + dx * run * (k + 0.5), FLOOR_Y, z0 + dz * run * (k + 0.5), w, rise * (k + 1), run, col, ry, born + k * 0.012, grp);
  return [x0 + dx * run * n, FLOOR_Y + rise * n, z0 + dz * run * n];
}
function lattice(cx, y0, cz, w, h, step, t, col, ry, born, grp) {    // a flat grid wall
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let x = -w / 2; x <= w / 2 + 1e-6; x += step) box(cx + c * x, y0, cz - s * x, t, h, t, col, ry, born + 0.1 * (x / w + 0.5), grp);
  for (let y = step; y <= h + 1e-6; y += step) box(cx, y0 + y - t / 2, cz, w + t, t, t, col, ry, born + 0.12 + 0.1 * y / h, grp);
}
function latticeCube(ox, y0, oz, size, cells, t, col, born, grp) {
  const st = size / cells, a = -size / 2;
  for (let i = 0; i <= cells; i++) for (let j = 0; j <= cells; j++) {
    const b = born + 0.01 * (i + j);
    box(ox, y0 + i * st - t / 2, oz + a + j * st, size, t, t, col, 0, b, grp);          // along x
    box(ox + a + i * st, y0, oz + a + j * st, t, size, t, col, 0, b, grp);              // along y
    box(ox + a + i * st, y0 + j * st - t / 2, oz, t, t, size, col, 0, b, grp);          // along z
  }
}
// grand staircase behind the stage, with a red arch on its landing
let top = stair(0, -11, 0, 14, 9, 0.5, 0.85, BAU.white, 0.05, 'grand');
box(top[0], FLOOR_Y, top[2] - 1.5, 9, top[1] - FLOOR_Y, 3, BAU.white, 0, 0.22, 'grand');
arch(top[0], top[1], top[2] - 1.5, 7, 0.9, BAU.red, 0, 0.3, 'grand');
// side staircases rising sideways, each to a frame or an arch
top = stair(-8, -9, Math.PI / 2, 12, 2.6, 0.45, 0.7, BAU.blue, 0.12, 'left');
box(top[0] - 0.9, top[1], top[2] - 1.1, 0.25, 3.4, 0.25, BAU.black, 0, 0.32, 'left'); box(top[0] - 0.9, top[1], top[2] + 1.1, 0.25, 3.4, 0.25, BAU.black, 0, 0.32, 'left'); box(top[0] - 0.9, top[1] + 3.3, top[2], 0.25, 0.25, 2.45, BAU.black, 0, 0.34, 'left');
top = stair(8, -15, -Math.PI / 2, 12, 2.6, 0.45, 0.7, BAU.black, 0.16, 'right');
arch(top[0] + 1, top[1], top[2], 3.2, 0.5, BAU.white, -Math.PI / 2, 0.36, 'right');
// a stepped ziggurat far off to the right
for (let k = 0; k < 6; k++) box(26, FLOOR_Y + 1.4 * k, -32, 16 - 2.5 * k, 1.4, 16 - 2.5 * k, BAU.orange, 0.3, 0.2 + 0.04 * k, 'zig');
// an arcade along the left, receding to the horizon
for (let k = 0; k < 11; k++) arch(-22, FLOOR_Y, 6 - k * 6, 5, 0.6, BAU.white, Math.PI / 2, 0.08 + 0.03 * k, 'arcade');
// a curved arcade behind the audience
for (let k = 0; k < 9; k++) { const az = Math.PI + (k - 4) * 0.2; arch(20 * Math.sin(az), FLOOR_Y, -20 * Math.cos(az), 4.2, 0.5, k % 2 ? BAU.white : BAU.pink, -az, 0.4 + 0.02 * k, 'behind'); }
// lattices: a black grid wall at the back left, a red one behind the audience, a blue lattice cube at the right
lattice(-11, FLOOR_Y, -30, 14, 10, 2, 0.16, BAU.black, 0, 0.25, 'gridL');
lattice(0, FLOOR_Y, 15, 18, 8, 2, 0.16, BAU.red, Math.PI, 0.45, 'gridB');
latticeCube(11.5, FLOOR_Y, -7.5, 4.5, 3, 0.1, BAU.blue, 0.3, 'cube');
// a grid of columns between the grand stair and the ziggurat
for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(13 + i * 3.5, FLOOR_Y, -17 - j * 3.5, 0.5, 6, 0.5, BAU.white, 0, 0.2 + 0.02 * (i + j), 'cols');
EL.forEach((e, k) => { const h = (i) => hash(k, i, 2020); e.k = k;
  e.out = new THREE.Vector3(e.p.x, 0, e.p.z).normalize().multiplyScalar(1.2).add(new THREE.Vector3(h(1) - 0.5, 0.4 + h(2), h(3) - 0.5)).normalize();
  e.sp = [(h(4) - 0.5) * 3, (h(5) - 0.5) * 3, (h(6) - 0.5) * 2]; e.d = 0.05 + 0.4 * h(7); e.far = 3 + 9 * h(8); });

// ---------- geometry ----------
const GEO = {};
function archGeo() {   // unit arch: 1 wide, 1.4 tall, round opening; base at y = 0, depth 1 centred
  const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(-0.3, 0), new THREE.Vector2(-0.3, 0.9)]);
  s.absarc(0, 0.9, 0.3, Math.PI, 0, true); s.lineTo(0.3, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 1.4); s.lineTo(-0.5, 1.4); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 20 }); g.translate(0, 0, -0.5); return g;
}
function geos() {
  GEO.B = new THREE.BoxGeometry(1, 1, 1); GEO.B0 = GEO.B.clone().translate(0, 0.5, 0);    // B0: base at y = 0
  GEO.C = new THREE.CylinderGeometry(0.5, 0.5, 1, 48); GEO.S = new THREE.SphereGeometry(0.5, 40, 20);
  GEO.P = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); GEO.P.rotateY(Math.PI / 4); GEO.K = new THREE.ConeGeometry(0.5, 1, 40);
  GEO.A = archGeo();
}

// ---------- meshes ----------
let root, inst = [], floor, stage, rings, figure, lastKey = '';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
function floorMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: true,
    uniforms: { base: { value: new THREE.Color() }, line: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, cell: { value: 2 }, op: { value: 1 } },
    vertexShader: 'varying vec3 wp; void main(){ vec4 w = modelMatrix * vec4(position, 1.); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 base, line, sky; uniform float cell, op; varying vec3 wp;
      float gl(vec2 g, float wpx){ vec2 fw = fwidth(g); vec2 a = abs(fract(g - .5) - .5) / max(fw, 1e-5); return 1. - min(min(a.x, a.y) / wpx, 1.); }
      void main(){
        float d = length(wp.xz);
        float l1 = gl(wp.xz / cell, 1.1) * (1. - smoothstep(30., 110., d)), l5 = gl(wp.xz / (cell * 5.), 1.8) * (1. - smoothstep(70., 240., d));
        vec3 c = mix(base, line, max(l1 * .75, l5));
        c = mix(c, sky, smoothstep(160., 390., d) * .55);
        gl_FragColor = vec4(c, op);
        #include <colorspace_fragment>
      }` });
}

export const space = {
  name: 'space',
  init(dome) {
    geos(); root = new THREE.Group(); dome.scene.add(root);
    // one instanced mesh per (geometry, colour)
    const groups = new Map();
    EL.forEach((e) => { const key = e.kind + e.col; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(e); });
    for (const [, list] of groups) {
      const I = new THREE.InstancedMesh(list[0].kind === 'arch' ? GEO.A : GEO.B0, ink(list[0].col, { transparent: true }), list.length);
      I.frustumCulled = false; I.userData.list = list; list.forEach((e, i) => { e.I = I; e.ii = i; }); root.add(I); inst.push(I);
    }
    floor = new THREE.Mesh(new THREE.CircleGeometry(400, 96), floorMat()); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y; floor.renderOrder = -1; root.add(floor);
    // the stage: a round floor painted flush on the open floor (three bands), with the reference stage's markings
    stage = new THREE.Group(); stage.position.copy(SC);
    const tiers = [[STAGE_R + 1.2, 0.006], [STAGE_R + 0.6, 0.012], [STAGE_R, 0.018]];
    stage.userData.tiers = tiers.map(([r, h], k) => { const m = new THREE.Mesh(GEO.C, ink(k === 2 ? ACT.yellow.floor : BAU.white, { transparent: true })); m.scale.set(r * 2, h, r * 2); m.position.y = h / 2; stage.add(m); return m; });
    rings = new THREE.Group(); rings.position.y = 0.021;
    const lineM = ink('#000000', { flat: 1, transparent: true });
    for (const r of [1, 2, 3]) { const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.018, r + 0.018, 96), lineM); m.rotation.x = -Math.PI / 2; rings.add(m); }
    for (const a of [0, Math.PI / 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.032, STAGE_R * 2), lineM); m.rotation.set(-Math.PI / 2, 0, a); rings.add(m); }
    stage.add(rings); root.add(stage);
    // the small geometric figure that announces the performer (22)
    figure = new THREE.Group();
    const fm = (c) => ink(c, { transparent: true });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 32), fm(BAU.yellow)); body.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 32, 16), fm(BAU.white)); head.position.y = 1.05;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 12), fm(BAU.red)); arm.rotation.z = Math.PI / 2; arm.position.y = 0.72;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 32), fm(BAU.blue)); disc.position.y = 0.02;
    figure.add(body, head, arm, disc); figure.position.set(SC.x, STAGE_TOP, SC.z); root.add(figure);
    root.visible = false;
  },
  frame(S) {
    const n = S.n, u = S.u, i = S.i;
    const on = (i >= shotIndex['20'] && i <= shotIndex['31']) || S.in('32', '33');
    root.visible = on; if (!on) return;
    const c = S.back.ctx, arch = i <= shotIndex['29'];
    if (arch && n !== '29') S.three = true;
    if (n === '29') S.three = true;
    // ----- sky, floor, stage colours -----
    const A = actOf(S), op29 = n === '29' ? 1 - smooth(seg(u, 0, 0.35)) : 1;
    if (i < shotIndex['29']) { c.fillStyle = A.sky; c.fillRect(-1.1, -1.1, 2.2, 2.2); }
    // 26: the floor and the stage dissolve; from then on only the objects remain
    const surf = n === '26' ? 1 - smooth(seg(u, 0.02, 0.2)) : i > shotIndex['26'] ? 0 : 1;
    const fl = floor.material.uniforms;
    fl.base.value.set(remapCss(A.floor)); fl.line.value.set(remapCss(mixHex(A.floor, '#000000', 0.32))); fl.sky.value.set(remapCss(A.sky)); fl.op.value = op29 * surf;
    floor.visible = arch && op29 * surf > 0.01;
    S.tilt = tiltFor(S);
    // ----- the architecture -----
    const vis = arch ? op29 : S.in('32', '33') ? (n === '32' ? smooth(seg(u, 0.2, 0.6)) : 1 - smooth(seg(u, 0.25, 0.75))) : 0;
    const animated = n === '20' || n === '28' || S.in('32', '33');
    const key = n + (animated ? u.toFixed(4) : '');
    for (const I of inst) { I.visible = vis > 0.01; I.material.opacity = vis; I.material.transparent = vis < 0.999; I.material.depthWrite = vis > 0.5; }
    if (key !== lastKey) {
      lastKey = key;
      for (const I of inst) {
        I.userData.list.forEach((e) => {
          let rise = n === '20' ? ease(seg(u, e.born, e.born + 0.22)) : 1;
          if (S.in('32', '33') && !(e.grp === 'grand' || e.grp === 'arcade')) rise = 0;
          _p.copy(e.p); _q.setFromAxisAngle(Y, e.ry); _s.copy(e.s); _s.y *= Math.max(1e-4, rise);
          if (i >= shotIndex['28'] && i <= shotIndex['31']) brokenPose(e, n === '28' ? u : 1);
          if (S.in('32', '33')) _p.y += 0.25 * Math.sin(S.since('32') * 0.3 + e.k);
          I.setMatrixAt(e.ii, _m.compose(_p, _q, _s));
        });
        I.instanceMatrix.needsUpdate = true;
      }
    }
    // ----- the stage -----
    const stOn = n === '20' ? ease(seg(u, 0.55, 0.92)) : (i > shotIndex['20'] && i <= shotIndex['26']) ? 1 : 0;   // the stage spreads out from its centre
    stage.visible = stOn > 0.001 && (arch || S.in('32', '33')) && n !== '29';
    if (stage.visible) {
      stage.scale.set(Math.max(1e-3, stOn), 1, Math.max(1e-3, stOn));
      const sop = surf;
      stage.userData.tiers.forEach((m, k) => { m.material.color.set(k === 2 ? A.stage : mixHex(BAU.white, A.floor, 0.25)); m.material.opacity = sop; m.material.transparent = sop < 1; });
      rings.children[0].material.color.set(mixHex(A.stage, '#000000', 0.22)); rings.children[0].material.opacity = sop * stOn;
      stage.visible = sop > 0.01;
    }
    // ----- the small figure (22, and the first moments of B1) -----
    figure.visible = false;
    if (n === '22' || n === 'B1') {
      const g = n === '22' ? easeBack(seg(u, 0.3, 0.55)) : 1 + 0.6 * smooth(seg(u, 0, 0.12)), op = n === 'B1' ? 1 - smooth(seg(u, 0.03, 0.14)) : 1;
      figure.visible = op > 0.01; figure.scale.setScalar(Math.max(0.001, g)); figure.rotation.y = n === '22' ? 0.6 * Math.sin(S.t * 0.6) * smooth(seg(u, 0.55, 0.8)) : 0;
      figure.traverse((o) => { if (o.material) { o.material.opacity = op; o.material.transparent = op < 1; } });
    }
  },

  // ---------- music ----------
  events(n, a, b, j, out) {
    const D = SHOTS[j].dur;
    if (n === '20') {   // a clear form: 4-bar phrases, a bass that walks, chords on the beat; a knock as each structure rises
      const beat = 60 / 96, prog = [[50, 57, 62, 66], [47, 55, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]];
      grid(a, b, beat, 0, (q, t) => { const bar = Math.floor(q / 4) % 4, ch = prog[bar], u = t / D;
        out.push({ t, kind: 'organ', midi: ch[0] - 12 + [0, 7, 12, 7][q % 4], dur: beat * 0.8, gain: 0.08, dir: [0, -0.2, -1], wet: 0.25 });
        if (q % 2 === 0 && u > 0.25) ch.slice(1).forEach((m, k) => out.push({ t, kind: 'organ', midi: m, dur: beat * 1.6, gain: 0.04, dir: [(k - 1) * 0.7, 0.5, -1], wet: 0.35 })); });
      const seen = new Set(); EL.forEach((e) => { if (seen.has(e.grp)) return; seen.add(e.grp); const t = (e.born + 0.02) * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'drum', f: 60 + 20 * hash(e.k, 1), gain: 0.18, dir: e.p.toArray(), dist: e.p.length(), wet: 0.4 }); });
    }
    if (n === '22') for (const u0 of [0.32, 0.72]) [74, 79, 83, 86].forEach((m, k) => { const t = (u0 + k * 0.03) * D; if (t >= a && t < b) out.push({ t, kind: k ? 'organ' : 'perc', perc: 'bell', midi: m, f: mtof(m), dur: 0.5, gain: k ? 0.05 : 0.12, dir: [0, -0.1, -1], wet: 0.6 }); });
  },
  control(S, out) { if (S.n === '22') out.air = { f: 147, gain: 0.025, type: 'sine', dir: [0, 0.8, 0], wet: 0.8 }; },
  accentColors(S) { const A = actOf(S); return [BAU.white, BAU.red, BAU.blue, BAU.black, A.stage]; },
  /** segments outlining the architecture as it is now (thin bars as single lines): for the linework in VII */
  edges(S, out) {
    for (const I of inst) I.userData.list.forEach((e) => {
      if (e.p.length() > 34) return;
      I.getMatrixAt(e.ii, _m);
      if (e.kind === 'box') {
        const thin = [e.s.x, e.s.y, e.s.z].filter((v) => v < 0.3).length >= 2;
        if (thin) { const ax = e.s.x >= e.s.y && e.s.x >= e.s.z ? [0.5, 0.5, 0, -0.5, 0.5, 0] : e.s.y >= e.s.z ? [0, 1, 0, 0, 0, 0] : [0, 0.5, 0.5, 0, 0.5, -0.5];
          out.push([new THREE.Vector3(ax[0], ax[1], ax[2]).applyMatrix4(_m), new THREE.Vector3(ax[3], ax[4], ax[5]).applyMatrix4(_m), 'arch']); return; }
        const v = []; for (let k = 0; k < 8; k++) v.push(new THREE.Vector3(k & 1 ? 0.5 : -0.5, k & 2 ? 1 : 0, k & 4 ? 0.5 : -0.5).applyMatrix4(_m));
        for (const [a, b] of BOXE) out.push([v[a], v[b], 'arch']);
      } else {
        const pts = ARCH_OUT.map(([x, y]) => new THREE.Vector3(x, y, 0.5).applyMatrix4(_m));
        pts.forEach((p, k) => { if (k) out.push([pts[k - 1], p, 'arch']); });
      }
    });
    const r = STAGE_R, y = STAGE_TOP; for (let k = 0; k < 24; k++) { const a0 = k / 24 * TAU, a1 = (k + 1) / 24 * TAU; out.push([new THREE.Vector3(SC.x + r * Math.sin(a0), y, SC.z + r * Math.cos(a0)), new THREE.Vector3(SC.x + r * Math.sin(a1), y, SC.z + r * Math.cos(a1)), 'arch']); }
  },
  geo: (t) => GEO[t],
};
export default space;
const BOXE = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const ARCH_OUT = [[-0.5, 0], [-0.5, 1.4], [0.5, 1.4], [0.5, 0], [0.3, 0], [0.3, 0.9], ...Array.from({ length: 9 }, (_, k) => [0.3 * Math.cos(k / 8 * Math.PI), 0.9 + 0.3 * Math.sin(k / 8 * Math.PI)]), [-0.3, 0.9], [-0.3, 0]];
const easeBack = (t) => { t = clamp(t); const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
/** 28: the architecture comes apart (writes into _p, _q, _s) */
function brokenPose(e, u) {
  const k = ease(seg(u, e.d * 0.6, e.d * 0.6 + 0.6));
  _p.addScaledVector(e.out, e.far * k); _q.multiply(_q2.setFromEuler(_e.set(k * e.sp[0], k * e.sp[1], k * e.sp[2]))); _s.multiplyScalar(1 - 0.4 * k);
}

/** the colours of the world now: sky, open floor, stage floor (acts of the ballet cross-fade) */
export function actOf(S) {
  const n = S.n, u = S.u, sh = SHOTS[S.i];
  const mk = (sky, fl, st) => ({ sky, floor: fl, stage: st });
  const ofAct = (a) => mk(ACT[a].bg, mixHex(OPEN.floor, ACT[a].floor, a === 'black' ? 0.85 : 0.55), ACT[a].floor);
  const mix = (A, B, k) => mk(mixHex(A.sky, B.sky, k), mixHex(A.floor, B.floor, k), mixHex(A.stage, B.stage, k));
  if (n === '20') return mk(mixHex(NIGHT, OPEN.sky, smooth(seg(u, 0, 0.5))), OPEN.floor, ACT.yellow.floor);
  if (n === '22') return mix(mk(OPEN.sky, OPEN.floor, ACT.yellow.floor), ofAct('yellow'), smooth(seg(u, 0, 0.35)));
  if (sh.act) {
    const prev = SHOTS[S.i - 1]?.act;
    return prev && prev !== sh.act ? mix(ofAct(prev), ofAct(sh.act), smooth(seg(u, 0, 0.12))) : ofAct(sh.act);
  }
  if (n === '26') return mix(ofAct('black'), mk('#000000', '#111111', '#111111'), smooth(seg(u, 0.02, 0.2)));
  if (n === '28' || n === '28b') return mk('#000000', '#111111', '#111111');
  return ofAct('black');
}
export function tiltFor(S) {
  const n = S.n, i = S.i;
  if (n === '20') return STAGE_TILT * ease(seg(S.u, 0.1, 0.9));
  if (n === '26') return lerp(STAGE_TILT, 0, ease(seg(S.u, 0.02, 0.25)));   // the view turns up: the dancers are all around
  return i > shotIndex['20'] && i < shotIndex['26'] ? STAGE_TILT : 0;
}
/** outline segments of one mesh of a basic type (B box, C cylinder, S sphere, P pyramid, K cone): for VII */
export function edgesOf(m, type, out) {
  m.updateMatrixWorld(true); const M = m.matrixWorld, P = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M);
  if (type === 'B') { const v = []; for (let i = 0; i < 8; i++) v.push(P(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5)); for (const [a, b] of BOXE) out.push([v[a], v[b]]); return; }
  const ring = (y, r, n = 10) => Array.from({ length: n }, (_, i) => P(r * Math.cos(i / n * TAU), y, r * Math.sin(i / n * TAU)));
  if (type === 'C') { const A = ring(0.5, 0.5), B = ring(-0.5, 0.5); A.forEach((p, i) => { out.push([p, A[(i + 1) % A.length]], [B[i], B[(i + 1) % B.length]]); if (i % 3 === 0) out.push([p, B[i]]); }); return; }
  if (type === 'S') { for (const ax of [0, 1, 2]) { const pts = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU, c = 0.5 * Math.cos(a), s = 0.5 * Math.sin(a); return ax === 0 ? P(c, s, 0) : ax === 1 ? P(c, 0, s) : P(0, c, s); }); pts.forEach((p, i) => out.push([p, pts[(i + 1) % 12]])); } return; }
  const n = type === 'P' ? 4 : 10, top = P(0, 0.5, 0);
  const A = type === 'P' ? [0, 1, 2, 3].map((i) => P(Math.SQRT1_2 * Math.cos(i / 4 * TAU + Math.PI / 4), -0.5, Math.SQRT1_2 * Math.sin(i / 4 * TAU + Math.PI / 4))) : ring(-0.5, 0.5, n);
  A.forEach((p, i) => { out.push([p, A[(i + 1) % n]]); if (type === 'P' || i % 3 === 0) out.push([p, top]); });
}
