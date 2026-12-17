// basketball court: wooden planks, painted lines, hoops and basketballs (NBA dimensions, metres)
import { THREE, G, mat, rng, hash, clamp, canvasTex, UP } from '../dome.js';

const HL = 28.65 / 2, HW = 15.24 / 2, FX = HL + 1.8, FZ = HW + 1.6, T = 0.04;
const STAINS = { Maple: '#ebbd86', Honey: '#d8964e', Walnut: '#7b4a2b', Whitewash: '#efe7dc', Ebony: '#2e2622', Ice: '#bcd6ee', Spectrum: null };
const PALETTES = {
  Neon: ['#ff2bd6', '#00f0ff', '#7dff3a', '#ffe600', '#ff6a00', '#ff6a00', '#8a5cff', '#8a5cff', '#00ffa3', '#00ffa3', '#ff3b5c', '#ff3b5c', '#ffffff'],
  Classic: Array(13).fill('#ffffff'),
  Rainbow: Array.from({ length: 13 }, (_, i) => '#' + new THREE.Color().setHSL(i / 13, 0.85, 0.55).getHexString()),
  Pastel: Array.from({ length: 13 }, (_, i) => '#' + new THREE.Color().setHSL(i / 13, 0.6, 0.8).getHexString()),
  Sunset: Array.from({ length: 13 }, (_, i) => { const a = new THREE.Color('#ff4e50'), b = new THREE.Color('#f9d423'), c = new THREE.Color('#7b2ff7'); const k = i / 12; return '#' + (k < .5 ? a.lerp(b, k * 2) : b.lerp(c, k * 2 - 1)).getHexString(); }),
  Mono: Array(13).fill('#00e5ff'),
};
const PIV = new THREE.Vector3(0, 2.9, 0.25), RIM = new THREE.Vector3(0, 3.05, 0.15 + 0.2286), BR = 0.12;
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

let planks, plankMesh, LG = [], lineU = { uTime: { value: 0 }, uAmp: { value: 0 } }, baskets = [], BM, ballDim, rims = [], wWave = 0;

