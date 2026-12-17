/* community centre · dome engine
   One engine under every room. A scene file describes its things as LAYERS (an instanced mesh or a
   list of objects, plus where each item sits at "Home"); the engine does everything else the same way
   in every room:
   - 5 or 6 cube cameras → cubemap → domemaster fisheye (also cube cross, equirect), filling the window
   - camera: drag spins the scene, shift/right-drag aims the dome, ctrl/middle-drag slides, WASD/QE fly,
     wheel pushes, alt+wheel changes the fisheye angle, camera paths, presets
   - arrangements: every layer can go Home or Float, Orbit, Vortex, Galaxy, Fountain, Rain, Dome, Ring,
     Explode, Wave, Tower, Swarm, Ceiling, Helix (plus the scene's own), morphing between them
   - sound: microphone (or a demo beat) → level / bass / mid / treble / beat; every layer can pulse to a band
   - automation: new compositions on a timer or on the beat
   - controls live in a separate window (controls.html) over a BroadcastChannel, so the dome stays clean. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SCENES, CHANNEL } from './scenes.js';
export { THREE, SCENES };

const D2R = Math.PI / 180, TAU = Math.PI * 2;
export const UP = new THREE.Vector3(0, 1, 0);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
export const pick = (a, R = Math.random) => a[Math.floor(R() * a.length)];
export const waveY = (x, z, t, A) => { const r = Math.hypot(x, z); return A * (0.6 * Math.sin(0.55 * r - 1.6 * t) + 0.4 * Math.sin(0.3 * x + 0.45 * z + 1.1 * t)); };
export function randAxis(r) { const v = new THREE.Vector3(r() - .5, r() - .5, r() - .5); return v.lengthSq() < 1e-4 ? v.set(0, 1, 0) : v.normalize(); }
const wall = () => performance.now() / 1000;
const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

/* ---------------- building blocks for scenes ---------------- */
export const G = {
  box: (w, h, d, s = 1) => new THREE.BoxGeometry(w, h, d, s, s, s),
  cyl: (rt, rb, h, n = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open),
  sph: (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h),
  tor: (R, r, rs = 8, ts = 28, arc = TAU) => new THREE.TorusGeometry(R, r, rs, ts, arc),
  plane: (w, h, sx = 1, sy = 1) => new THREE.PlaneGeometry(w, h, sx, sy),
};
/* merge parts into one geometry with vertex colours: [{g, p:[x,y,z], r:[x,y,z], s, c:'#hex'}] */
export function build(parts) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  return mergeGeometries(parts.map(pt => {
    const g = pt.g.index ? pt.g.toNonIndexed() : pt.g.clone();
    const s = pt.s ?? 1;
    M.compose(V.fromArray(pt.p || [0, 0, 0]), Q.setFromEuler(E.fromArray([...(pt.r || [0, 0, 0]), 'XYZ'])), Array.isArray(s) ? S.fromArray(s) : S.setScalar(s));
    g.applyMatrix4(M);
    const n = g.attributes.position.count, col = new THREE.Color(pt.c || '#ffffff'), ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    return g;
  }), false);
}
/* a soft bag: box whose depth pinches to nothing at the edges (chip bags, pillows, cushions) */
export function pillow(w, h, d, seg = 10) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = Math.sqrt(Math.max(0, (1 - Math.pow(Math.abs(2 * x), 3)) * (1 - Math.pow(Math.abs(2 * y), 5))));
    p.setXYZ(i, x * w, y * h, z * d * (0.06 + 0.94 * k));
  }
  g.computeVertexNormals(); return g;
}
export const mat = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0 }, o));
export const vmat = (o = {}) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.6, metalness: 0 }, o));
export function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
/* texture atlas: draw(g, i, w, h) paints cell i; uv(i) → [u0, v0, su, sv] for an instance */
export function atlas(cols, rows, cw, ch, draw) {
  const tex = canvasTex(cols * cw, rows * ch, g => {
    for (let i = 0; i < cols * rows; i++) { g.save(); g.translate((i % cols) * cw, Math.floor(i / cols) * ch); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); draw(g, i, cw, ch); g.restore(); }
  });
  tex.generateMipmaps = true;
  const mu = 1.5 / (cols * cw), mv = 1.5 / (rows * ch);
  return { tex, n: cols * rows, uv: i => { i = ((i % (cols * rows)) + cols * rows) % (cols * rows); const c = i % cols, r = Math.floor(i / cols); return [c / cols + mu, 1 - (r + 1) / rows + mv, 1 / cols - 2 * mu, 1 / rows - 2 * mv]; } };
}
/* standard material whose map (and emissive map) reads a per-instance atlas cell (attribute aUv) */
export function atlasMat(o = {}) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.55 }, o));
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec4 aUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_MAP
        vMapUv = vMapUv * aUv.zw + aUv.xy;
      #endif
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv = vEmissiveMapUv * aUv.zw + aUv.xy;
      #endif`);
  };
  m.customProgramCacheKey = () => 'atlas';
  return m;
}
export function setAtlas(mesh, fn) {
  const n = mesh.count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set(fn(i), i * 4);
  mesh.geometry = mesh.geometry.clone();
  mesh.geometry.setAttribute('aUv', new THREE.InstancedBufferAttribute(a, 4));
}
export function inst(geo, material, n, colors) {
  const m = new THREE.InstancedMesh(geo, material, n);
  if (colors) { const c = new THREE.Color(); for (let i = 0; i < n; i++) m.setColorAt(i, c.set(typeof colors === 'function' ? colors(i) : colors)); }
  return m;
}

/* ---------------- shared look of the scene page ---------------- */
const CSS = `
:root{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html,body{margin:0;height:100%;overflow:hidden;background:#000;color:#e8eaf0;font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
body.checker{background-color:#2a2c33;background-image:linear-gradient(45deg,#3a3d46 25%,transparent 25%,transparent 75%,#3a3d46 75%),linear-gradient(45deg,#3a3d46 25%,transparent 25%,transparent 75%,#3a3d46 75%);background-size:24px 24px;background-position:0 0,12px 12px}
canvas#c{position:fixed;inset:0;width:100vw;height:100vh;display:block;touch-action:none;cursor:grab}
canvas#c:active{cursor:grabbing}
body.idle canvas#c{cursor:none}
.chip{position:fixed;padding:7px 11px;border-radius:8px;background:rgba(8,9,14,.72);color:#c9ccd6;backdrop-filter:blur(6px);transition:opacity .5s}
#hint{left:12px;bottom:12px;max-width:min(620px,calc(100vw - 24px));pointer-events:none}
#hint b{color:#fff;font-weight:600}
#bar{right:12px;top:12px;display:flex;gap:6px;padding:5px}
#bar button,#bar a{all:unset;cursor:pointer;color:#fff;padding:4px 10px;border:1px solid rgba(255,255,255,.35);border-radius:6px;font-size:12px}
#bar button:hover,#bar a:hover{background:rgba(255,255,255,.14)}
#bar button:focus-visible,#bar a:focus-visible{outline:2px solid #fff;outline-offset:2px}
body.idle #hint,body.idle #bar,body.clean #hint,body.clean #bar{opacity:0;pointer-events:none}
#toast{left:12px;top:12px;max-width:min(560px,calc(100vw - 24px));color:#fff;pointer-events:none;opacity:0}
#toast.on{opacity:1}
#load{position:fixed;inset:0;display:grid;place-items:center;color:#9aa0ad;font-size:15px;pointer-events:none}
#shot{position:fixed;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.8);z-index:20}
#shot[hidden]{display:none}
#shot .box{display:grid;gap:10px;justify-items:center;padding:16px;max-width:96vw;text-align:center}
#shot img{max-width:min(82vmin,1000px);max-height:78vh;border-radius:6px;background:repeating-conic-gradient(#333 0 25%,#555 0 50%) 0 0/20px 20px}
#shot button{font:inherit;font-size:15px;min-height:44px;padding:0 22px;border-radius:8px;border:1px solid #555;background:#1b1d25;color:#fff;cursor:pointer}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}`;

