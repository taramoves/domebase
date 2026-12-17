// BAnQ: a reading hall after the Grande Bibliothèque on boulevard De Maisonneuve: a long hall wrapped in
// pale green glass louvres, the collection held in a volume of yellow-birch slats, long birch tables with
// lamps, low stacks of books, a stair climbing along the glass, light from above, loose pages.
import { THREE, G, mat, vmat, build, rng, clamp, UP } from '../dome.js';

const HX = 15, HZ = 9, HT = 9;
const _e = new THREE.Euler();
const qY = a => new THREE.Quaternion().setFromAxisAngle(UP, a);
const BOOKS = {
  Classic: ['#6b1f1f', '#1f3d2b', '#2a2f4f', '#7a5a2a', '#4a2a1a', '#8a7a5a', '#3a1a2a', '#c9b48a'],
  BAnQ: ['#a8d5c2', '#5f9e86', '#e0c48c', '#f2efe6', '#2f5d50', '#c99a5b', '#dfe8e3', '#7fb8a4'],
  Paper: ['#f4efe2', '#e9e1cc', '#d9cfb4', '#ffffff', '#cfc6ad', '#efe9dc', '#bdb39a', '#f7f3ea'],
  Bauhaus: ['#d7261e', '#1f4fbf', '#ffd21f', '#111111', '#f4f4f4', '#d7261e', '#1f4fbf', '#ffd21f'],
  Neon: ['#ff2bd6', '#00f0ff', '#7dff3a', '#ffe600', '#ff6a00', '#8a5cff', '#00ffa3', '#ff3b5c'],
  Pastel: ['#f7c6d0', '#c6e2f7', '#d0f7c6', '#f7efc6', '#e0c6f7', '#c6f7ef', '#f7d9c6', '#d9d9f7'],
};
let bookMesh, lampMat, books = [], skyMat;
function colorBooks(P) { const pal = BOOKS[P.bookPalette] || BOOKS.Classic, c = new THREE.Color(); books.forEach((b, i) => bookMesh.setColorAt(i, c.set(pal[b.c % pal.length]).multiplyScalar(0.85 + b.v * 0.3))); bookMesh.instanceColor.needsUpdate = true; }

