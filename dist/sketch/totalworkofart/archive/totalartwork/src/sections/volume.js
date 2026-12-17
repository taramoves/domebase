// IV. Plane and volume (19), and the volumes' life in the open space (20–28).
// 19: every Kandinsky plane, exactly where 15 left it, extrudes toward the audience into a solid (its own
//     outline: triangles become prisms, circles cylinders, squares blocks). Ink tones appear as the
//     depth appears. The solids multiply (each gives birth to two smaller ones) and move around, above and
//     behind the audience, approaching and receding.
// 20: the solids come down and land upright across the open space, like monuments on the grid.
// 28: they break away with the rest of the architecture.
import * as THREE from 'three';
import { clamp, lerp, ease, smooth, seg, hash, dirAzEl, TAU, mtof, grid } from '../util.js';
import { SHOTS, shotIndex } from '../score.js';
import { planesAtEnd, NIGHT } from './kandinsky.js';
import { ink, setFlat } from '../print.js';

const BAU = ['#c63a2f', '#f2c230', '#2a4c9c', '#efece3', '#1b1b1d', '#e9a6b6', '#e8902a'];
import { FLOOR_Y } from './space.js';
let V = [], root = null;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const LAND_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);   // extrusion axis -> up

function build() {
  const ends = planesAtEnd();
  ends.forEach((E, k) => {
    const p = E.p, geo = new THREE.ExtrudeGeometry(new THREE.Shape(p.loc.map(([a, b]) => new THREE.Vector2(a, b))), { depth: 1, bevelEnabled: false, curveSegments: 24 });
    geo.translate(0, 0, -1);             // the solid grows toward the audience (local -z)
    const mk = (col, parent, j) => {
      const m = new THREE.Mesh(geo, ink(col, { side: THREE.DoubleSide })); m.visible = false; root.add(m);
      const id = V.length, h = (i) => hash(id, i, 1919);
      // orbit around the audience, landing spot in the open space
      let az0 = Math.atan2(E.pos.x, -E.pos.z), la = h(9) * TAU, ld = 26 + 34 * h(10);
      if (Math.abs(Math.atan2(Math.sin(la), Math.cos(la))) < 0.35) la += 0.8;   // keep the front clear for the stage
      V.push({ m, p, E, col, parent, j, size: p.hsize * E.scale,
        born: parent < 0 ? 0 : 0.36 + 0.3 * h(1), ext0: 0.02 + 0.12 * h(2),
        az0, azA: az0 + (h(3) - 0.5) * 3, el: 0.15 + 0.85 * h(4), rho: 6 + 6 * h(5), om: (h(6) - 0.5) * 0.25, ph: h(7) * TAU,
        sp: [(h(11) - 0.5) * 0.9, (h(12) - 0.5) * 0.9], vol: (parent < 0 ? 0.9 : 0.5) + 0.7 * h(8),
        land: new THREE.Vector3(Math.sin(la) * ld, FLOOR_Y, -Math.cos(la) * ld), landYaw: h(13) * TAU, landH: 1.5 + 4 * h(14), d: 0.05 + 0.35 * h(15),
        out: new THREE.Vector3(Math.sin(la), 0.3 + h(16), -Math.cos(la)).normalize() });
      return id;
    };
    const id = mk(E.col, -1);
    mk(BAU[(k * 2 + 1) % BAU.length], id, 1); mk(BAU[(k * 3 + 4) % BAU.length], id, 2);
  });
}
/** pose during 19 (and the orbit that 20 lands from); writes into m */
function orbitPose(v, tau, u19, m) {
  const sp = smooth(seg(u19, 0.25, 0.8));
  const az = lerp(v.az0, v.azA, sp) + v.om * tau, el = v.el + 0.1 * Math.sin(tau * 0.2 + v.ph);
  const rho = v.rho * (1 + 0.35 * Math.sin(tau * 0.23 + v.ph) * sp);
  m.position.set(...dirAzEl(az, el)).multiplyScalar(rho);
  m.quaternion.setFromEuler(_e.set(tau * v.sp[0], tau * v.sp[1] + az, 0));
  const s = v.vol / Math.max(0.2, v.p.hsize); m.scale.set(s, s, v.vol * 0.9);
}
function pose19(v, S, m, u, tau) {
  if (v.parent < 0) {
    const ext = ease(seg(u, v.ext0, v.ext0 + 0.2)), go = ease(seg(u, 0.22 + v.ext0, 0.55 + v.ext0));
    // the plane, as it was, drawn toward the audience a little as it gains depth
    const p0 = v.E.pos.clone().multiplyScalar(lerp(1, 0.9, ext)), q0 = v.E.quat, s0 = v.E.scale;
    orbitPose(v, tau, u, m);
    m.position.lerpVectors(p0, m.position, go); _q2.copy(m.quaternion); m.quaternion.slerpQuaternions(q0, _q2, go);
    const sOrb = m.scale.x, zOrb = m.scale.z, sx = lerp(s0, sOrb, go), sz = lerp(s0 * Math.min(v.p.hsize * 0.7, Math.max(0, v.E.pos.length() * 0.9 - 4) / Math.max(0.01, s0)) * Math.max(0.002, ext), zOrb, go);
    m.scale.set(sx, sx, sz);
    setFlat(m.material, 1 - smooth(seg(ext, 0.05, 0.6)));
    return true;
  }
  if (u < v.born) return false;
  // children emerge from their parent and fly to their own orbit
  const par = V[v.parent], e = ease(seg(u, v.born, v.born + 0.18));
  orbitPose(par, tau, u, m); const pp = m.position.clone(), pq = m.quaternion.clone();
  orbitPose(v, tau, u, m); m.position.lerpVectors(pp, m.position, e); _q2.copy(m.quaternion); m.quaternion.slerpQuaternions(pq, _q2, e); m.scale.multiplyScalar(Math.max(0.001, e));
  setFlat(m.material, 0);
  return true;
}
function landPose(v, m) {
  m.position.copy(v.land); m.quaternion.setFromAxisAngle(UP, v.landYaw).multiply(LAND_Q);
  const s = Math.min(2.2, v.landH * 0.5) / Math.max(0.2, v.p.hsize); m.scale.set(s, s, v.landH);
}