/* ---------------- arrangements every layer shares ---------------- */
export const ARRANGEMENTS = ['Home', 'Float', 'Orbit', 'Vortex', 'Galaxy', 'Fountain', 'Rain', 'Dome', 'Ring', 'Explode', 'Wave', 'Tower', 'Swarm', 'Ceiling', 'Helix'];
const BANDS = ['Off', 'Level', 'Bass', 'Mid', 'Treble', 'Beat'];
const _qa = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Vector3();

class Anim {   // snapshot + eased blend towards a moving per-frame target
  constructor(n) {
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 4); this.s = new Float32Array(n);
    this.sp = new Float32Array(n * 3); this.sq = new Float32Array(n * 4); this.ss = new Float32Array(n);
    this.init = new Uint8Array(n); this.t0 = -1e9;
  }
  snap() { this.sp.set(this.p); this.sq.set(this.q); this.ss.set(this.s); this.t0 = wall(); }
  u(T) { const x = clamp((wall() - this.t0) / Math.max(0.01, T), 0, 1); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  set(i, u, p, q, s) {
    const i3 = i * 3, i4 = i * 4;
    if (!this.init[i]) { p.toArray(this.sp, i3); q.toArray(this.sq, i4); this.ss[i] = s; this.init[i] = 1; }
    for (let k = 0; k < 3; k++) this.p[i3 + k] = this.sp[i3 + k] + (p.getComponent(k) - this.sp[i3 + k]) * u;
    _qa.fromArray(this.sq, i4).slerp(q, u).toArray(this.q, i4);
    this.s[i] = this.ss[i] + (s - this.ss[i]) * u;
  }
}

class Layer {
  constructor(eng, c) {
    this.eng = eng; this.id = c.id; this.name = c.name || c.id; this.size = c.size ?? 0.5; this.base = !!c.base;
    this.home = c.home || ((i, t, o) => { });
    this.modes = c.modes || {};
    this.meshes = c.meshes || (c.mesh ? [c.mesh] : null);
    this.objects = c.objects || null;
    this.max = c.max ?? (this.objects ? this.objects.length : this.meshes[0].count);
    this.dims = c.dims || null;
    this.countCtl = c.count !== undefined;
    this.modeList = ['Home', ...Object.keys(this.modes), ...ARRANGEMENTS.slice(1)];
    const P = eng.P, R = eng.R, H = eng.H;
    P['show_' + this.id] ??= c.show ?? true;
    P['mode_' + this.id] ??= c.mode ?? 'Home';
    if (this.countCtl) P['count_' + this.id] ??= c.count;
    P['react_' + this.id] ??= c.react ?? 'Off';
    P['amt_' + this.id] ??= c.amt ?? 0.6;
    this.w = P['show_' + this.id] ? 1 : 0;
    const r = rng(c.seed ?? (this.id.length * 977 + 13));
    this.recs = Array.from({ length: this.max }, () => {
      const o = { a: r(), b: r(), c: r(), d: r(), e: r(), axis: randAxis(r) };
      const th = r() * TAU, rad = R * (0.25 + 0.75 * Math.sqrt(r()));
      o.fl = new THREE.Vector3(Math.cos(th) * rad, 0.8 + r() * H * 1.5, Math.sin(th) * rad);
      do { o.sph = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); } while (o.sph.lengthSq() > 1);
      return o;
    });
    this.anim = new Anim(this.max);
    this.o = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
    this.h = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
    const parent = c.parent || eng.world;
    if (this.meshes) for (const m of this.meshes) {
      m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = c.shadow ?? true; m.receiveShadow = c.receive ?? true; parent.add(m);
    }
    if (this.objects) for (const ob of this.objects) {
      ob.traverse(x => { if (x.isMesh) { x.castShadow = x.castShadow || (c.shadow ?? true); x.receiveShadow = c.receive ?? true; x.frustumCulled = false; } });
      parent.add(ob);
    }
  }
  count() { return Math.min(this.max, this.countCtl ? Math.round(this.eng.P['count_' + this.id]) : this.max); }
  arrange(mode, i, n, t, o, h, r) {
    const R = this.eng.R, H = this.eng.H, sz = this.size, half = this.base ? 0 : sz * 0.5;
    switch (mode) {
      case 'Float': o.p.copy(r.fl); o.p.y += 0.4 * Math.sin(t * 0.5 + r.c * 6.28); o.q.setFromAxisAngle(r.axis, t * (0.1 + r.d * 0.3) + r.a * 6.28); break;
      case 'Orbit': {
        const ring = i % 5, rad = R * (0.32 + ring * 0.13), ang = (i / n) * TAU * 5 + t * (0.45 - ring * 0.05) * (ring % 2 ? 1 : -1);
        o.p.set(rad * Math.cos(ang), 0, rad * Math.sin(ang)).applyEuler(_e.set(ring * 0.5 - 0.6, ring * 1.1, 0)); o.p.y += H * 0.7;
        o.q.setFromAxisAngle(r.axis, t * 1.5 + r.a * 6); break; }
      case 'Vortex': {
        const hh = r.a * H * 1.7, Rr = R * 0.08 + hh * 0.35 * R / H + r.b * R * 0.1;
        const ang = (h.p.lengthSq() > 0.01 ? Math.atan2(h.p.z, h.p.x) : r.e * TAU) + t * (2.4 / (1 + Rr * 0.25));
        o.p.set(Rr * Math.cos(ang), hh + 0.3, Rr * Math.sin(ang));
        o.q.setFromEuler(_e.set(0.35 * Math.sin(t + r.c * 6), -(ang + Math.PI / 2), 0, 'YXZ')); break; }
      case 'Galaxy': {
        const arm = i % 3, rr = 0.5 + r.a * R, ang = arm * 2.094 + rr * 5.4 / R - t * 0.9 / Math.sqrt(rr) + (r.b - 0.5) * 0.35;
        o.p.set(rr * Math.cos(ang), H * 0.65 + (r.c - 0.5) * H * 0.2 * (1 - rr / R), rr * Math.sin(ang));
        o.q.setFromAxisAngle(r.axis, t + r.d * 6); break; }
      case 'Fountain': {
        const per = 2.6, tau = ((t + r.a * per) % per + per) % per, a = r.b * TAU, hs = (1 + 2.2 * r.c) * R / 12, v0 = (7 + 3 * r.d) * Math.sqrt(H / 6);
        o.p.set(Math.cos(a) * hs * tau, Math.max(half, 0.3 + v0 * tau - 4.9 * tau * tau), Math.sin(a) * hs * tau);
        o.s = clamp((per - tau) / 0.3, 0, 1) * clamp(tau / 0.08, 0, 1); o.q.setFromAxisAngle(r.axis, tau * 6); break; }
      case 'Rain': {
        const per = 4 + 3 * r.c, f = ((t / per + r.d) % 1 + 1) % 1, rad = R * 0.95 * Math.sqrt(r.a), th = r.b * TAU;
        o.p.set(rad * Math.cos(th) + 0.3 * Math.sin(t * 1.3 + r.e * 6), H * 1.8 * (1 - f), rad * Math.sin(th));
        o.s = clamp(f / 0.05, 0, 1) * clamp((1 - f) / 0.05, 0, 1); o.q.setFromAxisAngle(r.axis, t * (1 + r.e * 2)); break; }
      case 'Dome': {
        const k = (i + 0.5) / n, ph = Math.acos(1 - k * 0.98), th = i * 2.39996 + t * 0.04, Rd = R * 0.8;
        o.p.set(Rd * Math.sin(ph) * Math.cos(th), Rd * Math.cos(ph) * 0.85 + 0.4, Rd * Math.sin(ph) * Math.sin(th));
        _m.lookAt(_c.set(0, 1, 0), o.p, UP); o.q.setFromRotationMatrix(_m); break; }
      case 'Ring': {
        const rad = R * 0.75, cap = Math.max(1, Math.floor(TAU * rad / (sz * 1.15))), row = Math.floor(i / cap), k = i % cap;
        const th = (k + (row % 2) * 0.5) / cap * TAU + t * 0.02;
        o.p.set(rad * Math.cos(th), row * sz * 1.05 + half, rad * Math.sin(th));
        _m.lookAt(_c.set(0, o.p.y, 0), o.p, UP); o.q.setFromRotationMatrix(_m); break; }
      case 'Explode': {
        _v.set(h.p.x, 0, h.p.z); if (_v.lengthSq() < 0.01) _v.set(Math.cos(r.e * TAU), 0, Math.sin(r.e * TAU)); _v.normalize();
        o.p.copy(h.p).addScaledVector(_v, R * 0.3 * (0.4 + r.a)); o.p.y += H * 0.35 * r.b + 0.3 * Math.sin(t * 0.6 + r.c * 6);
        o.q.copy(h.q).premultiply(_qa.setFromAxisAngle(r.axis, (r.d - 0.5) * 1.6 + t * 0.2 * (r.e - 0.5))); break; }
      case 'Wave': {
        const A = H * 0.09, x = h.p.x, z = h.p.z, e = 0.08;
        const gx = (waveY(x + e, z, t, A) - waveY(x - e, z, t, A)) / (2 * e), gz = (waveY(x, z + e, t, A) - waveY(x, z - e, t, A)) / (2 * e);
        o.p.copy(h.p); o.p.y += waveY(x, z, t, A) + A * 1.2;
        o.q.setFromUnitVectors(UP, _v.set(-gx, 1, -gz).normalize()).multiply(h.q); break; }
      case 'Tower': {
        const k = Math.max(3, Math.round(Math.sqrt(n) / 1.5)), col = i % k, lvl = Math.floor(i / k), ang = col / k * TAU + 0.3, rad = R * 0.45;
        o.p.set(rad * Math.cos(ang) + Math.sin(t * 0.7 + lvl * 0.3) * 0.008 * lvl * sz, lvl * sz * 0.95 + half, rad * Math.sin(ang));
        o.q.setFromAxisAngle(UP, lvl * 0.4 + col); break; }
      case 'Swarm': {
        _c.set(R * 0.45 * Math.sin(t * 0.13), H * 0.65 + H * 0.25 * Math.sin(t * 0.21), R * 0.45 * Math.sin(t * 0.17 + 1));
        _v.copy(r.sph).applyAxisAngle(r.axis, t * 0.5 * (0.5 + r.a)).multiplyScalar(R * 0.32);
        o.p.copy(_c).add(_v); o.q.setFromAxisAngle(r.axis, t * (0.8 + r.d)); break; }
      case 'Ceiling': {
        const cols = Math.ceil(Math.sqrt(n * 1.3)), rows = Math.ceil(n / cols), sp = Math.min(R * 1.7 / cols, sz * 1.6) || sz;
        const col = i % cols, row = Math.floor(i / cols);
        o.p.set((col - (cols - 1) / 2) * sp, H * 1.35 + 0.15 * Math.sin(t * 0.8 + col * 0.5 + row * 0.3), (row - (rows - 1) / 2) * sp);
        o.q.setFromEuler(_e.set(Math.PI / 2 + 0.2 * Math.sin(t * 0.5 + i), 0, 0)); break; }
      case 'Helix': {
        const k = i / Math.max(1, n - 1), ang = k * TAU * 3 + (i % 2) * Math.PI + t * 0.3, rad = R * 0.3;
        o.p.set(rad * Math.cos(ang), 0.4 + k * H * 1.6, rad * Math.sin(ang));
        _m.lookAt(_c.set(0, o.p.y, 0), o.p, UP); o.q.setFromRotationMatrix(_m); break; }
      default: o.p.copy(h.p); o.q.copy(h.q); o.s = h.s;
    }
  }
  update(t, A, dt) {
    const P = this.eng.P, mode = P['mode_' + this.id], n = this.count(), u = this.anim.u(P.transition), o = this.o, h = this.h;
    const target = P['show_' + this.id] ? 1 : 0, kl = 1 - Math.exp(-dt * 4.4 / Math.max(0.2, P.transition));
    this.w += (target - this.w) * kl; if (Math.abs(this.w - target) < 1e-3) this.w = target;
    const band = P['react_' + this.id], amt = P['amt_' + this.id] * (A.on ? 1 : 0);
    const av = band === 'Off' ? 0 : A[band.toLowerCase()] || 0;
    const custom = this.modes[mode], visible = this.w > 0.002;
    if (visible) for (let i = 0; i < n; i++) {
      const r = this.recs[i];
      o.p.set(0, 0, 0); o.q.identity(); o.s = 1;
      if (mode === 'Home') this.home(i, t, o);
      else if (custom) custom(i, t, o, n);
      else { h.p.set(0, 0, 0); h.q.identity(); h.s = 1; this.home(i, t, h); this.arrange(mode, i, n, t, o, h, r); }
      this.anim.set(i, u, o.p, o.q, o.s);
      let s = this.anim.s[i] * this.w;
      _v2.fromArray(this.anim.p, i * 3); _qa.fromArray(this.anim.q, i * 4);
      if (av > 0 && amt > 0) { const k = av * amt; s *= 1 + k * (0.3 + 0.5 * r.a); _v2.y += k * this.size * (0.4 + 1.2 * r.b); }
      const d = this.dims ? this.dims[i] : null;
      if (this.meshes) {
        _s.set(1, 1, 1); if (d) _s.copy(d); _s.multiplyScalar(Math.max(s, 1e-5));
        _m.compose(_v2, _qa, _s); for (const m of this.meshes) m.setMatrixAt(i, _m);
      } else {
        const ob = this.objects[i]; ob.position.copy(_v2); ob.quaternion.copy(_qa);
        if (d) ob.scale.copy(d).multiplyScalar(s); else ob.scale.setScalar(s);
        ob.visible = s > 0.002;
      }
    }
    if (this.meshes) for (const m of this.meshes) { m.count = n; m.visible = visible && n > 0; m.instanceMatrix.needsUpdate = true; }
    else this.objects.forEach((ob, i) => { if (i >= n || !visible) ob.visible = false; });
  }
}