export default {
  id: 'banq', title: 'BAnQ', radius: 13, height: 7,
  cams: {
    'Along the tables': { camX: -12.5, camY: 1.4, camZ: 2.4, tilt: 80, yaw: 90, fov: 210 },
    'Reading room': { camX: 0, camY: 1.5, camZ: 1.4, tilt: 0, yaw: 0, fov: 190 },
    'On the stair': { camX: 6, camY: 4.2, camZ: -8.2, tilt: 70, yaw: 0, fov: 210 },
    'Between the stacks': { camX: 0, camY: 1.3, camZ: 5.2, tilt: 0, yaw: 0, fov: 200 },
    'Under the skylights': { camX: 0, camY: 8.2, camZ: 0, tilt: 180, yaw: 0, fov: 200 },
    'Tiny planet': { camX: 0, camY: 1.7, camZ: 1, tilt: 180, yaw: 0, fov: 300 },
  },
  defaults: { bg: '#0b0d0c', exposure: 1.05, shadows: true, env: 0.45, transition: 2.6, orbitRadius: 6, flySpeed: 4,
    bookPalette: 'Classic', lampGlow: 1.6, glassTint: '#a9dcc6', daylight: 1, react_pages: 'Mid', react_books: 'Off', react_louvres: 'Treble', amt_louvres: 0.3, beatLamps: 1.2 },
  looks: {
    'Quiet hall': Object.fromEntries(['floor', 'louvres', 'birch', 'stacks', 'books', 'tables', 'chairs', 'stair', 'skylights', 'pages'].map(k => ['mode_' + k, 'Home'])),
    'Falling pages': { mode_pages: 'Home', mode_books: 'Home', bookPalette: 'Paper' },
    'Babel': { mode_books: 'Tower', mode_birch: 'Helix', mode_pages: 'Vortex', mode_stair: 'Helix', bookPalette: 'Paper' },
    'Weightless': { mode_books: 'Float', mode_stacks: 'Float', mode_tables: 'Float', mode_chairs: 'Float', mode_pages: 'Swarm', mode_stair: 'Explode', bookPalette: 'BAnQ' },
    'Book storm': { mode_books: 'Vortex', mode_pages: 'Vortex', mode_louvres: 'Orbit', mode_birch: 'Vortex', bookPalette: 'Neon', bg: '#0c0616' },
    'Glass dome': { mode_louvres: 'Dome', mode_birch: 'Ring', mode_books: 'Galaxy', mode_pages: 'Rain', bookPalette: 'BAnQ' },
    'Murmuration': { mode_books: 'Swarm', mode_pages: 'Swarm', mode_floor: 'Wave', bookPalette: 'Pastel' },
  },
  soundControls: [{ k: 'beatLamps', label: 'Beats brighten the lamps', min: 0, max: 4, step: 0.01 }],
  controls: [{ group: 'Hall', items: [
    { k: 'bookPalette', label: 'Book colours', options: Object.keys(BOOKS), change: (v, o, c) => colorBooks(c.P) },
    { k: 'lampGlow', label: 'Table lamps', min: 0, max: 5, step: 0.01 },
    { k: 'glassTint', label: 'Glass louvres', change: v => { const m = window.__banqGlass; if (m) { m.color.set(v); m.emissive.set(v); } } },
    { k: 'daylight', label: 'Daylight from the skylights', min: 0, max: 3, step: 0.01 }] }],
  setup(ctx) {
    const r = rng(23), col = new THREE.Color();
    /* polished concrete floor in big tiles */
    const FT = 1.5, fl = []; for (let i = 0; i < 2 * HX / FT; i++) for (let j = 0; j < 2 * HZ / FT; j++) fl.push([-HX + (i + 0.5) * FT, -HZ + (j + 0.5) * FT]);
    const floor = new THREE.InstancedMesh(G.box(FT - 0.01, 0.05, FT - 0.01), mat('#ffffff', { roughness: 0.25 }), fl.length);
    fl.forEach((_, i) => floor.setColorAt(i, col.set('#a9a7a1').multiplyScalar(0.9 + r() * 0.15)));
    ctx.layer({ id: 'floor', name: 'Concrete floor', mesh: floor, size: FT, shadow: false, home: (i, t, o) => o.p.set(fl[i][0], -0.025, fl[i][1]) });

    /* green glass louvres around the whole hall */
    const glass = new THREE.MeshStandardMaterial({ color: ctx.P.glassTint, emissive: ctx.P.glassTint, emissiveIntensity: 0.35, transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    window.__banqGlass = glass;
    const lv = [];
    for (let x = -HX + 0.25; x < HX; x += 0.5) { lv.push([x, -HZ, 0]); lv.push([x, HZ, Math.PI]); }
    for (let z = -HZ + 0.25; z < HZ; z += 0.5) { lv.push([-HX, z, Math.PI / 2]); lv.push([HX, z, -Math.PI / 2]); }
    const louv = new THREE.InstancedMesh(G.box(0.55, HT - 0.4, 0.02), glass, lv.length);
    louv.renderOrder = 2;
    ctx.layer({ id: 'louvres', name: 'Glass louvres', mesh: louv, size: 1.2, shadow: false, home: (i, t, o) => { const l = lv[i]; o.p.set(l[0], HT / 2 - 0.1, l[1]); o.q.copy(qY(l[2] + 0.6)); } });

    /* the collection, held in a box of yellow-birch slats */
    const bx = [-7, 7], bz = [-7.2, -3.2], bh = [2.6, 8.6], sl = [];
    for (let x = bx[0]; x <= bx[1]; x += 0.17) { sl.push([x, bz[1], 0]); sl.push([x, bz[0], Math.PI]); }
    for (let z = bz[0] + 0.1; z < bz[1]; z += 0.17) { sl.push([bx[0], z, Math.PI / 2]); sl.push([bx[1], z, -Math.PI / 2]); }
    const slat = new THREE.InstancedMesh(G.box(0.07, bh[1] - bh[0], 0.1), mat('#ffffff', { roughness: 0.55 }), sl.length);
    sl.forEach((_, i) => slat.setColorAt(i, col.set('#dcb57e').multiplyScalar(0.85 + r() * 0.25)));
    ctx.layer({ id: 'birch', name: 'Birch slats', mesh: slat, size: 0.6, home: (i, t, o) => { o.p.set(sl[i][0], (bh[0] + bh[1]) / 2, sl[i][1]); o.q.copy(qY(sl[i][2])); } });

    /* low stacks, double-sided, and their books */
    const stackG = build([{ g: G.box(1.8, 0.06, 0.6), p: [0, 0.05, 0], c: '#2b2e33' }, { g: G.box(0.04, 1.45, 0.62), p: [-0.9, 0.72, 0], c: '#e8e6e0' }, { g: G.box(0.04, 1.45, 0.62), p: [0.9, 0.72, 0], c: '#e8e6e0' },
      { g: G.box(1.8, 1.4, 0.02), p: [0, 0.75, 0], c: '#d9b783' }, ...[0.1, 0.45, 0.8, 1.15].map(y => ({ g: G.box(1.76, 0.025, 0.6), p: [0, y, 0], c: '#d9b783' })), { g: G.box(1.84, 0.04, 0.64), p: [0, 1.46, 0], c: '#d9b783' }]);
    const ST = []; for (let row = 0; row < 3; row++) for (let k = 0; k < 5; k++) ST.push([-8 + k * 4, 3.6 + row * 1.6]);
    const stacks = new THREE.InstancedMesh(stackG, vmat({ roughness: 0.5 }), ST.length);
    ctx.layer({ id: 'stacks', name: 'Book stacks', mesh: stacks, size: 1.8, base: true, home: (i, t, o) => o.p.set(ST[i][0], 0, ST[i][1]) });
    const dims = [];
    for (const [sx, sz] of ST) for (const side of [1, -1]) for (const y of [0.1, 0.45, 0.8, 1.15]) {
      let x = sx - 0.86;
      while (x < sx + 0.84) { const w = 0.025 + r() * 0.035, h = 0.2 + r() * 0.1, d = 0.18 + r() * 0.06; if (x + w > sx + 0.86) break;
        books.push({ x: x + w / 2, y: y + 0.0125 + h / 2, z: sz + side * (0.02 + d / 2), lean: r() < 0.05 ? (r() - 0.5) * 0.5 : 0, c: Math.floor(r() * 8), v: r() }); dims.push(new THREE.Vector3(w, h, d)); x += w + 0.002; }
    }
    bookMesh = new THREE.InstancedMesh(G.box(1, 1, 1), mat('#ffffff', { roughness: 0.7 }), books.length);
    colorBooks(ctx.P);
    ctx.layer({ id: 'books', name: 'Books', mesh: bookMesh, size: 0.3, count: books.length, dims, home: (i, t, o) => { const b = books[i]; o.p.set(b.x, b.y, b.z); if (b.lean) o.q.setFromEuler(_e.set(0, 0, b.lean)); } });

    /* long birch tables with lamps, and chairs */
    lampMat = mat('#fff6e0', { emissive: '#ffd9a0', emissiveIntensity: ctx.P.lampGlow });
    const tableG = build([{ g: G.box(4, 0.05, 1.1), p: [0, 0.76, 0], c: '#dcb57e' }, { g: G.box(0.08, 0.74, 0.9), p: [-1.7, 0.37, 0], c: '#2b2e33' }, { g: G.box(0.08, 0.74, 0.9), p: [1.7, 0.37, 0], c: '#2b2e33' },
      { g: G.box(3.4, 0.08, 0.06), p: [0, 0.5, 0], c: '#2b2e33' }, { g: G.box(4, 0.12, 0.04), p: [0, 0.84, 0], c: '#cfa86f' },
      ...[-1.35, 0, 1.35].flatMap(x => [{ g: G.cyl(0.012, 0.012, 0.42), p: [x, 1.0, 0], c: '#2b2e33' }, { g: G.cyl(0.07, 0.07, 0.02), p: [x, 0.79, 0], c: '#2b2e33' }])]);
    const shadeG = build([-1.35, 0, 1.35].map(x => ({ g: G.box(0.5, 0.05, 0.14), p: [x, 1.22, 0], c: '#ffffff' })));
    const TBL = []; for (const z of [-1.6, 0.9]) for (const x of [-9, -3.5, 2, 7.5]) TBL.push([x, z]);
    const tables = TBL.map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(tableG, vmat({ roughness: 0.45 }))); const s = new THREE.Mesh(shadeG, lampMat); s.castShadow = false; g.add(s); return g; });
    ctx.layer({ id: 'tables', name: 'Tables & lamps', objects: tables, size: 4, base: true, home: (i, t, o) => o.p.set(TBL[i][0], 0, TBL[i][1]) });
    const chairG = build([{ g: G.box(0.45, 0.04, 0.44), p: [0, 0.46, 0], c: '#dcb57e' }, { g: G.box(0.45, 0.36, 0.03), p: [0, 0.72, -0.21], r: [-0.1, 0, 0], c: '#dcb57e' },
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ g: G.box(0.025, 0.46, 0.025), p: [a * 0.2, 0.23, b * 0.19], c: '#1f2125' }))]);
    const CH = []; TBL.forEach(([x, z]) => { for (const dx of [-1.35, 0, 1.35]) for (const s of [-1, 1]) CH.push([x + dx + (r() - .5) * 0.15, z + s * 0.85, s > 0 ? Math.PI : 0, (r() - .5) * 0.3]); });
    const chairs = new THREE.InstancedMesh(chairG, vmat({ roughness: 0.5 }), CH.length);
    ctx.layer({ id: 'chairs', name: 'Chairs', mesh: chairs, size: 0.7, base: true, home: (i, t, o) => { const c = CH[i]; o.p.set(c[0], 0, c[1]); o.q.copy(qY(c[2] + c[3])); } });

    /* the stair climbing along the glass, then a landing */
    const SR = []; for (let k = 0; k < 34; k++) SR.push([10.5 - k * 0.3, 0.17 * (k + 1), -HZ + 0.8]);
    for (let k = 0; k < 6; k++) SR.push([0.3 - k * 0.6, 0.17 * 34, -HZ + 0.8]);
    const stair = new THREE.InstancedMesh(G.box(1, 1, 1), mat('#ffffff', { roughness: 0.5 }), SR.length);
    SR.forEach((s, i) => stair.setColorAt(i, col.set(i < 34 ? '#cfa86f' : '#bdbab3')));
    const sd = SR.map((s, i) => i < 34 ? new THREE.Vector3(0.32, 0.05, 1.6) : new THREE.Vector3(0.62, 0.12, 1.6));
    ctx.layer({ id: 'stair', name: 'Stair', mesh: stair, size: 0.8, dims: sd, home: (i, t, o) => o.p.set(SR[i][0], SR[i][1], SR[i][2]) });

    /* skylights */
    skyMat = mat('#ffffff', { emissive: '#eef6ff', emissiveIntensity: 1.2 });
    const SK = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) SK.push([-13.75 + i * 2.5, -6.75 + j * 4.5]);
    const sky = new THREE.InstancedMesh(G.box(2.1, 0.08, 3.4), skyMat, SK.length);
    ctx.layer({ id: 'skylights', name: 'Skylights', mesh: sky, size: 2.5, shadow: false, home: (i, t, o) => o.p.set(SK[i][0], HT, SK[i][1]) });

    /* loose pages drifting down through the hall */
    const pageG = G.plane(0.21, 0.28, 4, 1); { const p = pageG.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.03 * Math.sin((p.getX(i) / 0.21 + 0.5) * Math.PI)); pageG.computeVertexNormals(); }
    const pages = new THREE.InstancedMesh(pageG, mat('#f6f2e8', { side: THREE.DoubleSide, roughness: 0.9, emissive: '#f6f2e8', emissiveIntensity: 0.1 }), 400);
    const PL = ctx.layer({ id: 'pages', name: 'Loose pages', mesh: pages, size: 0.3, count: 180, shadow: false,
      home: (i, t, o) => { const q = PL.recs[i], per = 14 + q.a * 10, f = ((t / per + q.b) % 1 + 1) % 1, rad = 11 * Math.sqrt(q.c), th = q.d * 6.283;
        o.p.set(rad * Math.cos(th) + Math.sin(t * 0.6 + q.e * 6) * 0.8, HT * 0.95 * (1 - f) + 0.02, rad * Math.sin(th) * 0.7 + Math.cos(t * 0.5 + q.a * 6) * 0.6);
        o.q.setFromEuler(_e.set(-Math.PI / 2 + 0.7 * Math.sin(t * 1.3 + q.e * 6) * (1 - f), q.a * 6 + t * 0.3, 0.6 * Math.cos(t * 1.1 + q.c * 6) * (1 - f))); o.s = f > 0.985 ? 0 : 1; },
      modes: { Settled: (i, t, o) => { const q = PL.recs[i], tb = TBL[i % TBL.length]; if (i % 3) { o.p.set(tb[0] + (q.a - 0.5) * 3.6, 0.79 + q.b * 0.01, tb[1] + (q.c - 0.5) * 0.8); } else o.p.set((q.a - 0.5) * 26, 0.005, (q.b - 0.5) * 15); o.q.setFromEuler(_e.set(-Math.PI / 2, q.d * 6, 0)); } } });
  },
  shuffleColors(ctx) { const k = Object.keys(BOOKS); ctx.P.bookPalette = k[Math.floor(Math.random() * k.length)]; colorBooks(ctx.P); ctx.P.lampGlow = 0.5 + Math.random() * 3; },
  update(ctx, t, dt, A) {
    const P = ctx.P;
    lampMat.emissiveIntensity = P.lampGlow * (1 + (A.on ? P.beatLamps * A.beat : 0));
    skyMat.emissiveIntensity = 1.2 * P.daylight; ctx.sun.intensity = 2.4 * P.daylight; ctx.hemi.intensity = 0.5 + 0.3 * P.daylight;
  },
};
