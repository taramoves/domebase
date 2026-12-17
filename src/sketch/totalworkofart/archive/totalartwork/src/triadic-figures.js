// Costume figures, rig and dances lifted verbatim from 'Triadic Ballet performance.html' (makeLib).
// Exported so the film's ballet section uses the same figures as the stage piece (only the mesh
// detail and per-face culling were changed for frame rate).
export
function makeLib(THREE) {
  const PI = Math.PI;
  // film change: curved-surface detail cut, since the printed three-tone shading hides facets
  const DET = 0.55, sg = (n, min = 8) => Math.max(min, Math.round(n * DET));
  // ---------- skeleton (rest pose: arms hanging, character faces +Z, left side = +X) ----------
  const BONES_L = [
    ['Hips', null, [0, 0.95, 0]],
    ['Spine', 'Hips', [0, 0.12, 0]],
    ['Chest', 'Spine', [0, 0.18, 0]],
    ['Neck', 'Chest', [0, 0.2, 0]],
    ['Head', 'Neck', [0, 0.08, 0]],
    ['UpperArm_L', 'Chest', [0.2, 0.15, 0]],
    ['LowerArm_L', 'UpperArm_L', [0, -0.28, 0]],
    ['Hand_L', 'LowerArm_L', [0, -0.26, 0]],
    ['UpperLeg_L', 'Hips', [0.1, -0.05, 0]],
    ['LowerLeg_L', 'UpperLeg_L', [0, -0.42, 0]],
    ['Foot_L', 'LowerLeg_L', [0, -0.42, 0]],
  ];
  const BONES = [];
  for (const b of BONES_L) {
    BONES.push(b);
    if (b[0].endsWith('_L')) BONES.push([b[0].replace('_L', '_R'), b[1] && b[1].replace('_L', '_R'), [-b[2][0], b[2][1], b[2][2]]]);
  }

  // ---------- palette ----------
  const C = { Y: '#f2c230', O: '#e8902a', R: '#c63a2f', B: '#2a4c9c', W: '#efece3', K: '#1b1b1d', P: '#e9a6b6', G: '#d4a83a', S: '#c9ccd2' };
  const METAL = new Set([C.G, C.S]);

  // ---------- primitive shapes ----------
  class Helix extends THREE.Curve {
    constructor(r0, r1, h, turns, phase) { super(); Object.assign(this, { r0, r1, h, turns, phase }); }
    getPoint(t, o = new THREE.Vector3()) {
      const r = this.r0 + (this.r1 - this.r0) * t, a = this.phase + t * this.turns * PI * 2;
      return o.set(Math.cos(a) * r, -t * this.h, Math.sin(a) * r);
    }
  }
  const DOUBLE = new Set(['lathe', 'hemi', 'half', 'halfdisc', 'hx', 'hlathe', 'pleat', 'ribbon', 'helicoid', 'wlathe', 'ruffle']);
  function geo(s, a) {
    switch (s) {
      case 'sphere': { const n = sg(a[0] < 0.05 ? 12 : a[0] < 0.1 ? 18 : 28, 8); return new THREE.SphereGeometry(a[0], n, Math.max(5, Math.round(n * 0.65))); }
      case 'hemi': return new THREE.SphereGeometry(a[0], sg(28), sg(10, 5), 0, PI * 2, 0, PI / 2);
      case 'half': return new THREE.SphereGeometry(a[0], sg(28), sg(18), 0, PI);
      case 'box': return new THREE.BoxGeometry(a[0], a[1], a[2]);
      case 'cyl': return new THREE.CylinderGeometry(a[0], a[1], a[2], sg(Math.max(a[0], a[1]) < 0.03 ? 8 : Math.max(a[0], a[1]) < 0.07 ? 16 : 28, 6), 1);
      case 'cone': return new THREE.ConeGeometry(a[0], a[1], sg(28));
      case 'disc': return new THREE.CylinderGeometry(a[0], a[0], a[1], sg(56));
      case 'torus': return new THREE.TorusGeometry(a[0], a[1], a[1] < 0.015 ? 5 : sg(12, 6), sg(a[0] < 0.12 ? 32 : 56), a[2] || PI * 2);
      case 'hlathe': return new THREE.LatheGeometry(a[0].map(([x, y]) => new THREE.Vector2(x, y)), sg(24), a[1] > 0 ? 0 : PI, PI);
      case 'xshape': { const g = new THREE.ExtrudeGeometry(new THREE.Shape(a[0].map(([u, v]) => new THREE.Vector2(u, v))), { depth: a[1], bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -a[1] / 2); return g; }
      case 'lathe': return new THREE.LatheGeometry(a.map(([x, y]) => new THREE.Vector2(x, y)), sg(56));
      case 'hx': { const n = sg(a[0] < 0.08 ? 18 : 28); return new THREE.SphereGeometry(a[0], n, Math.max(5, Math.round(n * 0.65)), a[1] > 0 ? PI / 2 : -PI / 2, PI); }
      case 'pillow': { const g = new THREE.SphereGeometry(1, sg(32), sg(22)), p = g.attributes.position, sq = a[1] || 0.7;
        for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          x = Math.sign(x) * Math.abs(x) ** sq; z = Math.sign(z) * Math.abs(z) ** sq; y = y * 0.6 * (1 - 0.3 * Math.min(1, x * x + z * z));
          p.setXYZ(i, x * a[0], y * a[0], z * a[0]); }
        g.computeVertexNormals(); return g; }
      case 'pleat': { const [ri, ro, n, amp] = a, g = new THREE.RingGeometry(ri, ro, n * 8, 4), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), th = Math.atan2(y, x);
          const f = (th * n / PI) % 2, tri = f < 0 ? -1 + Math.abs((f + 2) % 2 - 1) * 2 : -1 + Math.abs(f - 1) * 2;
          p.setZ(i, amp * tri * (r - ri) / (ro - ri)); }
        g.computeVertexNormals(); return g; }
      case 'halfdisc': return new THREE.CylinderGeometry(a[0], a[0], a[1], sg(48), 1, false, a[2], PI);
      case 'tube': return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(a[0].map((p) => new THREE.Vector3(...p))), sg(64), a[1], 6, false);
      case 'ribbon': { const [r0, r1, h, turns, w, th, ph] = a, N = 360, pos = [], idx = [];
        for (let i = 0; i <= N; i++) { const t = i / N, r = r0 + (r1 - r0) * t, an = ph + t * turns * PI * 2, c = Math.cos(an), s2 = Math.sin(an), y = -t * h;
          for (const [dr, dy] of [[-th / 2, w / 2], [th / 2, w / 2], [th / 2, -w / 2], [-th / 2, -w / 2]]) pos.push(c * (r + dr), y + dy, s2 * (r + dr)); }
        for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a0 = i * 4 + k, a1 = i * 4 + (k + 1) % 4, b0 = a0 + 4, b1 = a1 + 4; idx.push(a0, b0, a1, a1, b0, b1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
      case 'helicoid': { const [rIn, r0, r1, h, turns, th, ph] = a, N = 360, pos = [], idx = [];
        for (let i = 0; i <= N; i++) { const t = i / N, ro = r0 + (r1 - r0) * t, an = (ph || 0) + t * turns * PI * 2, c = Math.cos(an), s2 = Math.sin(an), y = -t * h;
          for (const [r, dy] of [[rIn, th / 2], [ro, th / 2], [ro, -th / 2], [rIn, -th / 2]]) pos.push(c * r, y + dy, s2 * r); }
        for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a0 = i * 4 + k, a1 = i * 4 + (k + 1) % 4, b0 = a0 + 4, b1 = a1 + 4; idx.push(a0, b0, a1, a1, b0, b1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
      case 'wlathe': return new THREE.LatheGeometry(a[0].map(([x, y]) => new THREE.Vector2(x, y)), 6, a[1], a[2]);
      case 'ruffle': { const [ri, ro, n, amp] = a, g = new THREE.RingGeometry(ri, ro, n * 10, 5), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), th = Math.atan2(y, x);
          p.setZ(i, amp * Math.sin(th * n) * Math.max(0, (r - ri) / (ro - ri)) ** 1.3); }
        g.computeVertexNormals(); return g; }
      case 'spiral': return new THREE.TubeGeometry(new Helix(a[0], a[1], a[2], a[3], a[4] || 0), sg(240), a[5], sg(10, 6), false);
    }
    throw new Error('shape ' + s);
  }
  const H = [PI / 2, 0, 0]; // lay a torus flat (horizontal ring)

  // part helper: P(bone, shape, args, color, pos, rot, scale)
  const P = (b, s, a, c, p, r, sc) => ({ b, s, a, c, p, r, sc });
  // mirror a part on the left side to the right side
  const mir = (pt) => ({ ...pt, b: pt.b.replace('_L', '_R'), p: pt.p && [-pt.p[0], pt.p[1], pt.p[2]], r: pt.r && [pt.r[0], -pt.r[1], -pt.r[2]] });
  const sym = (...parts) => parts.flatMap((pt) => [pt, mir(pt)]);

  // plain dancer's tights underneath the costume
  // anatomical body under the costume: lathe-turned limbs with real taper and swell
  const AN = {
    hips: [[0, 0.08], [0.11, 0.075], [0.15, 0.02], [0.155, -0.04], [0.12, -0.09], [0, -0.1]],
    spine: [[0, 0.2], [0.115, 0.19], [0.108, 0.1], [0.12, 0.0], [0, -0.01]],
    chest: [[0, 0.25], [0.07, 0.245], [0.145, 0.2], [0.158, 0.12], [0.14, 0.03], [0.118, -0.04], [0, -0.05]],
    neck: [[0, 0.1], [0.042, 0.09], [0.04, 0.03], [0.05, -0.02], [0, -0.03]],
    uarm: [[0, 0.035], [0.042, 0.025], [0.05, -0.03], [0.046, -0.13], [0.039, -0.23], [0.034, -0.28], [0, -0.3]],
    farm: [[0, 0.02], [0.035, 0.005], [0.041, -0.05], [0.035, -0.15], [0.026, -0.245], [0, -0.27]],
    thigh: [[0, 0.045], [0.06, 0.035], [0.074, -0.04], [0.069, -0.16], [0.056, -0.31], [0.045, -0.405], [0, -0.43]],
    calf: [[0, 0.02], [0.045, 0.0], [0.051, -0.07], [0.053, -0.13], [0.041, -0.26], [0.028, -0.37], [0.026, -0.41], [0, -0.43]],
  };
  const hand = (b, c) => [P(b, 'sphere', [0.042], c, [0, -0.055, 0.004], 0, [0.5, 1.3, 0.92]), P(b, 'sphere', [0.016], c, [0, -0.03, 0.036], [0.5, 0, 0], [0.9, 2, 0.9])];
  const tights = (c, o = {}) => [
    ...(o.torso === false ? [] : [
      P('Hips', 'lathe', AN.hips, c, [0, 0, 0], 0, [1, 1, 0.76]),
      P('Spine', 'lathe', AN.spine, c, [0, 0, 0], 0, [1, 1, 0.74]),
      P('Chest', 'lathe', AN.chest, c, [0, 0, 0], 0, [1, 1, 0.7]),
    ]),
    P('Neck', 'lathe', AN.neck, o.neck || c),
    ...(o.arms === false ? [] : sym(
      P('UpperArm_L', 'lathe', AN.uarm, o.arm || c),
      P('LowerArm_L', 'lathe', AN.farm, o.arm || c),
      ...hand('Hand_L', o.hand || o.arm || c),
    )),
    ...(o.legs === false ? [] : sym(
      P('UpperLeg_L', 'lathe', AN.thigh, o.leg || c),
      P('LowerLeg_L', 'lathe', AN.calf, o.leg || c),
      P('Foot_L', 'sphere', [0.05], o.foot || o.leg || c, [0, -0.028, 0.055], [0.08, 0, 0], [0.78, 0.55, 2.1]),
    )),
  ];
  const soft = (x, k) => Array.isArray(x) ? x.map((p) => ({ ...p, o: k })) : ({ ...x, o: k });
  const head = (c, r = 0.11) => P('Head', 'sphere', [r], c, [0, 0.1, 0], 0, [0.92, 1.12, 0.95]);

  // ---------- figure helpers ----------
  const FACE = '#dcd8d0', RAINBOW = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#ec407a', '#00acc1'];
  const PRIM = ['#d7322b', '#2a4c9c', '#f4c430'];
  const DOTS = ['#7a1f2b', '#b08a3a', '#5b2f6e', '#3a2f2f', '#1f3060', '#e8a0b8', '#e56a2a', '#9bb547', '#26346e', '#d9d29a', '#e03a3a', '#c0d0e8'];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const bands = (b, len, r0, r1, cols, n, bulge = 0) => Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, r = r0 + (r1 - r0) * t + bulge * Math.sin(t * PI);
    return P(b, 'cyl', [r, r, len / n + 0.002], cols[i % cols.length], [0, -t * len, 0]); });
  const rings = (b, len, r, tube, cols, n) => Array.from({ length: n }, (_, i) => P(b, 'torus', [r, tube], cols[i % cols.length], [0, -(i + 0.5) / n * len, 0], H));
  const ballRing = (b, y, R, n, rad, cols, off = 0) => Array.from({ length: n }, (_, i) => {
    const a = off + i / n * PI * 2; return P(b, 'sphere', [rad], cols[i % cols.length], [Math.sin(a) * R, y, Math.cos(a) * R]); });
  const mirL = (...parts) => sym(...parts);
  // Schlemmer mask: smooth head, dot eyes, nose line, small red mouth
  const mask = (c = FACE, r = 0.11) => [P('Head', 'sphere', [r], c, [0, 0.1, 0], 0, [0.9, 1.12, 0.95])];
  // two-tone padded piece: full lathe in colour a, a half shell in colour b on the +x (side 1) or -x side
  const tl = (b, prof, ca, cb, p, r, sc, side = 1) => [P(b, 'lathe', prof, ca, p, r, sc),
    P(b, 'hlathe', [prof.map(([x, y]) => [x * 1.015 + 0.0015, y]), side], cb, p, r, sc)];
  // quilted pad: a rounded drum
  const pad = (b, r, h, c, p, sc) => P(b, 'lathe', [[0, h / 2], [r * 0.7, h / 2], [r, h * 0.22], [r, -h * 0.22], [r * 0.7, -h / 2], [0, -h / 2]], c, p, 0, sc);
  // stuffed cushion (a soft oblate bun), its flat axis along x, y or z
  const cush = (b, r0, p0, ax) => { const r = r0 * 1.02, p = [p0[0] * 1.15, p0[1], p0[2] * 1.2], h = r * 1.1, j = (rnd() - 0.5) * 0.5;
    const rot = ax === 'x' ? [j, 0, PI / 2] : ax === 'z' ? [PI / 2, j, 0] : [j, 0, j];
    return { ...P(b, 'pillow', [r, 0.62 + rnd() * 0.2], '#f2efe8', p, rot, [1, 1.25 + rnd() * 0.3, 0.8 + rnd() * 0.3]), o: 0.012 }; };
  const two = (b, r, p, sc, cPlus, cMinus, rot) => [P(b, 'hx', [r, 1], cPlus, p, rot, sc), P(b, 'hx', [r, -1], cMinus, p, rot, sc)];
  const stripedLimb = (b, prof, step) => {
    const out = [P(b, 'lathe', prof, C.W)];
    const rAt = (y) => { for (let i = 1; i < prof.length; i++) { const [r0, y0] = prof[i - 1], [r1, y1] = prof[i]; if (y <= y0 && y >= y1) return r0 + (r1 - r0) * (y0 - y) / (y0 - y1 || 1); } return 0; };
    for (let y = prof[0][1] - step * 0.6; y > prof[prof.length - 1][1] + 0.02; y -= step) { const r = rAt(y); if (r > 0.03) out.push(P(b, 'torus', [r + 0.002, 0.011], C.K, [0, y, 0], H)); }
    return out; };
  // Abstract's padded cone leg, hip to ankle (UpperLeg_R space)
  const ABS_LEG = [[0, 0.16], [0.1, 0.15], [0.17, 0.1], [0.21, 0.02], [0.22, -0.08], [0.21, -0.22], [0.19, -0.36], [0.16, -0.5], [0.12, -0.64], [0.085, -0.75], [0.06, -0.82], [0, -0.86]];
  // Disc dancer: a flat disc in the body's side plane, cut out around the body's profile and helmet
  const DISC_F = [[0.62, 0.06], [0.3, 0.06], [0.2, 0.1], [0.1, 0.14], [0, 0.12], [-0.1, 0.1], [-0.2, 0.12], [-0.3, 0.13], [-0.45, 0.1], [-0.62, 0.09]];
  const DISC_B = [[0.62, 0.06], [0.3, 0.06], [0.15, 0.12], [0, 0.11], [-0.1, 0.09], [-0.25, 0.15], [-0.4, 0.12], [-0.62, 0.09]];
  const interp = (prof, y) => { for (let i = 1; i < prof.length; i++) { const [y0, w0] = prof[i - 1], [y1, w1] = prof[i]; if (y <= y0 && y >= y1) return w0 + (w1 - w0) * (y0 - y) / (y0 - y1); } return prof[prof.length - 1][1]; };
  function discParts(R, cy, yh, rh, cF, cB) {
    const out = [];
    for (const [sign, prof, col] of [[1, DISC_F, cF], [-1, DISC_B, cB]]) {
      const g = (y) => { let v = interp(prof, y); const dy = y - yh; if (Math.abs(dy) < rh) v = Math.max(v, Math.sqrt(rh * rh - dy * dy)); return v + 0.025; };
      const N = 140, outer = [], inner = [];
      for (let i = 0; i <= N; i++) { const y = R - 2 * R * i / N, zc = Math.sqrt(Math.max(0, R * R - y * y)), zi = g(y); if (zi < zc - 0.004) { outer.push([zc, y]); inner.push([zi, y]); } }
      const pts = [...outer, ...inner.slice().reverse()].map(([z, y]) => [sign * z, y]);
      out.push(P('Spine', 'xshape', [pts, 0.03], col, [0, cy, 0], [0, -PI / 2, 0]));
      out.push(P('Spine', 'tube', [inner.filter((_, k) => k % 3 === 0).map(([z, y]) => [0, cy + y, sign * z]), 0.017], '#e8e4da'));
    }
    return out;
  }
  // Harlequin pieces (bone space, hanging rest pose)
  const HQ_TORSO = [[0, 0.44], [0.1, 0.43], [0.17, 0.36], [0.19, 0.22], [0.17, 0.08], [0.13, -0.04], [0.07, -0.15], [0, -0.22]];
  const HQ_UARM = [[0, 0.05], [0.07, 0.03], [0.105, -0.06], [0.105, -0.2], [0.07, -0.28], [0, -0.31]];
  const HQ_FARM = [[0, 0.03], [0.065, 0.01], [0.075, -0.05], [0.055, -0.14], [0.025, -0.22], [0, -0.27]];
  const HQ_THIGH = [[0, 0.07], [0.1, 0.04], [0.13, -0.08], [0.125, -0.24], [0.08, -0.37], [0, -0.43]];
  const HQ_SHIN = [[0, 0.03], [0.06, 0.0], [0.095, -0.12], [0.09, -0.24], [0.05, -0.36], [0, -0.42]];
  const HQ_LOBE = [[0, 0], [0.04, 0.02], [0.05, 0.07], [0.035, 0.13], [0, 0.17]];

  // ---------- soft profile tools ----------
  // radius along a limb as smooth (cosine-eased) stations; t runs 0 (top) to 1 (bottom)
  const rAtFn = (st) => (t) => { if (t <= st[0][0]) return st[0][1];
    for (let i = 1; i < st.length; i++) { const [t0, r0] = st[i - 1], [t1, r1] = st[i]; if (t <= t1) { const u = (t - t0) / (t1 - t0); return r0 + (r1 - r0) * (1 - Math.cos(u * PI)) / 2; } }
    return st[st.length - 1][1]; };
  // closed lathe profile with rounded caps from stations, length len, starting at y = top
  const curve = (len, st, top = 0) => { const rAt = rAtFn(st), r0 = rAt(0), r1 = rAt(1), out = [];
    for (let k = 0; k <= 4; k++) { const a = k / 4 * PI / 2; out.push([r0 * Math.sin(a), top + r0 * 0.45 * Math.cos(a)]); }
    for (let i = 1; i < 18; i++) { const t = i / 18; out.push([rAt(t), top - t * len]); }
    for (let k = 0; k <= 4; k++) { const a = k / 4 * PI / 2; out.push([Math.max(r1 * Math.cos(a), 1e-4), top - len - r1 * 0.45 * Math.sin(a)]); }
    return out; };
  // soft stacked rolls along a limb (like padded rings), radius following the stations
  const rolls = (b, len, st, cols, n, core) => { const rAt = rAtFn(st), sp = len / n, tube = sp * 0.62;
    return [...(core ? [P(b, 'lathe', curve(len * 0.98, st.map(([t, r]) => [t, Math.max(0.02, r - tube * 0.9)])), core)] : []),
      ...Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return { ...P(b, 'torus', [Math.max(0.02, rAt(t) - tube * 0.45), tube], cols[i % cols.length], [0, -t * len, 0], H, [1, 1, 0.9]), o: 0.003 }; })]; };
  // two-tone padded piece with dark seams along the split (front and back)
  const piece = (b, prof, ca, cb, p = [0, 0, 0], sc = [1, 1, 0.55], side = 1, seam = '#1c1c1e', k = 0.008) => [
    ...soft(tl(b, prof, ca, cb, p, 0, sc, side), k),
    P(b, 'tube', [prof.filter(([r]) => r > 0.012).map(([r, y]) => [p[0], p[1] + y, p[2] + r * sc[2] + 0.003]), 0.0055], seam),
    P(b, 'tube', [prof.filter(([r]) => r > 0.012).map(([r, y]) => [p[0], p[1] + y, p[2] - r * sc[2] - 0.003]), 0.0055], seam)];
  // harlequin-cut body: flat, leaf-like padded pieces, each split in two colours
  const HQ2 = {
    torso: [[0, 0.45], [0.09, 0.445], [0.17, 0.41], [0.205, 0.32], [0.2, 0.2], [0.17, 0.08], [0.12, -0.04], [0.06, -0.14], [0, -0.21]],
    uarm: [[0, 0.06], [0.07, 0.05], [0.11, 0.0], [0.122, -0.09], [0.115, -0.19], [0.08, -0.27], [0, -0.31]],
    farm: [[0, 0.04], [0.06, 0.03], [0.078, -0.02], [0.07, -0.1], [0.045, -0.19], [0.018, -0.25], [0, -0.28]],
    hip: [[0, 0.1], [0.08, 0.09], [0.13, 0.02], [0.13, -0.06], [0.08, -0.12], [0, -0.13]],
    thigh: [[0, 0.06], [0.09, 0.05], [0.135, -0.03], [0.145, -0.15], [0.12, -0.28], [0.07, -0.38], [0, -0.43]],
    shin: [[0, 0.03], [0.05, 0.02], [0.085, -0.06], [0.1, -0.15], [0.085, -0.26], [0.045, -0.36], [0, -0.42]],
  };
  const hqBody = (c, seam) => [
    ...piece('Spine', HQ2.torso, c.torsoA, c.torsoB, [0, 0, 0.01], [1, 1, 0.5], 1, seam),
    ...piece('UpperArm_L', HQ2.uarm, c.uaL[0], c.uaL[1], [0.02, 0, 0], [1, 1, 0.55], 1, seam),
    ...piece('UpperArm_R', HQ2.uarm, c.uaR[0], c.uaR[1], [-0.02, 0, 0], [1, 1, 0.55], -1, seam),
    ...piece('LowerArm_L', HQ2.farm, c.faL[0], c.faL[1], [0, 0, 0], [1, 1, 0.7], 1, seam),
    ...piece('LowerArm_R', HQ2.farm, c.faR[0], c.faR[1], [0, 0, 0], [1, 1, 0.7], -1, seam),
    ...piece('Hips', HQ2.hip, c.hipL[0], c.hipL[1], [0.1, -0.03, 0.03], [1, 1, 0.6], 1, seam),
    ...piece('Hips', HQ2.hip, c.hipR[0], c.hipR[1], [-0.1, -0.03, 0.03], [1, 1, 0.6], -1, seam),
    ...piece('UpperLeg_L', HQ2.thigh, c.thL[0], c.thL[1], [0.01, 0, 0], [1, 1, 0.75], 1, seam),
    ...piece('UpperLeg_R', HQ2.thigh, c.thR[0], c.thR[1], [-0.01, 0, 0], [1, 1, 0.75], -1, seam),
    ...piece('LowerLeg_L', HQ2.shin, c.shL[0], c.shL[1], [0, 0, 0], [1, 1, 0.75], 1, seam),
    ...piece('LowerLeg_R', HQ2.shin, c.shR[0], c.shR[1], [0, 0, 0], [1, 1, 0.75], -1, seam),
  ];

  const KH_HEAD = [[0, 0.37], [0.06, 0.365], [0.095, 0.33], [0.104, 0.26], [0.09, 0.17], [0.07, 0.09], [0.048, 0.03], [0, 0.005]];
  // one wide cone per leg from hip to ankle (UpperLeg space; tilt it so the tops meet in the middle)
  const WIDE_LEG = [[0, 0.07], [0.12, 0.065], [0.195, 0.04], [0.205, -0.02], [0.19, -0.2], [0.15, -0.42], [0.1, -0.64], [0.062, -0.8], [0.045, -0.86], [0, -0.88]];
  const FIGS = [
    { id: 'rundrock', name: 'Rundrock', en: 'Round Skirt', series: 'yellow', scene: '1–2', dance: 'spin',
      note: 'A green fitted bodice over a wide lampshade skirt ringed in coloured bands, which reads as concentric circles from above. A small red hat with a brim and ball, white limbs, blue shoes.',
      parts: [
        ...tights(C.W, { torso: false, foot: '#2a4c9c' }),
        ...mask(),
        P('Head', 'cyl', [0.058, 0.07, 0.055], '#d7322b', [0, 0.215, 0]), P('Head', 'disc', [0.1, 0.012], '#6a3d9a', [0, 0.19, 0]), P('Head', 'sphere', [0.03], '#2a4c9c', [0, 0.27, 0]),
        P('Chest', 'lathe', [[0, 0.24], [0.07, 0.235], [0.15, 0.2], [0.16, 0.12], [0.13, 0.03], [0.1, -0.06], [0.1, -0.12]], '#4fb38a', 0, 0, [1, 1, 0.75]),
        P('Spine', 'cyl', [0.095, 0.105, 0.22], '#4fb38a', [0, 0.05, 0], 0, [1, 1, 0.8]),
        ...['#d7322b', '#1e3a8a', '#fdd835', '#43a047', '#111111', '#e53935', '#f4f4f4', '#1e88e5', '#fb8c00', '#6a3d9a'].map((c, k) => {
          const L = (t) => [0.11 + 0.5 * t, 0.12 - 0.42 * t]; return P('Hips', 'lathe', [L(k / 10), L((k + 1) / 10)], c); }),
        P('Hips', 'lathe', [[0.61, -0.3], [0.5, -0.31], [0.2, -0.24], [0.11, -0.16]], '#f4f4f4'),
      ] },
    { id: 'taucher', name: 'Taucher', en: 'Diver', series: 'yellow', scene: '2', dance: 'diver',
      note: 'A big silver sphere of a face with four dark eyes set in a diamond, a yellow nose and red lips under a red hood; a shallow black cone collar hung with a dense ring of thin orange ropes, each ending in a yellow ball, swinging with every turn (simulated live here; in the 3D files each rope has its own bone chain for spring or cloth physics); wide cream hips narrowing down two separate ringed cone legs to the ankle. No arms.',
      chains: [{ name: 'Fringe', parent: 'Chest', len: 0.5, segs: 5, r: 0.019, tip: { r: 0.03, color: '#f2c94c' },
        list: Array.from({ length: 64 }, (_, i) => { const a = i / 64 * PI * 2, c = [Math.sin(a), Math.cos(a)];
          return { root: [c[0] * 0.36, 0.165, c[1] * 0.36], dir: [c[0] * 0.16, -1, c[1] * 0.16], color: i % 3 ? '#f2891c' : '#e9761a' }; }) }],
      parts: [
        P('Neck', 'lathe', AN.neck, '#efe6d2'),
        P('Head', 'sphere', [0.205], '#c8352b', [0, 0.18, -0.035]),
        P('Head', 'sphere', [0.2], '#b9bdc2', [0, 0.17, 0.005]),
        ...[[0, 0.275], [0.095, 0.17], [-0.095, 0.17], [0, 0.065]].flatMap(([x, y]) => { const dy = y - 0.17, z = Math.sqrt(0.04 - x * x - dy * dy) + 0.005, ry = Math.atan2(x, z), rx = -Math.atan2(dy, Math.hypot(x, z));
          return [P('Head', 'sphere', [0.05], '#1f2f5a', [x * 1.02, y + dy * 0.02, z - 0.012], [rx, ry, 0], [1, 1, 0.42]),
            P('Head', 'torus', [0.052, 0.009], '#80858c', [x * 1.02, y + dy * 0.02, z - 0.01], [rx, ry, 0])]; }),
        P('Head', 'box', [0.014, 0.07, 0.016], '#e0b24a', [0, 0.175, 0.203]),
        ...sym(P('Head', 'sphere', [0.013], '#e0b24a', [0.034, 0.215, 0.198])),
        P('Head', 'sphere', [0.03], '#c8352b', [0, 0.115, 0.192], 0, [1.5, 0.6, 0.5]),
        P('Chest', 'lathe', [[0.05, 0.27], [0.12, 0.25], [0.37, 0.16], [0.385, 0.15]], '#1d1d20'),
        P('Chest', 'torus', [0.378, 0.01], '#2b2b30', [0, 0.155, 0], H),
        P('Chest', 'lathe', AN.chest, '#efe6d2', 0, 0, [1, 1, 0.75]),
        P('Spine', 'lathe', curve(0.2, [[0, 0.12], [1, 0.19]], 0.2), '#efe6d2', 0, 0, [1, 1, 0.8]),
        { ...P('Hips', 'lathe', curve(0.16, [[0, 0.19], [0.5, 0.25], [1, 0.22]], 0.06), '#efe6d2', 0, 0, [1, 1, 0.85]), o: 0.008 },
        ...['L', 'R'].flatMap((sd) => { const sx = sd === 'L' ? 1 : -1;
          const up = [[0, 0.175], [0.35, 0.165], [1, 0.11]], lo = [[0, 0.11], [0.5, 0.085], [1, 0.05]], ru = rAtFn(up), rl = rAtFn(lo);
          const rings = (b, rAt, len, ts) => ts.map((t, k) => P(b, 'torus', [rAt(t) + 0.004, 0.014], '#151515', [0.02 * sx * (1 - t), -t * len, 0], [PI / 2 + (k % 2 ? 0.12 : -0.1), 0, (k % 2 ? 0.08 : -0.06)]));
          return [{ ...P('UpperLeg_' + sd, 'lathe', curve(0.42, up), '#efe6d2', [0.02 * sx, 0, 0]), o: 0.01 }, ...rings('UpperLeg_' + sd, ru, 0.42, [0.08, 0.33, 0.58, 0.83]),
            { ...P('LowerLeg_' + sd, 'lathe', curve(0.42, lo), '#efe6d2'), o: 0.008 }, ...rings('LowerLeg_' + sd, rl, 0.42, [0.1, 0.36, 0.62, 0.88]),
            P('Foot_' + sd, 'sphere', [0.05], '#f4f2ee', [0, -0.028, 0.055], [0.08, 0, 0], [0.8, 0.55, 2.1])]; }),
      ] },
    { id: 'gelb3', name: 'Pagoda Dancer', en: 'yellow series scene 3, name not documented', series: 'yellow', scene: '3', guess: true, dance: 'march',
      note: 'From Schlemmer\'s figure plan: a white pagoda roof over the shoulders, a dark blue box torso with vertical stripes, a white flared frill at the hips and wide salmon cone trousers narrowing to blue shoes, with a small red cap. Partner of the Balloon Skirt.',
      parts: [
        ...tights('#f3f0ea', { torso: false, legs: false }),
        ...mask(), { ...P('Head', 'sphere', [0.085], '#d7322b', [0, 0.2, -0.01], 0, [1, 0.6, 1]), o: 0.004 }, P('Head', 'sphere', [0.025], '#2a4c9c', [0, 0.26, 0]),
        P('Chest', 'cone', [0.4, 0.24], '#f3f0ea', [0, 0.31, 0], [0, PI / 4, 0]),
        { ...P('Chest', 'lathe', [[0, 0.22], [0.14, 0.21], [0.17, 0.15], [0.175, -0.05], [0.16, -0.12], [0, -0.13]], '#1e2f6e', 0, [0, PI / 4, 0], [1, 1, 0.85]), o: 0.004 },
        ...[-0.11, -0.055, 0, 0.055, 0.11].map((x) => P('Chest', 'box', [0.02, 0.3, 0.006], '#5f7fd0', [x, 0.05, 0.142 - Math.abs(x) * 0.12])),
        P('Spine', 'lathe', AN.spine, '#1e2f6e', 0, 0, [1.1, 1, 0.85]),
        P('Hips', 'cyl', [0.16, 0.42, 0.1], '#f3f0ea', [0, 0.06, 0]),
        P('Hips', 'cyl', [0.16, 0.17, 0.12], '#e0705a', [0, -0.03, 0]),
        ...mirL(
          { ...P('UpperLeg_L', 'lathe', [[0, 0.03], [0.15, 0.02], [0.168, -0.05], [0.15, -0.25], [0.112, -0.44], [0, -0.44]], '#e0705a'), o: 0.01 },
          { ...P('LowerLeg_L', 'lathe', [[0, 0.02], [0.112, 0.0], [0.1, -0.12], [0.07, -0.3], [0.048, -0.4], [0.05, -0.42], [0, -0.42]], '#e0705a'), o: 0.008 },
          P('Foot_L', 'sphere', [0.05], '#2a4c9c', [0, -0.028, 0.055], [0.08, 0, 0], [0.8, 0.55, 2.1])),
      ] },
    { id: 'ballon', name: 'Balloon Skirt', en: 'name not documented', series: 'yellow', scene: '3', guess: true, dance: 'sway',
      note: 'Partner of the Pagoda Dancer: a black bob, a white bodice with red dots, puffed white sleeves and a huge white sphere for a skirt, with thin white legs below.',
      parts: [
        ...tights(C.W, { torso: false, foot: '#2a4c9c' }),
        ...mask(),
        P('Head', 'hemi', [0.12], '#151515', [0, 0.11, -0.01], [-0.45, 0, 0], [1, 1.05, 1]),
        P('Head', 'half', [0.118], '#151515', [0, 0.09, -0.01], [0, PI, 0], [0.97, 1.05, 0.95]),
        P('Head', 'sphere', [0.035], '#151515', [0, 0.17, -0.12]),
        P('Chest', 'lathe', [[0, 0.23], [0.07, 0.225], [0.14, 0.19], [0.15, 0.1], [0.12, 0.0], [0.1, -0.1]], C.W, 0, 0, [1, 1, 0.8]),
        ...[[0.05, 0.14], [-0.06, 0.1], [0.08, 0.03], [-0.02, 0.0], [0.0, 0.17], [-0.09, 0.18], [0.1, 0.18]].map(([x, y]) => P('Chest', 'sphere', [0.022], '#d7322b', [x, y, Math.sqrt(Math.max(0, 0.0196 - x * x)) * 0.8 + 0.005], 0, [1, 1, 0.4])),
        ...mirL(P('UpperArm_L', 'sphere', [0.075], C.W, [0, -0.1, 0], 0, [1, 1.7, 1])),
        P('Spine', 'cyl', [0.1, 0.11, 0.2], C.W, [0, 0.05, 0]),
        { ...P('Hips', 'sphere', [0.33], C.W, [0, -0.1, -0.05], 0, [1, 0.95, 1.02]), o: 0.014 },
      ] },
    { id: 'kugelhaende', name: 'Kugelhände', en: 'Ball Hands', series: 'yellow', scene: '4', dance: 'robotStiff',
      note: 'A long pale blue mask, wider at the crown than the chin; a broad white vase-shaped body spattered with coloured dots; a big red and a big blue ball in place of the arms, each topped with smaller balls; a wide orange roll at the waist as broad as the chest; and each leg one wide blue cone, tilted so the tops meet in the middle and flare far out to the sides, narrowing to the ankle.',
      parts: [
        P('Neck', 'lathe', AN.neck, '#9ec3e6'),
        P('Head', 'lathe', KH_HEAD, '#9ec3e6', [0, -0.03, 0], 0, [1.3, 1.3, 1.17]),
        ...sym(P('Head', 'sphere', [0.016], '#222', [0.045, 0.3, 0.113])),
        P('Head', 'box', [0.015, 0.13, 0.03], '#8ab0d4', [0, 0.23, 0.112]), P('Head', 'sphere', [0.014], '#c0392b', [0, 0.12, 0.092], 0, [1.6, 0.6, 0.5]),
        P('Chest', 'lathe', [[0, 0.24], [0.08, 0.235], [0.16, 0.19], [0.215, 0.1], [0.21, 0.0], [0.16, -0.08], [0.13, -0.13], [0, -0.14]], C.W, 0, 0, [1, 1, 0.85]),
        P('Spine', 'lathe', [[0, 0.1], [0.13, 0.1], [0.14, 0.02], [0.18, -0.04], [0, -0.05]], C.W, 0, 0, [1, 1, 0.85]),
        ...Array.from({ length: 46 }, (_, i) => { const a = (rnd() - 0.5) * 2.4, y = -0.09 + rnd() * 0.29, r = rAtFn([[0, 0.17], [0.4, 0.215], [1, 0.13]])((0.2 - y) / 0.33) * 0.98;
          return P('Chest', 'sphere', [0.012], DOTS[i % DOTS.length], [Math.sin(a) * r, y, Math.cos(a) * r * 0.85]); }),
        P('UpperArm_L', 'sphere', [0.18], '#2a4c9c', [0.08, -0.1, 0]), P('UpperArm_L', 'sphere', [0.048], '#d7322b', [0.16, 0.08, 0]), P('UpperArm_L', 'sphere', [0.024], '#2a4c9c', [0.19, 0.13, 0]),
        P('UpperArm_R', 'sphere', [0.18], '#d7322b', [-0.08, -0.1, 0]), P('UpperArm_R', 'sphere', [0.048], '#2a4c9c', [-0.16, 0.08, 0]), P('UpperArm_R', 'sphere', [0.024], '#d7322b', [-0.19, 0.13, 0]),
        { ...P('Hips', 'torus', [0.24, 0.065], '#f08a24', [0, 0.085, 0], H, [1, 0.95, 1]), o: 0.004 },
        P('Hips', 'cyl', [0.27, 0.27, 0.09], '#f8b24a', [0, 0.085, 0]),
        ...mirL({ ...P('UpperLeg_L', 'lathe', WIDE_LEG, '#3b3f9e', [0.075, 0.05, 0], [0, 0, -0.17]), o: 0.006 },
          P('Foot_L', 'sphere', [0.05], '#2a4c9c', [0, -0.028, 0.055], [0.08, 0, 0], [0.8, 0.55, 2.1])),
      ] },
    { id: 'harlekin', name: 'Harlequin', en: 'name not documented', series: 'yellow', scene: '5', guess: true, dance: 'goalpost',
      note: 'Every piece is a stiff, flat, leaf-shaped pad split down the middle into two colours with a dark seam: a kite-shaped torso tapering to a point, wide pillow upper arms, pointed forearms ending in gold gloves, oval hip pads, swelling thighs and teardrop shins, pointed shoes and a three-lobed jester cap.',
      parts: [
        P('Neck', 'lathe', AN.neck, '#8f9196'),
        ...mask(),
        ...[[-0.75, '#d7322b', '#f4dc3a'], [0, '#22408f', '#2bb39a'], [0.75, '#f08a24', C.W]].flatMap(([rz, a, b]) =>
          tl('Head', HQ_LOBE, a, b, [Math.sin(rz) * 0.05, 0.19 + Math.cos(rz) * 0.01, 0], [0, 0, -rz], [1, 1, 0.65])),
        P('Chest', 'lathe', AN.chest, '#8f9196', 0, 0, [1, 1, 0.6]),
        ...hqBody({ torsoA: '#d7322b', torsoB: '#1f8a5a', uaL: ['#22408f', C.W], uaR: [C.W, '#22408f'], faL: [C.W, '#1f8a5a'], faR: ['#d7322b', '#1f8a5a'],
          hipL: ['#22408f', '#2bb39a'], hipR: [C.W, '#d7322b'], thL: ['#2bb39a', '#22408f'], thR: ['#d7322b', C.W], shL: [C.W, '#1f8a5a'], shR: ['#22408f', C.W] }, '#1c1c1e'),
        ...sym(...hand('Hand_L', '#e0a040')),
        P('Foot_L', 'cone', [0.045, 0.2], '#22408f', [0, -0.03, 0.06], [PI / 2, 0, 0]),
        P('Foot_R', 'cone', [0.045, 0.2], '#d7322b', [0, -0.03, 0.06], [PI / 2, 0, 0]),
      ] },
    { id: 'rosa6', name: 'Pink Series Dancer', en: 'scene 6, name not documented', series: 'pink', scene: '6', guess: true, dance: 'pirouette',
      note: 'A white dancer whose torso is a flame of red and yellow wedges rising to pointed tips, with matching red and yellow petals on the head, over a horizontal ruffled white tutu. Reportedly not used at the premiere.',
      parts: [
        ...tights(C.W, { torso: false, foot: '#b8b8b8' }),
        ...mask(),
        ...[-0.8, -0.4, 0, 0.4, 0.8].map((rz, i) => P('Head', 'cone', [0.025, 0.13], i % 2 ? '#f4c430' : '#d7322b', [Math.sin(rz) * 0.06, 0.24 + Math.cos(rz) * 0.03, 0], [0, 0, -rz])),
        ...Array.from({ length: 12 }, (_, i) => P('Chest', 'wlathe', [[[0, 0.24], [0.09, 0.235], [0.16, 0.19], [0.175, 0.1], [0.14, 0.0], [0.11, -0.06], [0, -0.07]], i / 12 * PI * 2, PI * 2 / 12], i % 2 ? '#f4c430' : '#d7322b', 0, 0, [1, 1, 0.8])),
        ...Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) / 12 * PI * 2; return P('Chest', 'cone', [0.035, 0.09], i % 2 ? '#f4c430' : '#d7322b', [Math.sin(a) * 0.08, 0.27, Math.cos(a) * 0.064], [0, 0, 0], [1, 1, 0.4]); }),
        ...Array.from({ length: 12 }, (_, i) => P('Spine', 'wlathe', [[[0, 0.2], [0.11, 0.195], [0.105, 0.1], [0.118, 0.0], [0, -0.01]], i / 12 * PI * 2, PI * 2 / 12], i % 2 ? '#f4c430' : '#d7322b', 0, 0, [1, 1, 0.8])),
        P('Hips', 'lathe', AN.hips, C.W, 0, 0, [1, 1, 0.76]),
        P('Hips', 'ruffle', [0.12, 0.44, 14, 0.035], '#f7f5f0', [0, 0.0, 0], [-PI / 2, 0, 0]),
        P('Hips', 'ruffle', [0.12, 0.36, 12, 0.03], '#e7e3da', [0, -0.045, 0], [-PI / 2, 0, 0.2]),
      ] },
    { id: 'bajazzo', name: 'Bajazzo', en: 'Clown', series: 'pink', scene: '7', dance: 'sway',
      note: 'Cut like the Harlequin but all in white: flat, leaf-shaped padded pieces in two tones of white with pale seams, a kite-shaped torso, pillow upper arms, swelling thighs and teardrop shins, with slim white forearms. White face and a tall white helmet whose crest swells and curls forward.',
      parts: [
        ...tights('#f2efe8', { torso: false, hand: '#ecd8c8' }),
        ...mask('#f6f4ef'),
        P('Head', 'hemi', [0.118], '#efe9dc', [0, 0.115, -0.005], 0, [1, 1.05, 1.05]),
        ...sym(P('Head', 'sphere', [0.07], '#efe9dc', [0.1, 0.06, -0.015], [0, 0, 0.15], [0.28, 1, 0.75])),
        { ...P('Head', 'lathe', [[0, 0.0], [0.105, 0.0], [0.108, 0.06], [0.1, 0.13], [0.098, 0.2], [0.112, 0.26], [0.13, 0.31], [0.128, 0.36], [0.1, 0.4], [0.055, 0.425], [0, 0.43]], '#efe9dc', [0, 0.17, -0.035], [-0.1, 0, 0], [0.72, 1, 1.28]), o: 0.006 },
        { ...P('Head', 'sphere', [0.075], '#efe9dc', [0, 0.5, 0.1], [0.5, 0, 0], [0.7, 0.8, 1.1]), o: 0.004 },
        { ...P('Head', 'torus', [0.05, 0.036, PI * 1.25], '#efe9dc', [0, 0.47, 0.155], [0, PI / 2, -0.5], [1, 1, 0.75]), o: 0.003 },
        P('Chest', 'lathe', AN.chest, '#f2efe8', 0, 0, [1, 1, 0.6]),
        ...hqBody({ torsoA: '#f4f1ea', torsoB: '#e2ddd1', uaL: ['#f4f1ea', '#e2ddd1'], uaR: ['#e2ddd1', '#f4f1ea'], faL: ['#f4f1ea', '#e2ddd1'], faR: ['#e2ddd1', '#f4f1ea'],
          hipL: ['#e2ddd1', '#f4f1ea'], hipR: ['#f4f1ea', '#e2ddd1'], thL: ['#f4f1ea', '#e2ddd1'], thR: ['#e2ddd1', '#f4f1ea'], shL: ['#e2ddd1', '#f4f1ea'], shR: ['#f4f1ea', '#e2ddd1'] }, '#b9b2a4')
          .filter((p) => !p.b.startsWith('LowerArm')),
      ] },
    { id: 'taenzerin', name: 'Tänzerin in Weiß', en: 'Dancer in White', series: 'pink', scene: '7', dance: 'spin',
      note: 'From Schlemmer\'s costume sheet 8: a stiff white base skirt held level, over which six white tulle discs, joined at the front, fan upward toward the back; a white silk bodice with round mother-of-pearl buttons; a white tulle headdress whose half-circles fan up from a full circular brim; white satin pointe shoes.',
      parts: [
        ...tights('#e8e6ef', { torso: false, arm: '#ecd8c8', foot: '#f1ece2' }),
        ...mask('#f6f4ef', 0.1),
        P('Head', 'sphere', [0.1], '#3a2a22', [0, 0.115, -0.035], 0, [0.95, 1.05, 0.9]),
        P('Head', 'hemi', [0.1], '#f4f1ea', [0, 0.15, -0.01], [-0.25, 0, 0], [1, 0.7, 1]),
        ...Array.from({ length: 7 }, (_, i) => { const al = i * PI / 6;
          return P('Head', 'halfdisc', [0.19, 0.005, 0], i % 2 ? '#efebe2' : '#f8f6f0', [0, 0.2, -0.02], [al, PI / 2, 0]); }),
        P('Head', 'disc', [0.19, 0.005], '#f8f6f0', [0, 0.2, -0.02]),
        P('Head', 'torus', [0.19, 0.004], '#d8d2c4', [0, 0.2, -0.02], H),
        P('Chest', 'cyl', [0.135, 0.125, 0.25], '#f4f1ea', [0, 0.05, 0], 0, [1, 1, 0.85]),
        P('Spine', 'cyl', [0.125, 0.115, 0.2], '#f4f1ea', [0, 0.06, 0], 0, [1, 1, 0.85]),
        ...Array.from({ length: 20 }, (_, k) => { const i = k % 5, j = Math.floor(k / 5), a = (i - 2) * 0.42 + (j % 2) * 0.21, r = 0.138;
          return P(j < 2 ? 'Chest' : 'Spine', 'disc', [0.024, 0.006], '#fbfaf5', [Math.sin(a) * r, j < 2 ? 0.12 - j * 0.07 : 0.15 - (j - 2) * 0.07, Math.cos(a) * r * 0.85], [0, a + PI / 2, PI / 2]); }),
        ...sym(P('Chest', 'box', [0.03, 0.13, 0.012], '#f4f1ea', [0.08, 0.22, 0.04], [-0.5, 0, 0])),
        P('Hips', 'cyl', [0.12, 0.13, 0.14], '#e8e6ef', [0, -0.03, 0]),
        P('Hips', 'disc', [0.52, 0.012], '#f6f3ec', [0, -0.012, 0]),
        P('Hips', 'torus', [0.52, 0.005], '#bdb6a8', [0, -0.012, 0], H),
        ...Array.from({ length: 6 }, (_, i) => { const R = 0.55 - i * 0.008, th = 0.05 + i * 0.055, y = 0.0 + R * Math.sin(th);
          return [P('Hips', 'disc', [R, 0.006], i % 2 ? '#f1ede4' : '#faf8f3', [0, y, 0], [th, 0, 0]),
            P('Hips', 'torus', [R, 0.004], '#c9c2b4', [0, y, 0], [PI / 2 + th, 0, 0])]; }).flat(),
      ] },
    { id: 'streifen', name: 'Striped Baton Dancer', en: 'name not documented', series: 'pink', scene: '8', guess: true, dance: 'march',
      note: 'A tall white cone hat, a black vest that is a soft cone wide at the shoulders and narrow at the waist, a soft white cylinder skirt, rainbow rolls round the arms and legs that swell and then narrow, and a red baton.',
      parts: [
        P('Neck', 'lathe', AN.neck, FACE),
        ...mask(), P('Head', 'cone', [0.11, 0.3], C.W, [0, 0.3, 0]), P('Head', 'sphere', [0.05], C.W, [0, 0.43, 0]),
        { ...P('Chest', 'lathe', [[0, 0.25], [0.12, 0.245], [0.21, 0.2], [0.225, 0.12], [0.19, 0.03], [0.15, -0.04], [0.135, -0.06], [0, -0.07]], C.K, 0, 0, [1, 1, 0.8]), o: 0.005 },
        P('Spine', 'lathe', [[0, 0.2], [0.135, 0.195], [0.12, 0.1], [0.125, 0.0], [0, -0.01]], C.K, 0, 0, [1, 1, 0.8]),
        { ...P('Hips', 'lathe', [[0, 0.13], [0.14, 0.125], [0.21, 0.1], [0.245, 0.04], [0.25, -0.06], [0.225, -0.12], [0.14, -0.14], [0, -0.145]], C.W), o: 0.012 },
        ...['L', 'R'].flatMap((s) => [
          ...rolls('UpperArm_' + s, 0.28, [[0, 0.075], [0.35, 0.082], [1, 0.06]], RAINBOW, 8, '#eee'),
          ...rolls('LowerArm_' + s, 0.25, [[0, 0.062], [0.4, 0.06], [1, 0.046]], RAINBOW.slice(3).concat(RAINBOW), 7, '#eee'),
          ...hand('Hand_' + s, C.W),
          ...rolls('UpperLeg_' + s, 0.42, [[0, 0.12], [0.25, 0.128], [1, 0.085]], RAINBOW, 9, '#eee'),
          ...rolls('LowerLeg_' + s, 0.41, [[0, 0.085], [0.3, 0.082], [0.8, 0.06], [1, 0.05]], RAINBOW.slice(4).concat(RAINBOW), 9, '#eee'),
          P('Foot_' + s, 'sphere', [0.05], '#d7322b', [0, -0.028, 0.055], [0.08, 0, 0], [0.8, 0.55, 2.1])]),
        P('Hand_R', 'cyl', [0.018, 0.018, 0.42], '#d7322b', [0, -0.07, 0.17], [PI / 2.3, 0, 0]),
        P('Hand_R', 'sphere', [0.035], '#f4dc3a', [0, -0.15, 0.37]),
      ] },
    { id: 'kugelrock', name: 'Ball Skirt', en: 'name not documented', series: 'pink', scene: '8', guess: true, dance: 'bounce',
      note: 'A short, wide flared hat studded with coloured balls, a red bodice with long red sleeves, and a skirt that is simply a pyramid of red, blue and yellow balls.',
      parts: [
        ...tights('#d7322b', { torso: false, leg: C.W, foot: '#d7322b' }),
        ...mask(),
        P('Head', 'cyl', [0.2, 0.095, 0.1], '#8a1f22', [0, 0.235, 0]),
        ...[[0.285, 0.0, 1, 0.045], [0.29, 0.09, 6, 0.042], [0.29, 0.165, 11, 0.04], [0.235, 0.17, 12, 0.036]].flatMap(([y, R, n, r], j) =>
          Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2 + j; return P('Head', 'sphere', [r], ['#d7322b', '#2a4c9c', '#f4c430', '#43a047', C.W][(i + j) % 5], [Math.sin(a) * R, y, Math.cos(a) * R]); })),
        P('Chest', 'lathe', [[0, 0.24], [0.08, 0.235], [0.15, 0.19], [0.16, 0.1], [0.125, 0.0], [0.1, -0.1], [0, -0.11]], '#d7322b', 0, 0, [1, 1, 0.8]),
        P('Spine', 'lathe', [[0, 0.2], [0.1, 0.195], [0.095, 0.1], [0.12, 0.0], [0, -0.01]], '#d7322b', 0, 0, [1, 1, 0.8]),
        P('Hips', 'lathe', [[0.12, 0.08], [0.2, 0.0], [0.34, -0.2], [0.42, -0.38], [0, -0.38]], '#3a1a1a'),
        ...ballRing('Hips', -0.36, 0.42, 14, 0.09, PRIM), ...ballRing('Hips', -0.2, 0.32, 11, 0.085, PRIM, 0.3),
        ...ballRing('Hips', -0.05, 0.22, 8, 0.08, PRIM, 0.6), ...ballRing('Hips', 0.08, 0.12, 5, 0.07, PRIM, 0.2),
      ] },
    { id: 'tuerke', name: 'Tänzer (türkisch)', en: 'Turk, partner of the Dancer in White', series: 'pink', scene: '8', dance: 'march',
      note: 'From Schlemmer\'s costume sheet 5: a body of soft coloured rolls that starts medium at the shoulders, swells wide at the chest and narrows to the waist; big cream-white padded sleeves and white kid gloves; a black velvet padded hip roll; cream-white padded trousers gathered at the ankle; bright red shoes; a flower in one hand; and a black hat crowned with a tower of rings.',
      parts: [
        P('Neck', 'lathe', AN.neck, FACE),
        ...mask(),
        { ...P('Head', 'hemi', [0.112], '#151515', [0, 0.13, 0], 0, [1, 0.85, 1]), o: 0.004 },
        { ...P('Head', 'torus', [0.13, 0.028], '#151515', [0, 0.14, 0], H), o: 0.004 },
        ...['#f2d16b', '#d7322b', '#2a4c9c', '#f5f0e0', '#43a047'].map((c, i) => ({ ...P('Head', 'torus', [0.065 - i * 0.011, 0.02 - i * 0.002], c, [0, 0.235 + i * 0.03, 0], H), o: 0.002 })),
        P('Head', 'sphere', [0.018], '#151515', [0, 0.39, 0]),
        ...(() => { const tor = rAtFn([[0, 0.12], [0.1, 0.18], [0.2, 0.215], [0.32, 0.19], [0.44, 0.135], [0.52, 0.115]]), cols = ['#f2d16b', '#e98a8a', '#9bc4e8', '#c6a6e0', '#f5f0e0', '#8fd0b0', '#f2a65a'], out = [];
          // h measured downward from the top of the chest (Spine space y = 0.45 - h)
          out.push(P('Chest', 'lathe', curve(0.25, [[0, 0.1], [0.4, 0.17], [1, 0.15]], 0.24), '#e9e3d4', 0, 0, [1, 1, 0.8]));
          out.push(P('Spine', 'lathe', curve(0.2, [[0, 0.15], [0.6, 0.105], [1, 0.1]], 0.2), '#e9e3d4', 0, 0, [1, 1, 0.8]));
          for (let i = 0; i < 12; i++) { const h = 0.03 + i * 0.04, y = 0.45 - h, r = tor(h / 0.52);
            out.push({ ...P(y >= 0.18 ? 'Chest' : 'Spine', 'torus', [r - 0.025, 0.033], cols[i % cols.length], [0, y >= 0.18 ? y - 0.18 : y, 0], H, [1, 0.82, 1]), o: 0.005 }); }
          return out; })(),
        { ...P('Hips', 'lathe', [[0.11, 0.12], [0.2, 0.08], [0.28, -0.0], [0.285, -0.08], [0.22, -0.15], [0.12, -0.15]], '#141414', 0, 0, [1, 1, 0.92]), o: 0.012 },
        ...mirL(
          { ...P('UpperArm_L', 'lathe', curve(0.3, [[0, 0.075], [0.4, 0.11], [1, 0.085]], 0.02), '#efe8d8'), o: 0.01 },
          { ...P('LowerArm_L', 'lathe', curve(0.26, [[0, 0.085], [0.4, 0.1], [0.85, 0.07], [1, 0.045]], 0.0), '#efe8d8'), o: 0.01 },
          P('LowerArm_L', 'torus', [0.045, 0.014], '#3a3a3a', [0, -0.25, 0], H),
          ...hand('Hand_L', '#fbfaf6'),
          { ...P('UpperLeg_L', 'lathe', curve(0.42, [[0, 0.11], [0.3, 0.135], [1, 0.125]], 0.02), '#efe8d8'), o: 0.012 },
          { ...P('LowerLeg_L', 'lathe', curve(0.42, [[0, 0.125], [0.5, 0.13], [0.85, 0.1], [1, 0.055]]), '#efe8d8'), o: 0.012 },
          P('LowerLeg_L', 'torus', [0.055, 0.016], '#3a3a3a', [0, -0.4, 0], H),
          P('Foot_L', 'sphere', [0.05], '#d7322b', [0, -0.028, 0.055], [0.08, 0, 0], [0.8, 0.55, 2.1])),
        P('Hand_R', 'cyl', [0.006, 0.006, 0.34], '#3f7a3a', [0, -0.02, 0.06], [0.4, 0, 0]),
        ...Array.from({ length: 5 }, (_, i) => { const a = i / 5 * PI * 2; return P('Hand_R', 'sphere', [0.028], '#e0506a', [Math.cos(a) * 0.03, 0.15 + Math.sin(a) * 0.03, 0.13], 0, [1, 1, 0.5]); }),
        P('Hand_R', 'sphere', [0.018], '#f4c430', [0, 0.15, 0.14]),
        P('Hand_R', 'sphere', [0.03], '#3f7a3a', [0.02, 0.02, 0.09], [0, 0, 0.6], [0.4, 1.4, 0.2]),
      ] },
    { id: 'spirale', name: 'Spirale', en: 'Spiral', series: 'black', scene: '9', dance: 'pirouette',
      note: 'From Schlemmer\'s costume sheet 6: black silk tights, a black velvet bodice with silver buttons and a black lacquered band at the waist, from which a flat spiral, like a ramp running out from the body, winds twice round the hips and widens as it falls past the thighs; flared cone cuffs on the forearms and a round halo headdress.',
      parts: [
        ...tights('#151518'),
        ...mask(FACE, 0.1), P('Head', 'hemi', [0.106], '#151518', [0, 0.13, -0.005], [-0.2, 0, 0]),
        P('Head', 'disc', [0.21, 0.012], '#24448c', [0, 0.17, -0.07], [PI / 2 - 0.2, 0, 0]),
        P('Head', 'torus', [0.21, 0.009], '#e8e6df', [0, 0.17, -0.07], [-0.2, 0, 0]),
        ...[0.17, 0.11, 0.05, -0.01].map((y) => P('Chest', 'sphere', [0.012], C.S, [0, y, 0.105])),
        P('Hips', 'cyl', [0.165, 0.18, 0.1], '#0b0b0d', [0, 0.06, 0], 0, [1, 1, 0.85]),
        P('Hips', 'helicoid', [0.155, 0.24, 0.52, 0.42, 2, 0.014, 0], '#24448c', [0, 0.02, 0]),
        P('Hips', 'spiral', [0.24, 0.52, 0.42, 2, 0, 0.008], '#e8e6df', [0, 0.02, 0]),
        ...mirL(P('LowerArm_L', 'cyl', [0.036, 0.09, 0.15], '#24448c', [0, -0.2, 0]), P('LowerArm_L', 'torus', [0.09, 0.007], '#e8e6df', [0, -0.275, 0], H)),
      ] },
    { id: 'scheiben', name: 'Scheibentänzer', en: 'Disc Dancer', series: 'black', scene: '10', dance: 'discus',
      note: 'A flat disc worn edge-on through the body, in the side plane: one half warm yellow in front, one half blue behind, split by a cut-out shaped to the dancer\'s profile and silver helmet, its edges lined in silver. A spear point rises above the helmet and each hand holds a silver ball with a long metal spike.',
      parts: [
        ...tights('#3b2422'),
        P('Head', 'sphere', [0.115], C.S, [0, 0.1, 0], 0, [0.9, 1.05, 1.08]),
        ...discParts(0.6, 0.11, 0.46, 0.165, '#f2b33a', '#7d9be6'),
        P('Spine', 'cyl', [0.007, 0.007, 0.16], C.S, [0, 0.82, 0]),
        P('Spine', 'cone', [0.035, 0.15], C.S, [0, 0.975, 0]),
        P('Spine', 'cone', [0.035, 0.06], C.S, [0, 0.87, 0], [PI, 0, 0]),
        ...sym(P('Hand_L', 'sphere', [0.058], C.S, [0, -0.05, 0]), P('Hand_L', 'cone', [0.028, 0.32], C.S, [0, -0.26, 0], [PI, 0, 0])),
      ] },
    { id: 'goldkugel', name: 'Goldkugel', en: 'Gold Ball (one of a pair)', series: 'black', scene: '11', dance: 'glide',
      note: 'From Schlemmer\'s costume sheet 1–2: a tall gold helmet (wider at the crown, like the Ball Hands head) over a metal face mask and a neck plate; a great gold ball for a body, worn with the arms held up inside; a gold skirt like the top of a sphere at the hips; and on each black leg three padded black balls (large at the hip, medium at the knee, small at the ankle) strung together by white cords, each leg one wide cone tilted so the tops meet in the middle and flare out, narrowing to the ankle.',
      parts: [
        ...tights('#151515', { torso: false, arms: false, foot: '#0b0b0b' }),
        P('Head', 'lathe', KH_HEAD, C.G, [0, -0.03, -0.025], 0, [1.3, 1.3, 1.17]),
        P('Head', 'half', [0.1], '#c5c9cf', [0, 0.11, 0.06], 0, [1, 1.15, 0.7]),
        P('Neck', 'disc', [0.15, 0.015], C.G, [0, 0.01, 0]),
        P('Spine', 'sphere', [0.3], C.G, [0, 0.14, 0], 0, [1.2, 0.85, 1]),
        P('Hips', 'lathe', Array.from({ length: 12 }, (_, i) => { const a = 0.08 + i / 11 * 0.72; return [0.62 * Math.sin(a), 0.62 * Math.cos(a) - 0.6]; }), C.G),
        ...mirL(
          { ...P('UpperLeg_L', 'sphere', [0.15], '#151515', [0.07, -0.06, 0], 0, [1.15, 0.9, 1]), o: 0.006 },
          { ...P('UpperLeg_L', 'sphere', [0.1], '#151515', [0.03, -0.42, 0]), o: 0.005 },
          { ...P('UpperLeg_L', 'sphere', [0.065], '#151515', [0.0, -0.8, 0]), o: 0.004 },
          ...Array.from({ length: 14 }, (_, i) => { const a = i / 14 * PI * 2, ca = Math.sin(a), cz = Math.cos(a);
            const pts = [[0.2, 0.06, 0.075], [0.15, -0.2, 0.05], [0.1, -0.45, 0.028], [0.07, -0.64, 0.012], [0.05, -0.8, 0]].map(([r, y, cx]) => [cx + ca * r, y, cz * r * 0.9]);
            return P('UpperLeg_L', 'tube', [pts, 0.005], '#f4f2ee'); }),
          P('UpperLeg_L', 'torus', [0.2, 0.006], '#f4f2ee', [0.075, 0.06, 0], H, [1, 0.9, 1]),
          P('UpperLeg_L', 'torus', [0.05, 0.006], '#f4f2ee', [0, -0.8, 0], H)),
      ] },
    { id: 'draht', name: 'Drahtfigur', en: 'Wire Figure', series: 'black', scene: '11', dance: 'wire',
      note: 'A black body suit piped with white beads along the arms and leg seams, arms held straight out to flat black paddle hands, a bushy coil of wire hoops round the head and a wide ring of hoops round the hips.',
      parts: [
        ...tights(C.K, { arms: false, legs: false }),
        P('Head', 'sphere', [0.1], C.K, [0, 0.1, 0], 0, [0.85, 1.15, 0.9]),
        ...Array.from({ length: 18 }, (_, i) => { const a = i / 18 * PI * 2;
          return P('Head', 'torus', [0.14 + 0.03 * Math.abs(Math.sin(a)), 0.004], '#d9dcdf', [Math.sin(a) * 0.08, 0.15 + 0.02 * Math.sin(i * 1.7), Math.cos(a) * 0.08], [0.15 * Math.sin(i), a - PI / 2, 0], [1, 0.8, 1]); }),
        ...Array.from({ length: 36 }, (_, i) => { const a = i / 36 * PI * 2;
          return P('Hips', 'torus', [0.24, 0.004], '#d9dcdf', [Math.sin(a) * 0.2, 0.05, Math.cos(a) * 0.2], [0.06 * Math.sin(i * 2.3), a - PI / 2, 0], [1, 0.9, 1]); }),
        ...sym(
          P('UpperArm_L', 'lathe', AN.uarm, C.K, 0, 0, [1.05, 1, 1.05]),
          P('LowerArm_L', 'lathe', AN.farm, C.K, 0, 0, [1.05, 1, 1.05]),
          P('Hand_L', 'sphere', [0.06], C.K, [0, -0.07, 0], 0, [0.35, 1.5, 1.2]),
          P('UpperLeg_L', 'lathe', AN.thigh, C.K),
          P('LowerLeg_L', 'lathe', AN.calf, C.K),
          P('Foot_L', 'box', [0.075, 0.05, 0.2], C.K, [0, -0.03, 0.05]),
          ...Array.from({ length: 7 }, (_, i) => P('UpperArm_L', 'sphere', [0.012], C.W, [-0.046, -0.02 - i * 0.04, 0])),
          ...Array.from({ length: 7 }, (_, i) => P('LowerArm_L', 'sphere', [0.011], C.W, [-0.04, -0.02 - i * 0.037, 0])),
          ...Array.from({ length: 10 }, (_, i) => P('UpperLeg_L', 'sphere', [0.012], C.W, [0.066 - i * 0.0015, -0.02 - i * 0.042, 0])),
          ...Array.from({ length: 10 }, (_, i) => P('LowerLeg_L', 'sphere', [0.011], C.W, [0.05 - i * 0.0012, -0.02 - i * 0.04, 0])),
        ),
      ] },
    { id: 'abstrakte', name: 'Der Abstrakte', en: 'The Abstract', series: 'black', scene: '12', dance: 'abstract', idle: 'abstractIdle',
      note: 'From Schlemmer\'s costume sheet 3, made to be seen from the front. The head is a cream cone on the right, a red ball on the left and a silver band between them, with one staring eye. A pale sphere sits on a black body. The right hand holds a cream bell with a dark ball and a silver spike; the left grips a gold club. The right leg is a single huge padded cream cone edged with black piping and red scallops; the left is thin and black, shielded by a black half-cone at the thigh.',
      parts: [
        // head: cream cone (figure's right), red ball (left), silver frame between, one eye
        P('Neck', 'lathe', AN.neck, C.K),
        P('Neck', 'torus', [0.075, 0.028], '#55575c', [0, 0.0, 0], H, [1, 0.9, 1]),
        P('Head', 'lathe', [[0, 0.34], [0.014, 0.3], [0.04, 0.22], [0.068, 0.13], [0.09, 0.06], [0.1, 0], ...Array.from({ length: 8 }, (_, i) => { const a = PI / 2 + (i + 1) / 8 * PI / 2; return [Math.max(0.1 * Math.sin(a), 1e-4), 0.1 * Math.cos(a)]; })], '#efe6cf', [-0.025, 0.09, 0.005], [0.1, 0, 0.1], [0.75, 1, 1]),
        P('Head', 'sphere', [0.095], '#d63a24', [0.055, 0.11, -0.012]),
        P('Head', 'torus', [0.107, 0.016, PI], '#c5c9cf', [0.012, 0.11, 0.0], [0, -PI / 2, -PI / 2], [1, 1, 0.55]),
        P('Head', 'cyl', [0.016, 0.016, 0.22], '#c5c9cf', [0.012, 0.11, -0.0], 0, [0.55, 1, 1]),
        P('Head', 'disc', [0.03, 0.01], C.W, [-0.035, 0.135, 0.082], [PI / 2, -0.25, 0]),
        P('Head', 'torus', [0.03, 0.006], C.K, [-0.036, 0.135, 0.087], [0, -0.25, 0]),
        P('Head', 'sphere', [0.013], C.K, [-0.037, 0.135, 0.09]),
        // body
        P('Chest', 'lathe', AN.chest, C.K, 0, 0, [1.05, 1, 0.78]),
        P('Spine', 'lathe', AN.spine, C.K, 0, 0, [1.05, 1, 0.78]),
        P('Hips', 'lathe', AN.hips, C.K, 0, 0, [1, 1, 0.78]),
        P('Spine', 'sphere', [0.235], '#a9adb3', [0, 0.17, 0.05]),
        
        // arms
        ...sym(P('UpperArm_L', 'lathe', AN.uarm, C.K, 0, 0, [1.15, 1, 1.15]), P('LowerArm_L', 'lathe', AN.farm, C.K, 0, 0, [1.15, 1, 1.15])),
        // right hand: cream bell, dark ball, silver spike
        P('Hand_R', 'sphere', [0.045], C.K, [0, -0.01, 0]),
        P('Hand_R', 'lathe', [[0.032, 0.0], [0.045, -0.05], [0.08, -0.11], [0.13, -0.16], [0.152, -0.185], [0.14, -0.195]], '#efe6cf'),
        P('Hand_R', 'sphere', [0.07], '#3a2a5a', [0, -0.155, 0]),
        P('Hand_R', 'cone', [0.03, 0.27], '#c5c9cf', [0, -0.33, 0], [PI, 0, 0]),
        // left hand: black ball and gold club (perpendicular to the forearm)
        { ...P('LowerArm_L', 'cyl', [0.05, 0.085, 0.24], '#101012', [0, -0.13, 0]), o: 0.003 },
        P('Hand_L', 'sphere', [0.045], C.K, [0, -0.03, 0]),
        P('Hand_L', 'lathe', [[0, -0.06], [0.022, -0.04], [0.026, 0.06], [0.044, 0.2], [0.05, 0.29], [0.036, 0.36], [0, 0.38]], '#c5c9cf', [0, -0.02, 0], [PI, 0, 0]),
        // right leg: one rigid padded cone, hip to ankle, with black piping and red scallops on its outer edge
        { ...P('UpperLeg_R', 'lathe', ABS_LEG, '#efe6cf', [-0.03, 0, 0], [0, 0, 0.04]), o: 0.012 },
        P('UpperLeg_R', 'tube', [ABS_LEG.filter(([r]) => r > 0.03).map(([r, y]) => [-0.03 - r - 0.004, y, -0.02]), 0.014], C.K),
        ...ABS_LEG.slice(2, -2).flatMap(([r0, y0], i) => { const [r1, y1] = ABS_LEG[i + 3]; const out = [];
          for (let k = 0; k < 2; k++) { const t = (k + 0.5) / 2, r = r0 + (r1 - r0) * t, y = y0 + (y1 - y0) * t;
            out.push(P('UpperLeg_R', 'sphere', [0.034], '#d63a24', [-0.03 - r - 0.022, y, -0.03], 0, [0.6, 1, 0.45])); } return out; }),
        P('LowerLeg_R', 'lathe', AN.calf, C.K),
        // left leg: thin black with a black half-cone thigh shield
        P('UpperLeg_L', 'lathe', AN.thigh, C.K),
        P('UpperLeg_L', 'lathe', [[0, 0.1], [0.08, 0.08], [0.125, 0.02], [0.125, -0.12], [0.1, -0.27], [0.06, -0.4], [0, -0.44]], '#121214', [0.02, 0, 0.02]),
        P('LowerLeg_L', 'lathe', AN.calf, C.K),
        P('Foot_R', 'sphere', [0.06], '#d63a24', [0, -0.03, 0.04], 0, [1, 0.6, 1.7]),
        P('Foot_L', 'sphere', [0.055], '#2a4c9c', [0, -0.03, 0.04], 0, [1, 0.6, 1.7]),
      ] },
  ];

  // ---------- dances: per-frame bone rotations ----------
  const mech = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.45);
  const DANCES = {
    march(t) { const w = t * PI * 2, s = mech(Math.sin(w)), s2 = Math.sin(w);
      return { pos: [0, 0.95 - 0.03 * Math.abs(s2), 0], hips: [0, 0.12 * s, 0], b: {
        UpperLeg_L: [-0.55 * s, 0, 0], UpperLeg_R: [0.55 * s, 0, 0], LowerLeg_L: [0.8 * Math.max(0, s), 0, 0], LowerLeg_R: [0.8 * Math.max(0, -s), 0, 0],
        UpperArm_L: [0.6 * s, 0, 0.15], UpperArm_R: [-0.6 * s, 0, -0.15], LowerArm_L: [-0.5, 0, 0], LowerArm_R: [-0.5, 0, 0],
        Head: [0, 0.25 * mech(Math.sin(w * 0.5)), 0], Spine: [0, -0.1 * s, 0] } }; },
    spin(t) { const w = t * PI * 2, k = Math.sin(w * 2);
      return { pos: [0, 0.95 + 0.025 * k, 0], hips: [0, w, 0], b: {
        UpperArm_L: [0, 0, 1.35 + 0.2 * k], UpperArm_R: [0, 0, -1.35 - 0.2 * k], LowerArm_L: [0, 0, 0.2], LowerArm_R: [0, 0, -0.2],
        UpperLeg_L: [-0.15 * k, 0, 0.05], UpperLeg_R: [0.15 * k, 0, -0.05], LowerLeg_L: [0.2 * Math.max(0, k), 0, 0], LowerLeg_R: [0.2 * Math.max(0, -k), 0, 0],
        Head: [0, -0.4 * Math.sin(w), 0], Chest: [0, 0, 0.1 * Math.sin(w * 2)] } }; },
    pirouette(t) { const e = t < 0.5 ? 0 : (1 - Math.cos((t - 0.5) * 2 * PI)) / 2, up = Math.sin(t * PI);
      const turn = t < 0.5 ? 0 : ((t - 0.5) * 2) ** 2 * (3 - 2 * (t - 0.5) * 2) * PI * 2;
      return { pos: [0, 0.95 + 0.03 * up, 0], hips: [0, turn, 0], b: {
        UpperArm_L: [0, 0, 0.5 + 2.2 * up], UpperArm_R: [0, 0, -0.5 - 2.2 * up], LowerArm_L: [0, 0, 0.4 * up], LowerArm_R: [0, 0, -0.4 * up],
        UpperLeg_R: [-1.0 * up, 0, -0.5 * up], LowerLeg_R: [2.0 * up, 0, 0], Foot_L: [0.5 * up, 0, 0], Head: [0.1 * up - 0.1 * e, 0, 0], Spine: [-0.05 * up, 0, 0] } }; },
    bounce(t) { const w = t * PI * 2, k = (1 - Math.cos(w * 2)) / 2;
      return { pos: [0, 0.95 - 0.09 * k, 0], hips: [0, 0.45 * Math.sin(w), 0], b: {
        UpperLeg_L: [-0.4 * k, 0, 0.1 * k], UpperLeg_R: [-0.4 * k, 0, -0.1 * k], LowerLeg_L: [0.8 * k, 0, 0], LowerLeg_R: [0.8 * k, 0, 0], Foot_L: [-0.4 * k, 0, 0], Foot_R: [-0.4 * k, 0, 0],
        UpperArm_L: [0, 0, 0.4 + 1.6 * (1 - k)], UpperArm_R: [0, 0, -0.4 - 1.6 * (1 - k)], LowerArm_L: [0, 0, 0.6 * (1 - k)], LowerArm_R: [0, 0, -0.6 * (1 - k)],
        Head: [0, 0, 0.25 * Math.sin(w)] } }; },
    sway(t) { const w = t * PI * 2, s = Math.sin(w);
      return { pos: [0.06 * s, 0.95, 0], hips: [0, 0, 0.08 * s], b: {
        Spine: [0, 0, -0.12 * s], Chest: [0, 0.2 * s, -0.08 * s], Head: [0, -0.2 * s, 0.15 * s],
        UpperArm_L: [-0.3, 0, 0.6 + 0.5 * s], UpperArm_R: [-0.3, 0, -0.6 + 0.5 * s], LowerArm_L: [-0.7, 0, 0], LowerArm_R: [-0.7, 0, 0],
        UpperLeg_L: [0, 0, -0.08 * s], UpperLeg_R: [0, 0, -0.08 * s], Foot_L: [0, 0, 0.08 * s], Foot_R: [0, 0, 0.08 * s] } }; },
    robot(t) { const st = 8, i = Math.floor(t * st), f = t * st - i, e = f < 0.35 ? (1 - Math.cos(f / 0.35 * PI)) / 2 : 1, u = (i + e) / st, w = u * PI * 2, s = Math.sin(w), c = Math.cos(w);
      return { pos: [0, 0.95 - 0.03 * Math.abs(Math.sin(w * 2)), 0], hips: [0, 0.6 * s, 0], b: {
        UpperArm_L: [-1.5 * Math.max(0, s), 0, 0.2 + 1.2 * Math.max(0, -s)], UpperArm_R: [-1.5 * Math.max(0, -s), 0, -0.2 - 1.2 * Math.max(0, s)],
        LowerArm_L: [-1.4 * Math.max(0, c), 0, 0], LowerArm_R: [-1.4 * Math.max(0, -c), 0, 0],
        Head: [0, -0.7 * s, 0], Chest: [0, -0.3 * s, 0],
        UpperLeg_L: [-0.5 * Math.max(0, c), 0, 0.1], UpperLeg_R: [-0.5 * Math.max(0, -c), 0, -0.1], LowerLeg_L: [0.9 * Math.max(0, c), 0, 0], LowerLeg_R: [0.9 * Math.max(0, -c), 0, 0] } }; },
    glide(t) { const w = t * PI * 2, s = Math.sin(w);
      return { pos: [0, 0.95 + 0.01 * Math.sin(w * 2), 0], hips: [0, 0.7 * s, 0], b: {
        UpperLeg_L: [-0.1 * Math.sin(w * 2), 0, 0], UpperLeg_R: [0.1 * Math.sin(w * 2), 0, 0],
        UpperArm_L: [-0.2, 0, 0.5 + 0.35 * s], UpperArm_R: [-0.2, 0, -0.5 + 0.35 * s], LowerArm_L: [-0.5, 0, 0], LowerArm_R: [-0.5, 0, 0],
        Head: [0, -0.35 * s, 0.1 * s], Chest: [0, 0.15 * s, 0] } }; },
    waddle(t) { const w = t * PI * 2, s = Math.sin(w);
      return { pos: [0, 0.95 - 0.025 * Math.abs(Math.cos(w)), 0], hips: [0, 0.18 * s, 0.06 * s], b: {
        UpperLeg_L: [-0.3 * Math.max(0, s), 0, 0], UpperLeg_R: [-0.3 * Math.max(0, -s), 0, 0], LowerLeg_L: [0.45 * Math.max(0, s), 0, 0], LowerLeg_R: [0.45 * Math.max(0, -s), 0, 0],
        Spine: [0, -0.1 * s, -0.04 * s], Head: [0, 0.3 * mech(Math.sin(w * 0.5)), 0.08 * s] } }; },
    goalpost(t) { const w = t * PI * 2, k = (1 - Math.cos(w * 2)) / 2, s = Math.sin(w);
      return { pos: [0, 0.95 - 0.1 * k, 0], hips: [0, 0.35 * s, 0], b: {
        UpperArm_L: [0, 0, 1.45 + 0.15 * k], UpperArm_R: [0, 0, -1.45 - 0.15 * k], LowerArm_L: [0, 0, 1.5 - 0.3 * k], LowerArm_R: [0, 0, -1.5 + 0.3 * k],
        UpperLeg_L: [-0.45 * k, 0, 0.3 * k], UpperLeg_R: [-0.45 * k, 0, -0.3 * k], LowerLeg_L: [0.9 * k, 0, 0], LowerLeg_R: [0.9 * k, 0, 0], Foot_L: [-0.45 * k, 0, 0], Foot_R: [-0.45 * k, 0, 0],
        Head: [0, -0.3 * s, 0.15 * s], Chest: [0, -0.15 * s, 0] } }; },
    wire(t) { const w = t * PI * 2, s = Math.sin(w);
      return { pos: [0, 0.95, 0], hips: [0, 0.6 * s, 0], b: {
        UpperArm_L: [0, 0, 1.5 + 0.12 * Math.sin(w * 2)], UpperArm_R: [0, 0, -1.5 + 0.12 * Math.sin(w * 2)], LowerArm_L: [0, 0, 0.1 * Math.sin(w * 2 + 1)], LowerArm_R: [0, 0, 0.1 * Math.sin(w * 2 + 1)],
        Hand_L: [0, 0.4 * s, 0], Hand_R: [0, -0.4 * s, 0], UpperLeg_L: [0, 0, 0.06], UpperLeg_R: [0, 0, -0.06], Head: [0, -0.3 * s, 0], Chest: [0, -0.2 * s, 0.05 * s] } }; },
    abstract(t) { const w = t * PI * 2, s = Math.sin(w), k = (1 - Math.cos(w * 2)) / 2;
      return { pos: [0.03 * s, 0.95 - 0.03 * k, 0], hips: [0, 0.12 * s, 0.04 * s], b: {
        UpperArm_R: [-0.1, 0, -0.55 - 0.2 * k], LowerArm_R: [-0.25, 0, -0.15], Hand_R: [0, 0, -0.3],
        UpperArm_L: [0, 0, 2.35 + 0.15 * s], LowerArm_L: [0, 0, 1.05 + 0.25 * s],
        UpperLeg_R: [0, 0, -0.06 - 0.1 * k], Foot_R: [0, 0, 0.06 + 0.1 * k],
        UpperLeg_L: [-0.15 * k, 0, 0.05 + 0.1 * k], LowerLeg_L: [0.3 * k, 0, 0],
        Head: [0, -0.25 * s, 0.06 * s], Chest: [0, 0, -0.05 * s] } }; },
    abstractIdle(t) { const f = DANCES.abstract(t); const s = Math.sin(t * PI * 2);
      return { pos: [0, 0.95 + 0.004 * s, 0], hips: [0, 0, 0], b: { ...f.b, UpperArm_L: [0, 0, 2.35], LowerArm_L: [0, 0, 1.05], UpperArm_R: [-0.1, 0, -0.55], UpperLeg_R: [0, 0, -0.06], UpperLeg_L: [0, 0, 0.05], LowerLeg_L: [0, 0, 0], Foot_R: [0, 0, 0.06], Head: [0, 0.1 * s, 0], Chest: [0, 0, 0] } }; },
    discus(t) { const w = t * PI * 2, s = Math.sin(w);
      return { pos: [0, 0.95 - 0.02 * Math.abs(s), 0], hips: [0, 1.15 + 0.35 * Math.sin(w * 0.5 + 0.5), 0], b: {
        UpperArm_L: [-0.9 - 1.5 * s, 0, 0.15], UpperArm_R: [-0.9 + 1.5 * s, 0, -0.15], LowerArm_L: [-0.2, 0, 0], LowerArm_R: [-0.2, 0, 0],
        UpperLeg_L: [-0.35 * s, 0, 0], UpperLeg_R: [0.35 * s, 0, 0], LowerLeg_L: [0.3 * Math.max(0, s), 0, 0], LowerLeg_R: [0.3 * Math.max(0, -s), 0, 0],
        Head: [0, 0.2 * s, 0] } }; },
    diver(t) { const w = t * PI * 2, s = Math.sin(w), kick = Math.max(0, Math.sin(w * 2 - 0.6)), A = s > 0 ? kick : 0, B = s <= 0 ? kick : 0;
      return { pos: [0, 0.95 - 0.05 * B + 0.04 * Math.max(0, Math.sin(w * 4)), 0], hips: [0, 1.1 * Math.sin(w * 2 + 0.4), 0.08 * s], b: {
        UpperLeg_R: [1.2 * A, 0, -0.1 * A], LowerLeg_R: [0.3 * A, 0, 0], Spine: [0.3 * A, 0, 0], Chest: [0.15 * A, -0.25 * s, 0],
        UpperLeg_L: [-0.55 * B, 0, 0.15 * B], LowerLeg_L: [0.9 * B, 0, 0],
        Head: [0.1 * A, 0.3 * Math.sin(w * 2), 0.25 * s] } }; },
    robotStiff(t) { const f = DANCES.robot(t), b = { ...f.b }; delete b.LowerLeg_L; delete b.LowerLeg_R;
      b.UpperLeg_L = [-0.25 * Math.max(0, Math.sin(t * PI * 2)), 0, 0.05]; b.UpperLeg_R = [-0.25 * Math.max(0, -Math.sin(t * PI * 2)), 0, -0.05];
      return { ...f, b }; },
    idle(t) { const w = t * PI * 2, s = Math.sin(w);
      return { pos: [0, 0.95 + 0.005 * s, 0], hips: [0, 0, 0], b: {
        Chest: [-0.03 * s, 0, 0], Head: [0.04 * s, 0.15 * Math.sin(w * 0.5), 0], UpperArm_L: [0, 0, 0.1 + 0.04 * s], UpperArm_R: [0, 0, -0.1 - 0.04 * s] } }; },
  };

  function makeClip(name, fn, dur = 4, frames = 96) {
    const times = [], vals = {}, pos = [];
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const [n] of BONES) vals[n] = [];
    for (let i = 0; i <= frames; i++) {
      const t = i / frames, f = fn(t % 1 === 0 && i === frames ? 1 : t);
      times.push(t * dur); pos.push(...f.pos);
      for (const [n] of BONES) {
        const r = n === 'Hips' ? f.hips : (f.b[n] || [0, 0, 0]);
        q.setFromEuler(e.set(r[0], r[1], r[2], 'YXZ'));
        const a = vals[n], L = a.length;
        if (L >= 4 && a[L - 4] * q.x + a[L - 3] * q.y + a[L - 2] * q.z + a[L - 1] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        a.push(q.x, q.y, q.z, q.w);
      }
    }
    const tracks = [new THREE.VectorKeyframeTrack('Hips.position', times, pos)];
    for (const [n] of BONES) tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, vals[n]));
    return new THREE.AnimationClip(name, dur, tracks);
  }

  // ---------- organic surface: a smooth, fixed noise field pushes vertices in and out ----------
  const SOFTABLE = new Set(['sphere', 'lathe', 'cyl', 'torus', 'hx', 'hlathe', 'pillow', 'hemi', 'half']);
  const NZ = Array.from({ length: 7 }, (_, i) => { const u = Math.sin(i * 12.9898) * 43758.5453, v = Math.sin(i * 78.233) * 12543.123;
    const th = (u - Math.floor(u)) * PI * 2, ph = Math.acos(2 * (v - Math.floor(v)) - 1);
    return [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th), 9 + i * 4.3, i * 1.7]; });
  function organic(g, amp) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let n = 0; for (const [dx, dy, dz, f, ph] of NZ) n += Math.sin((x * dx + y * dy + z * dz) * f + ph);
      n /= NZ.length / 1.6;
      let ex = x, ey = y * 0.35, ez = z; const L = Math.hypot(ex, ey, ez) || 1;
      p.setXYZ(i, x + ex / L * amp * n, y + ey / L * amp * n, z + ez / L * amp * n);
    }
    g.computeVertexNormals();
  }

  // ---------- build one rigged character ----------
  function build(def) {
    const bones = {}, list = [];
    for (const [n, par, o] of BONES) {
      const b = new THREE.Bone(); b.name = n; b.position.set(o[0], o[1], o[2]);
      bones[n] = b; list.push(b); if (par) bones[par].add(b);
    }
    const chains = [];
    for (const ch of def.chains || []) ch.list.forEach((c, ci) => {
      const segL = ch.len / ch.segs, dir = new THREE.Vector3(...c.dir).normalize(), cb = [];
      let par = bones[ch.parent];
      for (let k = 0; k < ch.segs; k++) { const b = new THREE.Bone(); b.name = `${ch.name}_${String(ci).padStart(2, '0')}_${k}`;
        if (k === 0) b.position.set(...c.root); else b.position.copy(dir).multiplyScalar(segL);
        par.add(b); list.push(b); cb.push(b); par = b; }
      chains.push({ bones: cb, dir, segL, root: new THREE.Vector3(...c.root), parentBone: bones[ch.parent], r: ch.r, color: c.color, tip: ch.tip });
    });
    const group = new THREE.Group(); group.name = def.name;
    group.add(bones.Hips); group.updateMatrixWorld(true);

    const mats = [], mkey = {}, chunks = [];
    for (const pt of def.parts) {
      let g = geo(pt.s, pt.a);
      const ok = pt.o !== undefined ? pt.o : (SOFTABLE.has(pt.s) && !METAL.has(pt.c) && !(pt.s === 'sphere' && pt.a[0] < 0.035) ? 0.0035 : 0);
      if (ok > 0) organic(g, ok);
      if (g.index) g = g.toNonIndexed();
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...(pt.p || [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(pt.r || [0, 0, 0]))),
        new THREE.Vector3(...(pt.sc || [1, 1, 1])));
      const bone = bones[pt.b]; if (!bone) throw new Error('bone ' + pt.b);
      g.applyMatrix4(bone.matrixWorld.clone().multiply(m));
      const ds = DOUBLE.has(pt.s), k = pt.c + (ds ? 'd' : '');
      if (mkey[k] === undefined) {
        const metal = METAL.has(pt.c);
        const mat = new THREE.MeshStandardMaterial({ color: pt.c, roughness: metal ? 0.28 : 0.62, metalness: metal ? 0.9 : 0.02, side: ds ? THREE.DoubleSide : THREE.FrontSide });
        mat.name = def.id + '_' + pt.c.slice(1) + (ds ? '_2s' : '');
        mkey[k] = mats.length; mats.push(mat);
      }
      chunks.push({ g, bi: list.indexOf(bone), mi: mkey[k] });
    }
    for (const ch of chains) {
      const L = ch.segL * ch.bones.length, r = ch.r, pts = [new THREE.Vector2(0, 0)];
      for (let i = 0; i <= 22; i++) pts.push(new THREE.Vector2(r * (i === 0 ? 0.8 : 1), -i / 22 * (L - r)));
      for (let i = 1; i <= 6; i++) { const a = i / 6 * PI / 2; pts.push(new THREE.Vector2(Math.max(r * Math.cos(a), 1e-4), -(L - r) - r * Math.sin(a))); }
      let g = new THREE.LatheGeometry(pts, 12); organic(g, 0.003); g = g.toNonIndexed();
      const pa = g.attributes.position, n = pa.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), N = ch.bones.length;
      for (let i = 0; i < n; i++) {
        const u = Math.min(N - 1e-3, Math.max(0, -pa.getY(i) / ch.segL)), k = Math.floor(u), f = u - k;
        let a = k, b = k, wa = 1;
        if (f < 0.5 && k > 0) { a = k - 1; b = k; wa = 0.5 - f; } else if (f >= 0.5 && k < N - 1) { a = k; b = k + 1; wa = 1.5 - f; }
        si[i * 4] = list.indexOf(ch.bones[a]); si[i * 4 + 1] = list.indexOf(ch.bones[b]); sw[i * 4] = wa; sw[i * 4 + 1] = 1 - wa;
      }
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), ch.dir);
      g.applyMatrix4(ch.parentBone.matrixWorld.clone().multiply(new THREE.Matrix4().compose(ch.root, q, new THREE.Vector3(1, 1, 1))));
      const k = ch.color + 'c';
      if (mkey[k] === undefined) { const mat = new THREE.MeshStandardMaterial({ color: ch.color, roughness: 0.85, metalness: 0 }); mat.name = def.id + '_fringe_' + ch.color.slice(1); mkey[k] = mats.length; mats.push(mat); }
      chunks.push({ g, si, sw, mi: mkey[k] });
      if (ch.tip) {
        let tg = new THREE.SphereGeometry(ch.tip.r, 12, 9); tg.translate(0, -L - ch.tip.r * 0.4, 0); tg = tg.toNonIndexed();
        const tn = tg.attributes.position.count, tsi = new Uint16Array(tn * 4), tsw = new Float32Array(tn * 4), last = list.indexOf(ch.bones[N - 1]);
        for (let i = 0; i < tn; i++) { tsi[i * 4] = last; tsw[i * 4] = 1; }
        tg.applyMatrix4(ch.parentBone.matrixWorld.clone().multiply(new THREE.Matrix4().compose(ch.root, q, new THREE.Vector3(1, 1, 1))));
        const tk = ch.tip.color + 'c';
        if (mkey[tk] === undefined) { const mat = new THREE.MeshStandardMaterial({ color: ch.tip.color, roughness: 0.6, metalness: 0 }); mat.name = def.id + '_tip'; mkey[tk] = mats.length; mats.push(mat); }
        chunks.push({ g: tg, si: tsi, sw: tsw, mi: mkey[tk] });
      }
    }
    chunks.sort((a, b) => a.mi - b.mi);
    let n = 0; for (const c of chunks) n += c.g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const geom = new THREE.BufferGeometry();
    let o = 0, gs = 0, gm = chunks[0].mi;
    const parts = [];   // film change: every costume part (vertex range, bones, size), so a figure can assemble from its parts
    for (const c of chunks) {
      if (c.mi !== gm) { geom.addGroup(gs, o - gs, gm); gs = o; gm = c.mi; }
      const cn = c.g.attributes.position.count;
      c.g.computeBoundingSphere();
      const used = c.si ? [...new Set(Array.from(c.si).filter((x, i) => c.sw[i] > 0))] : [c.bi];
      parts.push({ start: o, count: cn, bones: used, centre: c.g.boundingSphere.center.clone(), r: c.g.boundingSphere.radius, mi: c.mi });
      pos.set(c.g.attributes.position.array, o * 3); nor.set(c.g.attributes.normal.array, o * 3);
      if (c.si) { si.set(c.si, o * 4); sw.set(c.sw, o * 4); } else for (let i = 0; i < cn; i++) { si[(o + i) * 4] = c.bi; sw[(o + i) * 4] = 1; }
      o += cn;
    }
    geom.addGroup(gs, o - gs, gm);
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geom.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geom.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geom.computeBoundingSphere();
    const mesh = new THREE.SkinnedMesh(geom, mats);
    mesh.name = def.id + '_mesh'; mesh.castShadow = true;
    // cull per cube face with a generous fixed sphere (the bind pose, padded for reaching limbs and props)
    mesh.boundingSphere = geom.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.8;
    group.add(mesh); group.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(list));
    const clips = [makeClip('Dance', DANCES[def.dance]), makeClip('Idle', DANCES[def.idle || 'idle'])];
    group.animations = clips;
    return { group, mesh, clips, bones, chains, parts };
  }

  return { FIGS, build, BONES, DANCES };
}