/* ---------------- sound ---------------- */
class Audio {
  constructor(P, toast) { this.P = P; this.toast = toast; this.src = 'Off'; this.on = false; this.level = this.bass = this.mid = this.treble = this.beat = 0; this.hit = false; this.avg = 0.1; this.lastHit = 0; this.ctx = null; }
  async setSource(s) {
    this.src = s; this.stopMic();
    if (s === 'Microphone') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        if (this.src !== 'Microphone') { stream.getTracks().forEach(t => t.stop()); return; }
        this.ctx = this.ctx || new AudioContext();
        this.stream = stream; this.node = this.ctx.createMediaStreamSource(stream);
        this.an = this.ctx.createAnalyser(); this.an.fftSize = 2048; this.node.connect(this.an);
        this.fd = new Uint8Array(this.an.frequencyBinCount); this.td = new Uint8Array(this.an.fftSize);
        if (this.ctx.state !== 'running') { this.ctx.resume().catch(() => { }); if (this.ctx.state !== 'running') this.toast('Microphone ready — click the dome once to start listening'); }
        else this.toast('Listening to the microphone');
      } catch (err) { this.toast('No microphone: ' + (err.message || err.name)); this.src = 'Off'; this.P.audioSource = 'Off'; }
    }
  }
  stopMic() { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); if (this.node) this.node.disconnect(); this.stream = this.node = this.an = null; }
  wake() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().then(() => this.toast('Listening to the microphone')).catch(() => { }); }
  update(dt, t) {
    const P = this.P; this.hit = false;
    let lv = 0, b = 0, m = 0, tr = 0;
    if (this.src === 'Microphone' && this.an && this.ctx.state === 'running') {
      this.an.getByteFrequencyData(this.fd); this.an.getByteTimeDomainData(this.td);
      const hz = this.ctx.sampleRate / this.an.fftSize, band = (a, z) => { let s = 0, k = 0; for (let i = Math.max(1, Math.floor(a / hz)); i <= Math.min(this.fd.length - 1, Math.ceil(z / hz)); i++) { s += this.fd[i]; k++; } return k ? s / k / 255 : 0; };
      b = band(25, 160); m = band(160, 2200); tr = band(2200, 11000);
      let rms = 0; for (let i = 0; i < this.td.length; i++) { const x = (this.td[i] - 128) / 128; rms += x * x; } lv = Math.sqrt(rms / this.td.length) * 3;
      const g = P.gain; b = clamp((b - 0.12) * 1.4 * g, 0, 1); m = clamp((m - 0.08) * 1.6 * g, 0, 1); tr = clamp((tr - 0.04) * 2.2 * g, 0, 1); lv = clamp(lv * g, 0, 1);
    } else if (this.src === 'Demo beat') {
      const bpm = 118, ph = (t * bpm / 60) % 1, bar = (t * bpm / 240) % 1;
      b = Math.exp(-ph * 7) * (0.75 + 0.25 * Math.sin(t * 0.3));
      m = 0.35 + 0.3 * Math.sin(t * 1.7) * Math.sin(t * 0.23) + 0.25 * Math.exp(-((ph + 0.5) % 1) * 9);
      tr = 0.25 + 0.5 * Math.exp(-((ph * 2) % 1) * 12) * (bar > 0.5 ? 1 : 0.4);
      lv = clamp(0.25 + 0.5 * b + 0.2 * m, 0, 1); b = clamp(b * P.gain, 0, 1); m = clamp(m * P.gain, 0, 1); tr = clamp(tr * P.gain, 0, 1); lv = clamp(lv * P.gain, 0, 1);
    }
    this.on = this.src !== 'Off';
    const k = 1 - Math.pow(clamp(P.smooth, 0, 0.98), dt * 60);
    this.level += (lv - this.level) * k; this.bass += (b - this.bass) * Math.max(k, 0.5); this.mid += (m - this.mid) * k; this.treble += (tr - this.treble) * k;
    this.avg += (b - this.avg) * Math.min(1, dt * 1.5);
    if (b > this.avg * P.beatSens && b > 0.18 && t - this.lastHit > 0.22) { this.hit = true; this.lastHit = t; this.beat = 1; }
    this.beat *= Math.exp(-dt * 6);
  }
}