function woodTexture() {
  return canvasTex(1024, 128, (g, w, h) => {
    const img = g.createImageData(w, h), d = img.data, r = rng(3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h, warp = Math.sin(u * 6.28 * 2 + Math.sin(v * 3.1) * 1.5) * 0.35 + Math.sin(u * 6.28 * 7 + v * 2) * 0.06;
      const val = 0.8 + 0.07 * Math.sin((v * 3 + warp) * Math.PI * 2) + 0.035 * Math.sin((v * 34 + warp * 4 + Math.sin(u * 40) * 0.15) * Math.PI) + (r() - 0.5) * 0.05;
      const i = (y * w + x) * 4; d[i] = val * 255; d[i + 1] = val * 246; d[i + 2] = val * 234; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { repeat: true });
}
function ballTexture() {
  return canvasTex(1024, 512, (g, w, h) => {
    const img = g.createImageData(w, h), d = img.data, r = rng(9);
    for (let y = 0; y < h; y++) { const lat = (0.5 - (y + .5) / h) * Math.PI;
      for (let x = 0; x < w; x++) { const lon = (x + .5) / w * Math.PI * 2, px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
        const seam = Math.min(Math.abs(px), Math.abs(pz), Math.abs(Math.abs(py) - 0.6 - 0.28 * (px * px - pz * pz))), e = 1 - clamp((seam - 0.012) / 0.01, 0, 1), n = 0.9 + r() * 0.16, i = (y * w + x) * 4;
        d[i] = 214 * n * (1 - e) + 24 * e; d[i + 1] = 98 * n * (1 - e) + 16 * e; d[i + 2] = 34 * n * (1 - e) + 12 * e; d[i + 3] = 255; } }
    g.putImageData(img, 0, 0);
  });
}
function arc(cx, cz, r, a0, a1, n, fn) { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push(fn ? fn(a) : [cx + r * Math.cos(a), cz + r * Math.sin(a)]); } return p; }
function courtGroups() {
  const Gs = [], circ = (cx, cz, r, n) => { const p = arc(cx, cz, r, 0, Math.PI * 2, n); p.pop(); return p; };
  Gs.push({ name: 'Boundary', paths: [{ pts: [[-HL, -HW], [HL, -HW], [HL, HW], [-HL, HW]], closed: true }] });
  Gs.push({ name: 'Midcourt', paths: [{ pts: [[0, -HW], [0, HW]] }] });
  Gs.push({ name: 'Center circle', paths: [{ pts: circ(0, 0, 1.83, 72), closed: true }] });
  Gs.push({ name: 'Center dot', paths: [{ pts: circ(0, 0, 0.61, 40), closed: true }] });
  const tp3 = [], key = [], ft = [], ra = [], marks = [];
  for (const s of [-1, 1]) {
    const bx = s * (HL - 1.6), zc = HW - 0.91, al = Math.asin(zc / 7.24), ftx = s * (HL - 5.79);
    tp3.push({ pts: [[s * HL, zc], ...arc(0, 0, 0, al, -al, 60, a => [bx - s * 7.24 * Math.cos(a), 7.24 * Math.sin(a)]), [s * HL, -zc]] });
    key.push({ pts: [[s * HL, -2.44], [ftx, -2.44], [ftx, 2.44], [s * HL, 2.44]], closed: true });
    ft.push({ pts: circ(ftx, 0, 1.83, 60), closed: true });
    ra.push({ pts: arc(0, 0, 0, -Math.PI / 2, Math.PI / 2, 30, a => [bx - s * 1.22 * Math.cos(a), 1.22 * Math.sin(a)]) });
    for (const d of [2.13, 3.05, 3.96, 4.88]) for (const z of [-1, 1]) marks.push({ pts: [[s * (HL - d), z * 2.44], [s * (HL - d), z * 2.64]] });
    for (const z of [-1, 1]) marks.push({ pts: [[s * (HL - 8.53), z * HW], [s * (HL - 8.53), z * (HW - 0.91)]] });
    marks.push({ pts: [[s * (HL - 1.22), -0.915], [s * (HL - 1.22), 0.915]] });
  }
  Gs.push({ name: '3-pt west', paths: [tp3[0]] }, { name: '3-pt east', paths: [tp3[1]] }, { name: 'Key west', paths: [key[0]] }, { name: 'Key east', paths: [key[1]] },
    { name: 'Free-throw west', paths: [ft[0]] }, { name: 'Free-throw east', paths: [ft[1]] }, { name: 'Restricted west', paths: [ra[0]] }, { name: 'Restricted east', paths: [ra[1]] }, { name: 'Hash marks', paths: marks });
  return Gs;
}
function ribbonGeo(paths, w, c) {
  const pos = [], idx = [], y = 0.004;
  for (const { pts, closed } of paths) {
    const n = pts.length, base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const p = pts[i], pr = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], nx = pts[closed ? (i + 1) % n : Math.min(i + 1, n - 1)];
      let d1x = p[0] - pr[0], d1z = p[1] - pr[1], d2x = nx[0] - p[0], d2z = nx[1] - p[1], l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
      if (l1 < 1e-6) { d1x = d2x; d1z = d2z; l1 = l2; } if (l2 < 1e-6) { d2x = d1x; d2z = d1z; l2 = l1; }
      d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
      let mx = -(d1z + d2z), mz = d1x + d2x; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
      const k = (w / 2) / Math.max(0.35, mx * -d1z + mz * d1x);
      pos.push(p[0] + mx * k - c.x, y, p[1] + mz * k - c.z, p[0] - mx * k - c.x, y, p[1] - mz * k - c.z);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = base + i * 2, b = base + ((i + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
  return g;
}
function tubeGeo(paths, r, c) {
  const geos = paths.map(({ pts, closed }) => {
    const cp = new THREE.CurvePath(), V = pts.map(p => new THREE.Vector3(p[0] - c.x, r + 0.002, p[1] - c.z));
    const n = closed ? V.length : V.length - 1; let len = 0;
    for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % V.length]; cp.add(new THREE.LineCurve3(a, b)); len += a.distanceTo(b); }
    return new THREE.TubeGeometry(cp, Math.max(8, Math.ceil(len * 10)), r, 8, closed);
  });
  return geos;
}
function lineMat(color, P, c) {
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: P.glow, roughness: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = lineU.uTime; sh.uniforms.uAmp = lineU.uAmp; sh.uniforms.uOff = { value: c };
    sh.vertexShader = 'uniform float uTime; uniform float uAmp; uniform vec3 uOff;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 w = transformed + uOff; float rr = length(w.xz); transformed.y += uAmp*(1.2+0.6*sin(0.55*rr-1.6*uTime)+0.4*sin(0.3*w.x+0.45*w.z+1.1*uTime)); }`);
  };
  return m;
}
function buildLines(P) {
  for (const g of LG) {
    g.obj.children.slice().forEach(m => { g.obj.remove(m); m.geometry.dispose(); });
    const geos = P.lineStyle === 'Tube' ? tubeGeo(g.paths, P.lineWidth * 0.6, g.c) : [ribbonGeo(g.paths, P.lineWidth, g.c)];
    geos.forEach(geo => { const m = new THREE.Mesh(geo, g.mat); m.castShadow = P.lineStyle === 'Tube'; m.frustumCulled = false; g.obj.add(m); });
  }
}
function setPalette(P) { const pal = PALETTES[P.palette]; if (!pal) return; LG.forEach((g, i) => { g.mat.color.set(pal[i]); g.mat.emissive.set(pal[i]); }); }
function colorPlanks(P) {
  const c = new THREE.Color(), base = new THREE.Color(STAINS[P.stain] || '#ffffff');
  planks.forEach((it, i) => {
    if (P.stain === 'Spectrum') c.setHSL(((it.x / (2 * FX) + 0.5) * 0.8 + it.row * 0.004) % 1, 0.75, 0.55); else c.copy(base);
    plankMesh.setColorAt(i, c.multiplyScalar(1 + (it.v - 0.5) * 2 * P.variation));
  });
  plankMesh.instanceColor.needsUpdate = true;
}
function makeBasket() {
  const outer = new THREE.Group(), inner = new THREE.Group(), support = new THREE.Group(), boxGeo = G.box(1, 1, 1);
  const box = (w, h, d, m, x, y, z, parent = inner, shadow = true) => { const b = new THREE.Mesh(boxGeo, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = shadow; parent.add(b); return b; };
  box(1.83, 1.07, 0.025, BM.glass, 0, 3.435, 0, inner, false);
  const t = 0.05;
  box(1.83, t, 0.045, BM.frame, 0, 3.97 - t / 2, 0); box(1.83, t, 0.045, BM.frame, 0, 2.9 + t / 2, 0);
  box(t, 1.07, 0.045, BM.frame, -0.915 + t / 2, 3.435, 0); box(t, 1.07, 0.045, BM.frame, 0.915 - t / 2, 3.435, 0);
  box(0.59, 0.04, 0.03, BM.frame, 0, 3.5, 0.01); box(0.59, 0.04, 0.03, BM.frame, 0, 3.05, 0.01);
  box(0.04, 0.45, 0.03, BM.frame, -0.295, 3.275, 0.01); box(0.04, 0.45, 0.03, BM.frame, 0.295, 3.275, 0.01);
  const rim = new THREE.Mesh(G.tor(0.2286, 0.013, 8, 40), BM.rim); rim.rotation.x = Math.PI / 2; rim.position.copy(RIM); rim.castShadow = true; inner.add(rim);
  box(0.18, 0.05, 0.17, BM.rim, 0, 3.035, 0.08);
  inner.add(new THREE.LineSegments(BM.netGeo, BM.net));
  box(1.3, 0.8, 1.5, BM.pole, 0, 0.4, -2.05, support);
  const pole = new THREE.Mesh(G.cyl(0.09, 0.11, 3), BM.pole); pole.position.set(0, 2.3, -1.9); pole.castShadow = true; support.add(pole);
  box(0.14, 0.14, 1.9, BM.pole, 0, 3.8, -0.95, support);
  const br = box(0.1, 0.1, 1.9, BM.pole, 0, 3.3, -1.0, support); br.rotation.x = -Math.atan2(0.6, 1.8);
  inner.add(support); inner.position.copy(PIV).negate(); outer.add(inner); outer.userData.support = support;
  return outer;
}

export default {
  id: 'court', title: 'basketball court', radius: 14, height: 7,
  cams: {
    'Overhead dome': { camX: 0, camY: 9, camZ: 0, tilt: 180, yaw: 0, fov: 180 },
    'Courtside, looking up': { camX: 0, camY: 1.2, camZ: 0, tilt: 0, yaw: 0, fov: 180 },
    'Tiny planet': { camX: 0, camY: 1.7, camZ: 0, tilt: 180, yaw: 0, fov: 300 },
    'Free-throw line': { camX: -8.5, camY: 1.9, camZ: 0, tilt: 70, yaw: 90, fov: 200 },
    'Under the hoop': { camX: -12.7, camY: 0.6, camZ: 0, tilt: 30, yaw: 90, fov: 210 },
  },
  defaults: { bg: '#0a0c14', autoSpin: 3, transition: 2.2, stain: 'Maple', variation: 0.25, plankGap: 0.06, palette: 'Neon', lineStyle: 'Paint', lineWidth: 0.08, glow: 0.7,
    rimColor: '#ff5a1f', frameColor: '#f4f4f4', poleColor: '#1d2230', ballSize: 1, nets: true, lineBeat: 1, react_balls: 'Bass', orbitRadius: 10 },
  looks: {
    'Classic court': { mode_planks: 'Home', mode_lines: 'Home', mode_baskets: 'Home', mode_balls: 'Home', palette: 'Classic', bg: '#0a0c14' },
    'Zero gravity': { mode_planks: 'Float', mode_lines: 'Float', mode_baskets: 'Float', mode_balls: 'Float', palette: 'Neon', bg: '#05060c' },
    'Gyroscope': { mode_planks: 'Levitate', mode_lines: 'Gyroscope', mode_baskets: 'Orbit', mode_balls: 'Orbit', palette: 'Rainbow', bg: '#0c0616' },
    'Tornado': { mode_planks: 'Vortex', mode_lines: 'Explode', mode_baskets: 'Helix', mode_balls: 'Galaxy', palette: 'Sunset', bg: '#100806' },
    'Swell': { mode_planks: 'Wave', mode_lines: 'Home', mode_baskets: 'Ring', mode_balls: 'Shots', palette: 'Neon', bg: '#03111a' },
    'Arena of lines': { mode_planks: 'Conveyor', mode_lines: 'Standing', mode_baskets: 'Ring', mode_balls: 'Fountain', palette: 'Pastel', bg: '#0a0a0a' },
    'Dome of balls': { mode_planks: 'Home', mode_lines: 'Lifted', mode_baskets: 'Dome', mode_balls: 'Dome', palette: 'Neon', bg: '#05060c' },
  },
  soundControls: [{ k: 'lineBeat', label: 'Beat lights the court lines', min: 0, max: 4, step: 0.01 }],
  controls: [
    { group: 'Wood floor', items: [
      { k: 'stain', label: 'Stain', options: Object.keys(STAINS), change: (v, o, c) => colorPlanks(c.P) },
      { k: 'variation', label: 'Board variation', min: 0, max: 0.6, step: 0.01, change: (v, o, c) => colorPlanks(c.P) },
      { k: 'plankGap', label: 'Gap', min: 0, max: 0.6, step: 0.01 }] },
    { group: 'Court lines', items: [
      { k: 'lineStyle', label: 'Style', options: ['Paint', 'Tube'], change: (v, o, c) => buildLines(c.P) },
      { k: 'lineWidth', label: 'Width (m)', min: 0.02, max: 0.4, step: 0.005, change: (v, o, c) => buildLines(c.P) },
      { k: 'glow', label: 'Glow', min: 0, max: 4, step: 0.01 },
      { k: 'palette', label: 'Palette', options: [...Object.keys(PALETTES), 'Custom'], change: (v, o, c) => setPalette(c.P) }] },
    { group: 'Hoops & balls', items: [
      { k: 'nets', label: 'Nets' },
      { k: 'rimColor', label: 'Rim', change: v => { BM.rim.color.set(v); BM.rim.emissive.set(v); } },
      { k: 'frameColor', label: 'Backboard frame', change: v => BM.frame.color.set(v) },
      { k: 'poleColor', label: 'Stanchion', change: v => BM.pole.color.set(v) },
      { k: 'ballSize', label: 'Ball size ×', min: 0.3, max: 6, step: 0.01, change: v => ballDim.setScalar(v) }] },
  ],
  setup(ctx) {
    const { P } = ctx;
    /* planks */
    const r = rng(7), w = 0.22, rows = Math.ceil(2 * FZ / w); planks = [];
    for (let row = 0; row < rows; row++) {
      const z = -FZ + (row + 0.5) * w; let x = -FX - r() * 1.8;
      while (x < FX) { const len = 0.9 + r() * 1.6, x0 = Math.max(x, -FX), x1 = Math.min(x + len, FX); if (x1 - x0 > 0.15) planks.push({ x: (x0 + x1) / 2, z, len: x1 - x0, row, a: r(), b: r(), c: r(), d: r(), v: r() }); x += len; }
    }
    const plankMat = mat('#ffffff', { map: woodTexture(), roughness: 0.32 });
    plankMat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_MAP
        vMapUv = vec2(vMapUv.x*0.55 + fract(float(gl_InstanceID)*0.3713), vMapUv.y*0.4 + fract(float(gl_InstanceID)*0.6180));
      #endif`); };
    plankMesh = new THREE.InstancedMesh(G.box(1, 1, 1), plankMat, planks.length);
    const dims = planks.map(it => new THREE.Vector3(it.len - 0.012, T, w * (1 - P.plankGap)));
    colorPlanks(P);
    const span = 2 * FX;
    ctx.layer({ id: 'planks', name: 'Wood floor', mesh: plankMesh, size: 1.2, dims,
      home: (i, t, o) => o.p.set(planks[i].x, -T / 2, planks[i].z),
      modes: {
        Conveyor: (i, t, o) => { const it = planks[i], sp = (it.row % 2 ? 1 : -1) * (0.5 + hash(it.row, 1) * 1.3), xx = ((it.x + sp * t + FX) % span + span) % span - FX; o.s = clamp((FX - Math.abs(xx)) / 0.7, 0, 1); o.p.set(xx, -T / 2, it.z); },
        Levitate: (i, t, o) => { const it = planks[i]; o.p.set(it.x * 1.12, 0.4 + it.a * 2.4 + 0.35 * Math.sin(t * (0.6 + it.b) + it.c * 6.28), it.z * 1.3); o.q.setFromEuler(_e.set(0.28 * Math.sin(t * 0.7 + it.d * 6), 0, 0.22 * Math.cos(t * 0.5 + it.a * 6))); },
      } });
    ctx.plankDims = dims;
    /* lines */
    LG = courtGroups();
    const pal = PALETTES[P.palette] || PALETTES.Neon;
    LG.forEach((g, i) => {
      let sx = 0, sz = 0, k = 0; g.paths.forEach(p => p.pts.forEach(q => { sx += q[0]; sz += q[1]; k++; }));
      g.c = new THREE.Vector3(sx / k, 0, sz / k); let ext = 0; g.paths.forEach(p => p.pts.forEach(q => { ext = Math.max(ext, Math.hypot(q[0] - g.c.x, q[1] - g.c.z)); })); g.ext = ext;
      g.obj = new THREE.Group(); g.mat = lineMat(pal[i], P, g.c);
    });
    buildLines(P);
    const n = LG.length;
    ctx.layer({ id: 'lines', name: 'Court lines', objects: LG.map(g => g.obj), size: 3, shadow: false,
      home: (i, t, o) => o.p.copy(LG[i].c),
      modes: {
        Lifted: (i, t, o) => o.p.copy(LG[i].c).setY(0.8 + i * 0.55 + 0.12 * Math.sin(t * 0.8 + i)),
        Gyroscope: (i, t, o) => { o.q.setFromEuler(_e.set((i / n) * Math.PI, i * 0.7, 0)).multiply(_q.setFromAxisAngle(UP, t * (0.15 + (i % 4) * 0.07) * (i % 2 ? 1 : -1))); o.p.copy(LG[i].c).applyQuaternion(o.q).add(_v.set(0, 6, 0)); },
        Standing: (i, t, o) => { const th = i / n * Math.PI * 2 + t * 0.05; o.s = Math.min(1, 5 / LG[i].ext); o.q.setFromAxisAngle(UP, Math.atan2(-Math.cos(th), -Math.sin(th))).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -Math.PI / 2)); o.p.set(15 * Math.cos(th), 5.5, 15 * Math.sin(th)); },
      } });
    /* baskets */
    BM = {
      glass: new THREE.MeshStandardMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }),
      frame: mat(P.frameColor, { roughness: 0.4 }), rim: mat(P.rimColor, { roughness: 0.35, metalness: 0.5, emissive: P.rimColor, emissiveIntensity: 0.15 }),
      pole: mat(P.poleColor, { roughness: 0.5, metalness: 0.3 }), net: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    };
    BM.netGeo = (() => { const nn = 14, rr = 5, v = [], node = (i, j) => { const k = j / rr, rad = 0.2286 * (1 - k) + 0.13 * k, a = (i + (j % 2) * 0.5) / nn * Math.PI * 2; return [Math.cos(a) * rad, 3.05 - k * 0.42, RIM.z + Math.sin(a) * rad]; };
      for (let j = 0; j < rr; j++) for (let i = 0; i < nn; i++) { const a = node(i, j); v.push(...a, ...node(i, j + 1), ...a, ...(j % 2 ? node(i + 1, j + 1) : node(i - 1, j + 1))); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; })();
    baskets = Array.from({ length: 24 }, makeBasket);
    ctx.layer({ id: 'baskets', name: 'Hoops', objects: baskets, size: 4, count: 8,
      home: (i, t, o) => { const sd = i % 2 ? 1 : -1; o.q.setFromAxisAngle(UP, sd > 0 ? -Math.PI / 2 : Math.PI / 2); o.p.copy(PIV).applyQuaternion(o.q).add(_v.set(sd * (HL - 1.22), 0, 0)); if (i > 1) o.s = 0; } });
    /* balls */
    ballDim = new THREE.Vector3().setScalar(P.ballSize);
    const balls = new THREE.InstancedMesh(G.sph(BR, 32, 16), mat('#ffffff', { map: ballTexture(), roughness: 0.7 }), 600);
    const g = 9.8, tri = (x, m) => { const p = 4 * m, y = ((x + m) % p + p) % p; return y < 2 * m ? y - m : 3 * m - y; };
    const L = ctx.layer({ id: 'balls', name: 'Basketballs', mesh: balls, size: 0.5, count: 30, dims: Array(600).fill(ballDim), seed: 55,
      home: (i, t, o) => { const q = L.recs[i], vx = Math.cos(q.c * 6.283) * 0.7 * (0.3 + q.d), vz = Math.sin(q.c * 6.283) * 0.7 * (0.3 + q.d), h = 0.8 + q.e * 2.6, Tp = 2 * Math.sqrt(2 * h / g), tau = ((t + q.a * Tp) % Tp + Tp) % Tp, vy = g * Tp / 2;
        o.p.set(tri((q.a - .5) * 2 * (HL - 1) + vx * t, HL - 0.6), BR * P.ballSize + vy * tau - 0.5 * g * tau * tau, tri((q.b - .5) * 2 * (HW - 1) + vz * t, HW - 0.6));
        o.q.setFromAxisAngle(_v.set(vz, 0, -vx).normalize(), t * Math.hypot(vx, vz) / BR); },
      modes: {
        Shots: (i, t, o) => { const q = L.recs[i], rim = rims.length ? rims[i % rims.length] : _v.set(0, 3, 0), per = 1.4 + 0.8 * q.a, ph = t / per + q.b, k = Math.floor(ph), f = ph - k;
          const ang = hash(k, i) * 6.283, dist = 3 + 6 * hash(i, k + 3), H = 1.5 + 2 * hash(k + 7, i);
          if (f < 0.8) { const s = f / 0.8; o.p.set(rim.x + Math.cos(ang) * dist, rim.y - 2.2, rim.z + Math.sin(ang) * dist).lerp(_v.copy(rim).setY(rim.y + 0.15), s); o.p.y += H * 4 * s * (1 - s); o.s = clamp(s / 0.05, 0, 1); }
          else { const s = (f - 0.8) / 0.2; o.p.copy(rim); o.p.y += 0.15 - 2.6 * s * s; o.s = s > 0.6 ? 1 - (s - 0.6) / 0.4 : 1; }
          o.q.setFromAxisAngle(q.axis, t * 8 + q.c * 6); },
      } });
    ctx.P.nets ??= true;
  },
  onParam(k, v, ctx) { if (k === 'palette') setPalette(ctx.P); },
  shuffleColors(ctx) {
    const P = ctx.P, R = Math.random;
    if (R() < 0.45) { P.palette = Object.keys(PALETTES)[Math.floor(R() * 6)]; setPalette(P); }
    else { const h0 = R(), sp = [0.03, 0.08, 0.17, 0.33, 0.5, 1 / 13][Math.floor(R() * 6)], c = new THREE.Color(); LG.forEach((g, i) => { c.setHSL((h0 + i * sp) % 1, 0.6 + R() * 0.4, 0.45 + R() * 0.25); g.mat.color.copy(c); g.mat.emissive.copy(c); }); P.palette = 'Custom'; }
    P.glow = 0.3 + R() * 2; P.rimColor = '#' + new THREE.Color().setHSL(R(), 0.85, 0.55).getHexString(); BM.rim.color.set(P.rimColor); BM.rim.emissive.set(P.rimColor);
  },
  update(ctx, t, dt, A) {
    const P = ctx.P;
    for (const d of ctx.plankDims) d.z = 0.22 * (1 - P.plankGap);
    const glow = P.glow * (1 + P.lineBeat * A.beat * (A.on ? 1 : 0)); LG.forEach(g => g.mat.emissiveIntensity = glow);
    BM.net.visible = P.nets;
    const home = P.mode_baskets === 'Home';
    rims.length = 0;
    baskets.forEach(b => { b.userData.support.visible = home; if (b.visible && b.scale.x > 0.5) rims.push(_v.copy(RIM).sub(PIV).multiplyScalar(b.scale.x).applyQuaternion(b.quaternion).add(b.position).clone()); });
    const k = 1 - Math.exp(-dt * 3); wWave += ((P.mode_planks === 'Wave' ? 1 : 0) - wWave) * k;
    lineU.uTime.value = t; lineU.uAmp.value = ctx.H * 0.09 * wWave * (P.mode_lines === 'Home' ? 1 : 0);
  },
};