export default {
  name: 'volume',
  init(dome) { root = new THREE.Group(); dome.scene.add(root); build(); },
  frame(S) {
    for (const v of V) v.m.visible = false;
    const n = S.n, u = S.u, i = S.i;
    if (i < shotIndex['19'] || i > shotIndex['28']) return;
    if (n === '26') return;          // the dancers have the dome to themselves
    S.three = true;
    if (n === '19') S.back.ctx.fillStyle = NIGHT, S.back.ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
    const tau19 = S.since('19');
    for (const v of V) {
      const m = v.m;
      if (n === '19') { m.visible = pose19(v, S, m, u, tau19); continue; }
      m.visible = true; setFlat(m.material, 0);
      if (n === '20') {
        const D19 = SHOTS[shotIndex['19']].dur, tau = D19 + S.t;
        orbitPose(v, tau, 1, m); const p0 = m.position.clone(), q0 = m.quaternion.clone(), s0 = m.scale.clone();
        landPose(v, m); const e = ease(seg(u, v.d, v.d + 0.5));
        // an arc: up and over, then down onto the grid
        m.position.lerpVectors(p0, m.position, e).y += Math.sin(e * Math.PI) * 4;
        _q2.copy(m.quaternion); m.quaternion.slerpQuaternions(q0, _q2, e); m.scale.lerpVectors(s0, m.scale, e);
        continue;
      }
      landPose(v, m);
      if (n === '28') {
        const e = ease(seg(u, v.d * 0.5, v.d * 0.5 + 0.6)), dd = 6 + 14 * hash(v.m.id, 3);
        m.position.addScaledVector(v.out, dd * e); m.quaternion.multiply(_q.setFromEuler(_e.set(e * v.sp[0] * 4, e * v.sp[1] * 4, e)));
        m.scale.multiplyScalar(1 - 0.6 * e); m.visible = e < 0.98;
      }
    }
  },
  accentColors() { return BAU; },

  // ---------- music ----------
  events(n, a, b, j, out) {
    if (n !== '19') return;
    const D = SHOTS[j].dur;
    // each plane gains its depth with a low tone where it is
    V.forEach((v, k) => { if (v.parent >= 0) return; const t = (v.ext0 + 0.05) * D; if (t >= a && t < b) out.push({ t, kind: 'tone', midi: 36 + [0, 7, 12, 5, 10][k % 5], dur: 3, attack: 0.05, release: 2.5, type: 'triangle', cutoff: 700, gain: 0.09, dir: v.E.pos.toArray(), dist: v.E.pos.length(), wet: 0.3 }); });
    // births are plucked
    V.forEach((v) => { if (v.parent < 0) return; const t = v.born * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'pluck', f: mtof(62 + [0, 2, 4, 7, 9][v.j * 2 % 5] + 12 * (v.j - 1)), gain: 0.06, dir: dirAzEl(V[v.parent].azA, V[v.parent].el), wet: 0.4 }); });
    // once they move, motifs become rhythm: each solid keeps a place in a 16-step bar
    const beat = 60 / 104 / 4, KIND = ['wood', 'drum', 'metal', 'pluck', 'click'], F = [300, 70, 880, 392, 4000];
    grid(a, b, beat, 0, (q, t) => {
      const u = t / D; if (u < 0.3) return;
      const step = q % 16, k = (q * 7) % V.length, v = V[k]; if (v.parent >= 0 && u < v.born) return;
      if (![0, 3, 6, 8, 10, 12, 14].includes(step)) return;
      const ty = k % 5, m = new THREE.Object3D(); orbitPose(v, t, u, m);
      out.push({ t, kind: 'perc', perc: KIND[ty], f: F[ty], gain: 0.07 * smooth(seg(u, 0.3, 0.45)), dir: m.position.toArray(), wet: 0.25 });
    });
  },
  control(S, out) {
    if (S.n !== '19') return;
    const tau = S.since('19'), m = new THREE.Object3D();
    for (let k = 0; k < 4; k++) { const v = V[k * 9 % V.length]; orbitPose(v, tau, S.u, m); out['vol' + k] = { f: mtof(43 + [0, 7, 12, 16][k]), gain: 0.03 * smooth(seg(S.u, 0.3, 0.5)), type: 'triangle', cutoff: 900, dir: m.position.toArray(), dist: m.position.length(), wet: 0.35 }; }
  },
};