/* ---------------- the engine ---------------- */
const BASE = {
  view: 'Domemaster', fit: 'Fit', fov: 180, mirror: false, outside: '#000000', outsideAlpha: 1, feather: 0,
  bg: '#07080c', bgAlpha: 1, checker: false,
  cams: '6 cameras', faceSize: 1024, exposure: 1.15, tone: true, shadows: true, env: 0.35,
  camX: 0, camY: 2, camZ: 0, tilt: 0, yaw: 0, camMotion: 'Static', camSpeed: 1, orbitRadius: 6, camGlide: 1.2, flySpeed: 5,
  sceneYaw: 0, scenePitch: 0, autoSpin: 0, speed: 1, paused: false, transition: 2.4,
  look: '', camPreset: '',
  autoOn: false, autoEvery: 14, autoBeat: false, autoModes: true, autoColors: true, autoLayers: true, autoCamera: true, autoCounts: true, autoSpace: false, autoCaptions: true,
  audioSource: 'Off', gain: 1, smooth: 0.55, beatSens: 1.35, audioSpin: 0, audioFov: 0, audioExposure: 0.3,
  exportSize: 2048,
};
const CAM_PATHS = ['Static', 'Orbit', 'Fly-through', 'Dolly', 'Rise & fall', 'Spiral'];
const CAM_KEYS = ['camX', 'camY', 'camZ', 'tilt', 'yaw', 'fov'];

export function run(def) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  document.body.insertAdjacentHTML('beforeend', `
<div id="load">Opening the ${def.title}…</div>
<canvas id="c"></canvas>
<div id="toast" class="chip"></div>
<div id="hint" class="chip"><b>Drag</b> spin the room · <b>Shift / right-drag</b> aim the dome · <b>Ctrl / middle-drag</b> slide · <b>WASD</b> fly, <b>Q/E</b> down/up · <b>Wheel</b> push · <b>Alt+wheel</b> fisheye angle · <b>G</b> next formation · <b>R</b> new composition · <b>Space</b> pause · <b>M</b> microphone · <b>C</b> controls window · <b>1–3</b> rooms · <b>F</b> fullscreen</div>
<div id="bar" class="chip"><button type="button" id="bCtl">controls ⧉</button><button type="button" id="bFs">fullscreen</button></div>
<div id="shot" hidden><div class="box"><img id="shotImg" alt="Exported domemaster frame"><div>Right-click or long-press the image and choose “Save image”.</div><button id="shotClose" type="button">Close</button></div></div>`);
  const $ = id => document.getElementById(id);
  const staged = window.parent !== window && (() => { try { return !!window.parent.ccStage; } catch (_) { return false; } })();
  if (staged) document.body.classList.add('clean');

  const cams = def.cams || { Centre: { camX: 0, camY: 2, camZ: 0, tilt: 0, yaw: 0, fov: 180 } };
  const P = Object.assign({}, BASE, Object.values(cams)[0], def.defaults || {});
  const R = def.radius ?? 12, H = def.height ?? 6, MINY = def.minY ?? 0.05;

  /* renderer */
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const world = new THREE.Group(); scene.add(world);
  const rig = new THREE.Group(); scene.add(rig);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3a2a1a, 0.8);
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.4);
  sun.position.set(R * 0.7, R * 2.2, R * 0.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -R * 1.8, right: R * 1.8, top: R * 1.8, bottom: -R * 1.8, near: 1, far: R * 6 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  world.add(hemi, sun, sun.target);

  let cubeRT = null, cubeCam = null, post = null;
  function setFace(n) {
    n = Math.min(+n, renderer.capabilities.maxCubemapSize);
    if (cubeRT) cubeRT.dispose(); if (cubeCam) rig.remove(cubeCam);
    cubeRT = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    cubeCam = new THREE.CubeCamera(def.near ?? 0.05, def.far ?? 900, cubeRT);
    cubeCam.coordinateSystem = renderer.coordinateSystem; cubeCam.updateCoordinateSystem(); rig.add(cubeCam);
    if (post) post.material.uniforms.tCube.value = cubeRT.texture;
  }
  post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tCube: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uMode: { value: 0 }, uFov: { value: Math.PI }, uFit: { value: 0 },
      uMirror: { value: 1 }, uOut: { value: new THREE.Vector4(0, 0, 0, 1) }, uBg: { value: new THREE.Vector4(0, 0, 0, 1) },
      uFeather: { value: 0 }, uExp: { value: 1 }, uTone: { value: 1 }, uPremult: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float;
    uniform samplerCube tCube; uniform vec2 uRes; uniform int uMode; uniform float uFov, uMirror, uFeather, uExp, uTone, uPremult, uFit;
    uniform vec4 uOut, uBg; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.,1.); }
    vec3 srgb(vec3 c){ c = clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c, vec3(1./2.4))-0.055, step(0.0031308,c)); }
    void main(){
      vec2 px = vUv*uRes; float inside = 0.; vec3 dir = vec3(0,1,0);
      if(uMode==0){
        float s = uFit>0.5 ? max(uRes.x,uRes.y) : min(uRes.x,uRes.y);
        vec2 p = (px-0.5*uRes)/(0.5*s); p.x *= uMirror;
        float r = length(p); float aa = max(fwidth(r)*1.2, uFeather);
        inside = 1. - smoothstep(1.-aa, 1., r);
        float th = r*uFov*0.5; vec2 a = r>1e-6 ? p/r : vec2(0.);
        dir = vec3(-sin(th)*a.x, cos(th), -sin(th)*a.y);
      } else if(uMode==1){
        float cell = floor(min(uRes.x/4., uRes.y/3.));
        vec2 q = (px-(0.5*uRes-vec2(2.,1.5)*cell))/cell; vec2 ci = floor(q); vec2 f = fract(q)*2.-1.;
        vec3 F = vec3(0,0,-1), U = vec3(0,1,0);
        if(ci.y==1. && ci.x>=0. && ci.x<=3.){ inside=1.; F = ci.x==0. ? vec3(-1,0,0) : ci.x==1. ? vec3(0,0,-1) : ci.x==2. ? vec3(1,0,0) : vec3(0,0,1); }
        else if(ci.x==1. && ci.y==2.){ inside=1.; F=vec3(0,1,0); U=vec3(0,0,1); }
        else if(ci.x==1. && ci.y==0.){ inside=1.; F=vec3(0,-1,0); U=vec3(0,0,-1); }
        dir = F + f.x*cross(F,U) + f.y*U;
      } else {
        float s = uFit>0.5 ? max(uRes.x*0.5, uRes.y) : min(uRes.x*0.5, uRes.y);
        vec2 q = (px-(0.5*uRes-vec2(s,0.5*s)))/vec2(2.*s,s);
        inside = step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
        float lon=(q.x-0.5)*6.2831853, lat=(q.y-0.5)*3.1415927;
        dir = vec3(sin(lon)*cos(lat), sin(lat), -cos(lon)*cos(lat));
      }
      vec4 c = textureCube(tCube, normalize(dir));
      float a = clamp(c.a,0.,1.);
      vec3 sc = a>1e-4 ? c.rgb/a*uExp : vec3(0.);
      sc = srgb(uTone>0.5 ? aces(sc) : sc);
      float ao = a + uBg.a*(1.-a);
      vec3 col = ao>1e-4 ? (sc*a + uBg.rgb*uBg.a*(1.-a))/ao : vec3(0.);
      vec4 res = mix(uOut, vec4(col,ao), inside);
      gl_FragColor = uPremult>0.5 ? vec4(res.rgb*res.a, res.a) : res;
    }`, depthTest: false, depthWrite: false,
  }));
  const postScene = new THREE.Scene(); postScene.add(post);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /* toast */
  let toastT = 0;
  const toast = (msg, secs = 4) => { const t = $('toast'); t.textContent = msg; t.classList.add('on'); toastT = wall() + secs; };

  const audio = new Audio(P, toast);
  const layers = [], byId = {};
  const params = {};            // scene control metadata: k → {change}
  const ctx = {
    THREE, P, R, H, scene, world, rig, renderer, hemi, sun, audio, toast, layers, cams,
    layer(c) { const l = new Layer(ctx, c); layers.push(l); byId[l.id] = l; return l; },
    snap(id) { byId[id] && byId[id].anim.snap(); },
    time: 0,
  };
  ctx.room = opts => addRoom(ctx, opts);

  def.setup(ctx);

  /* saved state */
  const KEY = 'cc.v2.' + def.id;
  try { const saved = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in saved) if (k in P && typeof saved[k] === typeof P[k]) P[k] = saved[k]; } catch (_) { }
  for (const l of layers) if (!l.modeList.includes(P['mode_' + l.id])) P['mode_' + l.id] = 'Home';
  P.audioSource = 'Off'; P.autoOn = P.autoOn && false; P.paused = false;
  let saveDirty = false;
  setInterval(() => { if (saveDirty) { saveDirty = false; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (_) { } } }, 1500);

  const CS = { pos: new THREE.Vector3(P.camX, P.camY, P.camZ), tilt: P.tilt, yaw: P.yaw, fov: P.fov };
  setFace(P.faceSize);
  scene.environmentIntensity = P.env;
  for (const l of layers) l.w = P['show_' + l.id] ? 1 : 0;

  /* parameters → effects */
  function setModes(m) { for (const k in m) set(k, m[k]); }
  function applyLook(name) { const L = def.looks && def.looks[name]; if (!L) return; setModes(L); }
  function applyCam(name) { const c = cams[name]; if (!c) return; Object.assign(P, c, { camMotion: 'Static' }); }
  function set(k, v) {
    if (!(k in P)) return;
    const old = P[k]; P[k] = v; saveDirty = true;
    if (k.startsWith('mode_') && old !== v && byId[k.slice(5)]) byId[k.slice(5)].anim.snap();
    switch (k) {
      case 'faceSize': setFace(v); break;
      case 'env': scene.environmentIntensity = v; break;
      case 'look': applyLook(v); break;
      case 'camPreset': applyCam(v); break;
      case 'audioSource': audio.setSource(v); break;
      case 'checker': document.body.classList.toggle('checker', v); break;
      case 'tilt': CS.tilt = v; break;
      case 'fov': CS.fov = v; break;
    }
    if (params[k] && params[k].change) params[k].change(v, old, ctx);
    if (def.onParam) def.onParam(k, v, ctx);
  }
  ctx.set = set;

  /* automation */
  let compN = 0, autoAt = 0, lastCompose = 0;
  function compose() {
    const Rr = Math.random; compN++; lastCompose = wall();
    if (P.autoModes) for (const l of layers) set('mode_' + l.id, Rr() < 0.35 ? 'Home' : pick(l.modeList));
    if (P.autoColors && def.shuffleColors) def.shuffleColors(ctx);
    if (P.autoLayers) { let on = 0, tries = 0; do { on = 0; for (const l of layers) { const v = Rr() < 0.72; P['show_' + l.id] = v; on += v; } } while (on < Math.min(2, layers.length) && ++tries < 20); }
    if (P.autoCamera) {
      if (Rr() < 0.45) applyCam(pick(Object.keys(cams)));
      else Object.assign(P, { camX: (Rr() - 0.5) * R * 1.2, camY: 0.5 + Rr() ** 1.5 * H * 1.6, camZ: (Rr() - 0.5) * R * 1.2, tilt: pick([0, 0, 180, Rr() * 180]), yaw: Rr() * 360 - 180, fov: pick([180, 180, 200, 220, 260]) });
      P.camMotion = Rr() < 0.45 ? 'Static' : pick(CAM_PATHS); P.camSpeed = 0.4 + Rr() * 1.2; P.orbitRadius = R * (0.2 + Rr() * 0.6);
    }
    if (P.autoCounts) for (const l of layers) if (l.countCtl) P['count_' + l.id] = Math.max(1, Math.round(l.max * (0.15 + Rr() ** 0.7 * 0.85)));
    if (P.autoSpace) P.bg = '#' + new THREE.Color().setHSL(Rr(), 0.5, 0.02 + Rr() * 0.06).getHexString();
    if (def.compose) def.compose(ctx);
    saveDirty = true;
    if (P.autoCaptions) {
      const on = layers.filter(l => P['show_' + l.id]).map(l => `${l.name.toLowerCase()} ${P['mode_' + l.id].toLowerCase()}`);
      toast(`Composition ${compN} · ${on.join(' · ')} · camera ${P.camMotion.toLowerCase()}`, 5);
    }
  }
  const actions = {
    compose,
    exportPNG,
    resetAll: () => { try { localStorage.removeItem(KEY); } catch (_) { } saveDirty = false; location.reload(); },
    shuffleModes: () => { for (const l of layers) set('mode_' + l.id, Math.random() < 0.3 ? 'Home' : pick(l.modeList)); },
    allMode: v => { for (const l of layers) set('mode_' + l.id, l.modeList.includes(v) ? v : 'Home'); },
    allShow: () => { for (const l of layers) set('show_' + l.id, true); },
    mic: () => set('audioSource', P.audioSource === 'Microphone' ? 'Off' : 'Microphone'),
    go: v => go(v),
  };
  for (const g of def.controls || []) for (const it of g.items) { params[it.k] = it; if (it.type === 'button' && it.fn) actions[it.k] = () => it.fn(ctx); }
  ctx.compose = compose;

  /* schema for the controls window */
  function schema() {
    const opt = (k, label, options) => ({ k, label, options });
    const rng_ = (k, label, min, max, step) => ({ k, label, min, max, step });
    const S = [];
    S.push({ id: 'scene', name: 'Scene', items: [
      { k: 'look', type: 'setchips', label: 'Looks', options: Object.keys(def.looks || {}) }, opt('camPreset', 'Camera position', ['', ...Object.keys(cams)]),
      { k: 'compose', type: 'button', label: 'New composition (R)' }, { k: 'resetAll', type: 'button', label: 'Reset this room' }] });
    S.push({ id: 'arrange', name: 'Arrangement', layers: layers.map(l => ({ id: l.id, name: l.name, modes: l.modeList, max: l.countCtl ? l.max : 0 })), bands: BANDS,
      items: [{ k: 'allMode', type: 'chips', label: 'Formation for every layer (G steps through them)', options: ARRANGEMENTS }, { k: 'shuffleModes', type: 'button', label: 'Shuffle arrangement' }, { k: 'allShow', type: 'button', label: 'Show every layer' },
        rng_('transition', 'Morph time (s)', 0.1, 8, 0.1)] });
    S.push({ id: 'sound', name: 'Sound', meter: true, items: [
      opt('audioSource', 'Input', ['Off', 'Microphone', 'Demo beat']), rng_('gain', 'Input gain', 0, 4, 0.01), rng_('smooth', 'Smoothing', 0, 0.95, 0.01),
      rng_('beatSens', 'Beat threshold', 1.05, 2.5, 0.01), rng_('audioSpin', 'Level spins the room', 0, 2, 0.01), rng_('audioFov', 'Bass breathes the fisheye', 0, 2, 0.01),
      rng_('audioExposure', 'Beat flashes the light', 0, 2, 0.01), { k: 'autoBeat', label: 'Strong beats make a new composition' },
      ...(def.soundControls || [])] });
    S.push({ id: 'auto', name: 'Automation', items: [
      { k: 'autoOn', label: 'Run automation' }, rng_('autoEvery', 'Every (seconds)', 3, 120, 1),
      { k: 'autoModes', label: 'Shuffle arrangements' }, { k: 'autoColors', label: 'Shuffle colours' }, { k: 'autoLayers', label: 'Shuffle layers' },
      { k: 'autoCamera', label: 'Shuffle camera' }, { k: 'autoCounts', label: 'Shuffle counts' }, { k: 'autoSpace', label: 'Shuffle space colour' }, { k: 'autoCaptions', label: 'Show captions' }] });
    for (const g of def.controls || []) S.push({ id: 's_' + g.group, name: g.group, items: g.items.map(({ fn, change, ...rest }) => rest) });
    S.push({ id: 'camera', name: 'Camera & dome', items: [
      rng_('camX', 'Position X', -R * 2, R * 2, 0.05), rng_('camY', 'Height', MINY, H * 3, 0.05), rng_('camZ', 'Position Z', -R * 2, R * 2, 0.05),
      rng_('tilt', 'Dome tilt ° (0 up · 180 down)', 0, 180, 1), rng_('yaw', 'Dome heading °', -360, 360, 1), rng_('fov', 'Fisheye angle °', 60, 360, 1),
      opt('camMotion', 'Camera path', CAM_PATHS), rng_('camSpeed', 'Path speed', 0, 4, 0.01), rng_('orbitRadius', 'Path radius (m)', 0.5, R * 2, 0.1),
      rng_('camGlide', 'Glide (s)', 0.05, 5, 0.01), rng_('flySpeed', 'WASD speed (m/s)', 0.5, 30, 0.1)] });
    S.push({ id: 'motion', name: 'Motion', items: [
      rng_('sceneYaw', 'Room spin °', -360, 360, 0.1), rng_('scenePitch', 'Room tip °', -90, 90, 0.1), rng_('autoSpin', 'Auto-spin °/s', -30, 30, 0.1),
      rng_('speed', 'Animation speed', 0, 3, 0.01), { k: 'paused', label: 'Pause (Space)' }] });
    S.push({ id: 'output', name: 'Output', items: [
      opt('view', 'View', ['Domemaster', 'Cube cross', 'Equirect']), opt('fit', 'Frame', ['Fit', 'Cover']), { k: 'mirror', label: 'Mirror (projector)' },
      opt('cams', 'Cube cameras', ['6 cameras', '5 cameras']), opt('faceSize', 'Face size (px)', [256, 512, 1024, 2048]),
      { k: 'outside', label: 'Outside the circle' }, rng_('outsideAlpha', 'Outside alpha', 0, 1, 0.01), rng_('feather', 'Edge feather', 0, 0.2, 0.001),
      { k: 'bg', label: 'Space colour' }, rng_('bgAlpha', 'Space alpha', 0, 1, 0.01), { k: 'checker', label: 'Checkerboard behind' },
      opt('exportSize', 'Export size (px)', [1024, 2048, 4096]), { k: 'exportPNG', type: 'button', label: 'Export PNG frame' }] });
    S.push({ id: 'render', name: 'Light', items: [
      rng_('exposure', 'Exposure', 0.2, 3, 0.01), { k: 'tone', label: 'Filmic tone map' }, { k: 'shadows', label: 'Shadows' }, rng_('env', 'Reflections', 0, 2, 0.01)] });
    return S;
  }

  /* the channel to the controls window and the stage */
  const sid = Math.random().toString(36).slice(2, 10);
  const ch = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;
  const send = m => { if (ch) ch.postMessage(Object.assign({ sid, scene: def.id }, m)); };
  let lastSent = {};
  const sendSchema = () => { lastSent = Object.assign({}, P); send({ t: 'schema', title: def.title, groups: schema(), values: P }); };
  if (ch) ch.onmessage = e => {
    const m = e.data || {};
    if (m.to && m.to !== sid) return;
    if (m.t === 'hello') sendSchema();
    else if (m.t === 'set') set(m.k, m.v);
    else if (m.t === 'act' && actions[m.k]) actions[m.k](m.v);
  };
  setInterval(() => {
    const diff = {}; let any = false;
    for (const k in P) if (P[k] !== lastSent[k]) { diff[k] = P[k]; lastSent[k] = P[k]; any = true; }
    if (any) send({ t: 'values', values: diff });
  }, 250);

  /* stage helpers */
  const go = id => { if (!SCENES.some(s => s.id === id) || id === def.id) return; if (staged) window.parent.ccGo(id); else location.href = id + '.html'; };
  const openControls = () => {
    const w = window.open('controls.html', 'cc-controls', 'popup=yes,width=420,height=940');
    if (!w) { if (staged) { window.parent.ccDock(true); toast('Pop-ups are blocked — the controls are docked on the right instead (` to hide)'); } else toast('Pop-ups are blocked: allow them for this site, or open controls.html in another window'); }
    else { try { w.focus(); } catch (_) { } }
  };
  const fullscreen = () => {
    const doc = staged ? window.parent.document : document;
    try { if (doc.fullscreenElement) doc.exitFullscreen(); else doc.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => { }); } catch (_) { }
  };
  $('bCtl').onclick = openControls; $('bFs').onclick = fullscreen;
  ctx.go = go;

  /* idle: the hint and buttons fade so the dome stays clean */
  let idleT = 0;
  const wakeUI = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2600); };
  addEventListener('pointermove', wakeUI); wakeUI();
  if (staged) { addEventListener('pointermove', () => document.body.classList.remove('clean'), { once: true }); }

  /* interaction */
  let drag = null, vYaw = 0, vPitch = 0;
  const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
  function camBasis() {
    _f.set(0, 1, 0).applyQuaternion(rig.quaternion).setY(0); _u.set(0, 0, -1).applyQuaternion(rig.quaternion).setY(0);
    if (_u.lengthSq() > _f.lengthSq()) _f.copy(_u);
    _f.normalize(); _r.set(-1, 0, 0).applyQuaternion(rig.quaternion).setY(0);
    if (_r.lengthSq() < 1e-4) _r.crossVectors(_f, UP); _r.normalize();
  }
  function rayAt(cx, cy) {
    if (P.view !== 'Domemaster') return null;
    const b = canvas.getBoundingClientRect(), w = b.width, h = b.height, s = P.fit === 'Cover' ? Math.max(w, h) : Math.min(w, h);
    let x = (cx - b.left - w / 2) / (s / 2); const y = (h / 2 - (cy - b.top)) / (s / 2); if (P.mirror) x = -x;
    const r = Math.hypot(x, y); if (r > 1) return null;
    const th = r * CS.fov * D2R / 2, ax = r > 1e-6 ? x / r : 0, ay = r > 1e-6 ? y / r : 0;
    const dir = new THREE.Vector3(-Math.sin(th) * ax, Math.cos(th), -Math.sin(th) * ay).applyQuaternion(rig.quaternion);
    world.updateMatrixWorld(); const inv = world.quaternion.clone().invert();
    return { origin: world.worldToLocal(rig.position.clone()), dir: dir.applyQuaternion(inv).normalize() };
  }
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    audio.wake(); canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), view: e.button === 2 || e.shiftKey, pan: e.button === 1 || e.ctrlKey || e.metaKey };
    if (drag.pan) e.preventDefault(); vYaw = vPitch = 0;
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) { const k = 0.004 * Math.max(2, P.camY); camBasis(); P.camX = clamp(P.camX - (_r.x * dx - _f.x * dy) * k, -R * 3, R * 3); P.camZ = clamp(P.camZ - (_r.z * dx - _f.z * dy) * k, -R * 3, R * 3); saveDirty = true; return; }
    if (drag.view) { P.yaw = (P.yaw - dx * 0.25) % 360; P.tilt = clamp(P.tilt + dy * 0.25, 0, 180); CS.tilt = P.tilt; if (P.camMotion === 'Static') CS.yaw = P.yaw; }
    else { vYaw = dx * 0.25; vPitch = dy * 0.25; P.sceneYaw = (P.sceneYaw + vYaw) % 360; P.scenePitch = clamp(P.scenePitch + vPitch, -90, 90); }
    saveDirty = true;
  });
  const endDrag = e => {
    if (drag && e.type === 'pointerup' && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5 && performance.now() - drag.t < 450 && def.onClick) {
      const ray = rayAt(e.clientX, e.clientY); if (ray) def.onClick(ray, ctx);
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.altKey || e.ctrlKey) { P.fov = clamp(P.fov + e.deltaY * 0.1, 60, 360); CS.fov = P.fov; return; }
    _v.set(0, 1, 0).applyQuaternion(rig.quaternion).multiplyScalar(-e.deltaY * 0.004 * Math.max(1, R / 8));
    P.camX += _v.x; P.camY = Math.max(MINY, P.camY + _v.y); P.camZ += _v.z; saveDirty = true;
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { P.sceneYaw = 0; P.scenePitch = 0; vYaw = vPitch = 0; });
  const keys = new Set();
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,select,textarea')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    audio.wake(); wakeUI();
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { keys.add(e.code); e.preventDefault(); }
    if (e.code === 'KeyR') compose();
    if (e.code === 'KeyG') { const cur = ARRANGEMENTS.indexOf(P['mode_' + layers[0].id]); const next = ARRANGEMENTS[(Math.max(0, cur) + 1) % ARRANGEMENTS.length]; actions.allMode(next); toast('Every layer → ' + next, 2.5); }
    if (e.code === 'KeyC') openControls();
    if (e.code === 'KeyF') fullscreen();
    if (e.code === 'KeyM') actions.mic();
    if (e.code === 'KeyH') document.body.classList.toggle('clean');
    if (e.code === 'Backquote' && staged) window.parent.ccDock();
    if (e.code === 'Space') { e.preventDefault(); P.paused = !P.paused; }
    if (/^Digit[1-9]$/.test(e.code)) { const s = SCENES[+e.code.slice(5) - 1]; if (s) go(s.id); }
    if (e.code === 'BracketRight' || e.code === 'PageDown') { const i = SCENES.findIndex(s => s.id === def.id); go(SCENES[(i + 1) % SCENES.length].id); }
    if (e.code === 'BracketLeft' || e.code === 'PageUp') { const i = SCENES.findIndex(s => s.id === def.id); go(SCENES[(i - 1 + SCENES.length) % SCENES.length].id); }
  });

  /* render */
  function renderCube() {
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = P.shadows; renderer.shadowMap.needsUpdate = P.shadows;
    const faces = cubeCam.children;
    for (let f = 0; f < 6; f++) {
      renderer.setRenderTarget(cubeRT, f);
      if (P.cams === '5 cameras' && f === 3) { renderer.clear(); continue; }
      renderer.render(scene, faces[f]);
    }
    renderer.setRenderTarget(null);
  }
  function syncPost(w, h, premult) {
    const U = post.material.uniforms;
    U.uRes.value.set(w, h); U.uMode.value = { Domemaster: 0, 'Cube cross': 1, Equirect: 2 }[P.view] ?? 0; U.uFit.value = P.fit === 'Cover' ? 1 : 0;
    U.uFov.value = (CS.fov + P.audioFov * audio.bass * 30) * D2R; U.uMirror.value = P.mirror ? -1 : 1; U.uFeather.value = P.feather;
    U.uExp.value = P.exposure * (1 + P.audioExposure * audio.beat * (audio.on ? 1 : 0)); U.uTone.value = P.tone ? 1 : 0; U.uPremult.value = premult ? 1 : 0;
    U.uOut.value.set(...hexRGB(P.outside), P.outsideAlpha); U.uBg.value.set(...hexRGB(P.bg), P.bgAlpha);
  }
  function renderPost() { const s = renderer.getDrawingBufferSize(_v2); syncPost(s.x, s.y, true); renderer.setClearColor(0, 0); renderer.render(postScene, postCam); }
  function resize() { renderer.setSize(innerWidth, innerHeight, false); }
  addEventListener('resize', resize); resize();
  function exportPNG() {
    const asp = { Domemaster: 1, 'Cube cross': 4 / 3, Equirect: 2 }[P.view], w = +P.exportSize, h = Math.round(w / asp);
    const need = P.view === 'Domemaster' ? Math.ceil(w * 0.75 * (180 / Math.max(CS.fov, 90))) : Math.ceil(w / 4);
    const want = Math.min(4096, 2 ** Math.ceil(Math.log2(need))), restore = +P.faceSize;
    if (want > restore) setFace(want);
    renderCube();
    const rt = new THREE.WebGLRenderTarget(w, h), fit = P.fit; P.fit = 'Fit';
    syncPost(w, h, false); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.render(postScene, postCam); P.fit = fit;
    const buf = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf); renderer.setRenderTarget(null); rt.dispose();
    if (want > restore) setFace(restore);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h), row = w * 4;
    for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    g.putImageData(img, 0, 0); $('shotImg').src = c.toDataURL('image/png'); $('shot').hidden = false;
  }
  $('shotClose').onclick = () => { $('shot').hidden = true; };

  /* loop */
  document.body.classList.toggle('checker', P.checker);
  $('load').remove();
  let simT = 0, camT = 0, last = performance.now(), fpsN = 0, fpsT = 0, fps = 0, readySent = false, meterT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!P.paused) simT += dt * P.speed;
    audio.update(dt, wall());
    if (!drag) {
      vYaw *= 0.92; vPitch *= 0.92;
      P.sceneYaw = (P.sceneYaw + vYaw + (P.autoSpin + P.audioSpin * audio.level * 40) * dt) % 360; P.scenePitch = clamp(P.scenePitch + vPitch, -90, 90);
    }
    world.rotation.set(P.scenePitch * D2R, P.sceneYaw * D2R, 0, 'XYZ');
    if (keys.size) {
      const sp = P.flySpeed * dt * (keys.has('ShiftLeft') ? 3 : 1); camBasis();
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const v = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
      P.camX = clamp(P.camX + (_f.x * f + _r.x * r) * sp, -R * 3, R * 3); P.camZ = clamp(P.camZ + (_f.z * f + _r.z * r) * sp, -R * 3, R * 3); P.camY = clamp(P.camY + v * sp, MINY, H * 4); saveDirty = true;
    }
    camT += dt * P.camSpeed;
    const ct = camT, OR = P.orbitRadius; let yawOff = 0;
    switch (P.camMotion) {
      case 'Orbit': _v.set(OR * Math.cos(ct * 0.25), P.camY, OR * Math.sin(ct * 0.25)); yawOff = -ct * 0.25 / D2R; break;
      case 'Fly-through': _v.set(Math.min(OR, R) * Math.sin(ct * 0.13), Math.max(0.3, P.camY + H * 0.3 * Math.sin(ct * 0.17)), Math.min(OR, R * 0.6) * Math.sin(ct * 0.21 + 1)); yawOff = Math.sin(ct * 0.09) * 60; break;
      case 'Dolly': _v.set(Math.min(OR, R) * Math.sin(ct * 0.2), P.camY, P.camZ); break;
      case 'Rise & fall': _v.set(P.camX, 0.4 + (P.camY + H) * (0.5 - 0.5 * Math.cos(ct * 0.2)), P.camZ); break;
      case 'Spiral': { const a = ct * 0.3, rr = OR * (0.5 + 0.5 * Math.sin(ct * 0.07)); _v.set(rr * Math.cos(a), 0.5 + P.camY * (0.5 + 0.5 * Math.sin(ct * 0.11)), rr * Math.sin(a)); yawOff = -a / D2R; break; }
      default: _v.set(P.camX, P.camY, P.camZ);
    }
    const kc = 1 - Math.exp(-dt * 3 / Math.max(0.05, P.camGlide));
    CS.pos.lerp(_v, kc); CS.tilt += (P.tilt - CS.tilt) * kc;
    CS.yaw += ((((P.yaw + yawOff - CS.yaw) % 360) + 540) % 360 - 180) * kc; CS.fov += (P.fov - CS.fov) * kc;
    rig.position.copy(CS.pos); rig.rotation.set(CS.tilt * D2R, CS.yaw * D2R, 0, 'YXZ');
    if (P.autoOn && wall() >= autoAt) { if (autoAt) compose(); autoAt = wall() + P.autoEvery; }
    if (P.autoBeat && audio.hit && audio.bass > 0.55 && wall() - lastCompose > Math.max(2, P.autoEvery * 0.3)) compose();
    if (toastT && wall() > toastT) { $('toast').classList.remove('on'); toastT = 0; }
    ctx.time = simT; ctx.dt = dt;
    if (def.update) def.update(ctx, simT, dt, audio);
    for (const l of layers) l.update(simT, audio, dt);
    renderCube(); renderPost();
    fpsN++; fpsT += dt; if (fpsT > 0.5) { fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
    meterT += dt; if (meterT > 0.08) { meterT = 0; send({ t: 'meter', a: { on: audio.on, level: audio.level, bass: audio.bass, mid: audio.mid, treble: audio.treble, beat: audio.beat }, fps }); }
    if (!readySent) { readySent = true; send({ t: 'ready' }); sendSchema(); if (staged) window.parent.ccReady && window.parent.ccReady(window); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__cc = { P, ctx, set, compose, actions, layers };
}

/* ---------------- interior rooms built from tiles, so the room itself can fly apart ----------------
   opts: { w, d, h, tile, floor:[colA,colB] | fn(ix,iz), wall:'#hex' | fn(side,x,y), wainscot:{h, color},
           ceil:'#hex', ceilTile:[a,b], lights:{rows, cols, len}, openings:[{side:'front'|'back'|'left'|'right', a, b, y0, y1}] }   */
export function addRoom(ctx, o) {
  const { w, d, h } = o, out = {};
  const box = new THREE.BoxGeometry(1, 1, 1);
  const tile = o.tile ?? 0.5, nx = Math.round(w / tile), nz = Math.round(d / tile), col = new THREE.Color();
  /* floor */
  {
    const items = [];
    for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) items.push([-w / 2 + (ix + 0.5) * w / nx, -d / 2 + (iz + 0.5) * d / nz, ix, iz]);
    const m = new THREE.InstancedMesh(box, mat('#ffffff', { roughness: o.floorRough ?? 0.35 }), items.length);
    items.forEach(([, , ix, iz], i) => m.setColorAt(i, col.set(typeof o.floor === 'function' ? o.floor(ix, iz) : o.floor[(ix + iz) % 2])));
    const dim = new THREE.Vector3(w / nx - 0.004, 0.03, d / nz - 0.004);
    out.floor = ctx.layer({ id: 'floor', name: o.floorName || 'Floor tiles', mesh: m, size: tile, dims: items.map(() => dim), shadow: false,
      home: (i, t, p) => p.p.set(items[i][0], -0.015, items[i][1]) });
  }
  /* walls: four sides of panels, front face (+Z) looking into the room */
  {
    const items = [], wt = o.wallTile ?? 1, sides = [['back', w, 0, -d / 2, 0], ['front', w, 0, d / 2, Math.PI], ['left', d, -w / 2, 0, Math.PI / 2], ['right', d, w / 2, 0, -Math.PI / 2]];
    const ny = Math.round(h / wt);
    for (const [side, len, cx, cz, ry] of sides) {
      const n = Math.round(len / wt);
      for (let k = 0; k < n; k++) for (let j = 0; j < ny; j++) {
        const a = -len / 2 + (k + 0.5) * len / n, y = (j + 0.5) * h / ny;
        if ((o.openings || []).some(q => q.side === side && a > q.a && a < q.b && y > q.y0 && y < q.y1)) continue;
        const along = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
        items.push({ p: new THREE.Vector3(cx, y, cz).addScaledVector(along, a), ry, side, a, y, dx: len / n, dy: h / ny });
      }
    }
    const m = new THREE.InstancedMesh(box, mat('#ffffff', { roughness: 0.8 }), items.length);
    items.forEach((it, i) => m.setColorAt(i, col.set(typeof o.wall === 'function' ? o.wall(it.side, it.a, it.y) : o.wall)));
    const q = new THREE.Quaternion();
    out.walls = ctx.layer({ id: 'walls', name: o.wallName || 'Walls', mesh: m, size: wt, shadow: false,
      dims: items.map(it => new THREE.Vector3(it.dx - 0.01, it.dy - 0.01, 0.06)),
      home: (i, t, p) => { const it = items[i]; p.p.copy(it.p); p.q.copy(q.setFromAxisAngle(UP, it.ry)); } });
  }
  /* ceiling */
  {
    const [ta, tb] = o.ceilTile || [1.2, 0.6], cx = Math.round(w / ta), cz = Math.round(d / tb), items = [];
    for (let i = 0; i < cx; i++) for (let j = 0; j < cz; j++) items.push([-w / 2 + (i + 0.5) * w / cx, -d / 2 + (j + 0.5) * d / cz]);
    const m = new THREE.InstancedMesh(box, mat('#ffffff', { roughness: 0.9 }), items.length);
    items.forEach((_, i) => m.setColorAt(i, col.set(o.ceil || '#e9e6dc').multiplyScalar(0.94 + hash(i, 3) * 0.08)));
    const dim = new THREE.Vector3(w / cx - 0.03, 0.03, d / cz - 0.03), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    out.ceiling = ctx.layer({ id: 'ceiling', name: 'Ceiling tiles', mesh: m, size: ta, dims: items.map(() => dim), shadow: false,
      home: (i, t, p) => { p.p.set(items[i][0], h, items[i][1]); p.q.copy(q); } });
  }
  /* fluorescent lights */
  if (o.lights) {
    const { rows, cols, len = 1.2 } = o.lights, items = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) items.push([-w / 2 + (i + 0.5) * w / cols, -d / 2 + (j + 0.5) * d / rows]);
    const g = build([{ g: G.box(len, 0.06, 0.32), c: '#d9d9d4' }, { g: G.box(len - 0.06, 0.02, 0.26), p: [0, -0.035, 0], c: '#ffffff' }]);
    const lm = vmat({ emissive: '#fff8ec', emissiveIntensity: 2.2, roughness: 0.4 });
    const m = new THREE.InstancedMesh(g, lm, items.length);
    out.lightMat = lm;
    out.lights = ctx.layer({ id: 'lights', name: 'Fluorescent lights', mesh: m, size: len, shadow: false,
      home: (i, t, p) => p.p.set(items[i][0], h - 0.05, items[i][1]) });
  }
  return out;
}
