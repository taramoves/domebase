// I. Colour and composition, after Josef Albers (shots 01–06), plus the colour fields that return in 27, 32, 33.
// A composition is a list of flat rectangles in dome coordinates. Shots move between compositions by
// morphing rectangles that share an id, so shapes rearrange themselves instead of cutting.
import { clamp, lerp, ease, smooth, seg, hash, mixHex, dirFromDisk, azel, TAU } from '../util.js';
import { SHOTS, shotIndex } from '../score.js';

export const COL = { yellow: '#f2c230', blue: '#24409a', white: '#f4f1ea', black: '#0b0b0c', grey: '#8a8a8a', red: '#c63a2f' };
const ground = (c, id = 'g') => ({ id, x: 0, y: 0, w: 2.4, h: 2.4, c });
const sq = (id, x, y, s, c) => ({ id, x, y, w: s, h: s, c });
const split = (cl, cr) => [{ id: 'gl', x: -0.6, y: 0, w: 1.2, h: 2.4, c: cl }, { id: 'gr', x: 0.6, y: 0, w: 1.2, h: 2.4, c: cr }];

// ---------- Homage to the Square: nested squares that can zoom forever ----------
const Q = 0.66, S0 = 1.5;
export const HOMAGE = {
  yellow: ['#c7861f', '#e0a93a', '#efc768', '#f6e3a4'],
  cool: ['#1d3757', '#386987', '#79a3a6', '#c4d6c2'],
  warm: ['#6e2418', '#b44a26', '#e07f35', '#f1c06a'],
  grey: ['#4f5a61', '#7f8582', '#ada692', '#d9cfb6'],
  clash: ['#2b6f4d', '#d24a3a', '#e8b4bd', '#f0dfa2'],
};
/** levels k >= 1 are squares of size Z*S0*Q^(k-1); inner squares sit lower (toward the front), as in Albers */
export function homage(cols, { Z = 1, L = [0, 0.3], k0 = 0, prefix = 'L', emerge = null } = {}) {
  const out = [];
  let g = k0; for (let k = k0 + 1; k < k0 + cols.length; k++) if (Z * S0 * Q ** (k - 1) >= 3.2) g = k;   // biggest square that covers the dome becomes the ground
  out.push({ ...ground(cols[g - k0]), id: prefix + g });
  for (let k = g + 1; k < k0 + cols.length; k++) {
    const e = emerge ? emerge(k) : 1; if (e <= 0) continue;
    const s = Z * S0 * Q ** (k - 1) * e;
    out.push({ id: prefix + k, x: L[0], y: L[1] - 0.25 * s, w: s, h: s, c: cols[k - k0] });
  }
  return out;
}

// ---------- drawing and morphing ----------
export function drawRects(c, rects, alpha = 1) {
  for (const r of rects) {
    if (r.w <= 0 || r.h <= 0) continue;
    c.globalAlpha = alpha * (r.a ?? 1); c.fillStyle = r.c;
    if (r.round) { c.beginPath(); c.roundRect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h, r.round * Math.min(r.w, r.h) / 2); c.fill(); }
    else c.fillRect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h);
  }
  c.globalAlpha = 1;
}
/** morph A -> B: shared ids glide (staggered), others shrink away / grow in */
export function morph(A, B, t, stagger = 0.35) {
  if (t <= 0) return A; if (t >= 1) return B;
  const byA = new Map(A.map((r) => [r.id, r])), byB = new Map(B.map((r) => [r.id, r])), out = [];
  const lt = (id, i) => ease(seg(t, stagger * hash(i, id.length, id.charCodeAt(id.length - 1)), stagger * hash(i, id.length, id.charCodeAt(id.length - 1)) + 1 - stagger));
  A.forEach((r, i) => { if (!byB.has(r.id)) { const k = 1 - lt(r.id, i); if (k > 0) out.push({ ...r, w: r.w * k, h: r.h * k }); } });
  B.forEach((r, i) => {
    const a = byA.get(r.id), k = lt(r.id, i);
    if (!a) { out.push({ ...r, w: r.w * k, h: r.h * k }); return; }
    out.push({ id: r.id, x: lerp(a.x, r.x, k), y: lerp(a.y, r.y, k), w: lerp(a.w, r.w, k), h: lerp(a.h, r.h, k), c: mixHex(a.c, r.c, k), a: lerp(a.a ?? 1, r.a ?? 1, k), round: lerp(a.round || 0, r.round || 0, k) });
  });
  return out;
}

// ---------- 01: plates ----------
const PLATES = [
  [ground(COL.blue), sq('a', 0, 0, 0.62, COL.yellow)],
  [ground(COL.yellow), sq('a', 0, 0, 0.62, COL.blue)],
  [...split(COL.white, COL.black), sq('a', -0.5, 0, 0.34, COL.grey), sq('b', 0.5, 0, 0.34, COL.grey)],
  [...split('#e8732a', '#2d5aa8'), sq('a', -0.5, 0, 0.34, '#9a8b88'), sq('b', 0.5, 0, 0.34, '#9a8b88')],
  [...split('#f0d34a', '#4d2a63'), sq('a', -0.5, 0, 0.34, '#a8793f'), sq('b', 0.5, 0, 0.34, '#a8793f')],
  [...split('#3b2a5a', '#ead27a'), sq('a', -0.5, 0, 0.34, '#b99266'), sq('b', 0.5, 0, 0.34, '#8c6a48')],   // two colours made to look alike
  homage(HOMAGE.yellow),
  homage(HOMAGE.cool),
];
const NP = PLATES.length;
function plate(u) { const k = Math.min(NP - 1e-6, u * NP), i = Math.floor(k), f = k - i; return { i, f }; }

// ---------- 02: expansion (zoom into the nested squares; new colours come from within) ----------
const SEQ = [...HOMAGE.cool, '#e8d9a0', '#e0a93a', '#c7561f', '#8e2a2a', '#3c1f3d', '#d9cfb6', '#f6e3a4'];
const z02 = (u) => 4 * ease(u);
function zoomComp(z) {
  const Z = Q ** -z;
  return homage(SEQ, { Z, emerge: (k) => smooth(seg(z - (k - 4), 0, 0.6)) });
}
// scraps of colour: little interaction-of-colour swatches around the dome
const SCRAPS = Array.from({ length: 12 }, (_, i) => {
  const az = (i / 12) * TAU + 0.3 * hash(i, 1), r = 0.6 + 0.25 * hash(i, 2), [x, y] = [Math.sin(az) * r, Math.cos(az) * r];
  const pal = ['#e8b4bd', '#2b6f4d', '#f0dfa2', '#d24a3a', '#5cb8d6', '#7b5ea7', '#f2c230', '#24409a', '#ada692', '#e07f35'];
  return { az, r, x, y, s: 0.08 + 0.08 * hash(i, 3), co: pal[i % pal.length], ci: pal[(i * 3 + 4) % pal.length], at: 0.35 + 0.55 * i / 12 };
});
function scraps(u, drift = 0, out = []) {
  SCRAPS.forEach((s, i) => {
    const k = smooth(seg(u, s.at, s.at + 0.08)); if (k <= 0) return;
    const az = s.az + drift * (hash(i, 7) - 0.5) * 1.2, r = s.r + drift * 0.12 * (hash(i, 8) - 0.5), x = Math.sin(az) * r, y = Math.cos(az) * r;
    const asp = 1 + drift * 0.6 * (hash(i, 9) - 0.5), S = s.s * k;
    out.push({ id: 'sc' + i + 'o', x, y, w: S * asp, h: S / asp, c: s.co }, { id: 'sc' + i + 'i', x: x + drift * 0.02 * (hash(i, 10) - 0.5), y: y + S * 0.12, w: S * 0.45, h: S * 0.45, c: s.ci });
  });
  return out;
}
// ---------- 03: displacement ----------
function comp03(u) {
  const e = ease(u), base = zoomComp(4);
  base.forEach((r, j) => { if (j === 0) return; const k = +r.id.slice(1);
    r.x += e * 0.16 * (hash(k, 11) - 0.5) * r.w * 2; r.y += e * 0.12 * (hash(k, 12) - 0.5) * r.w * 2;
    const a = 1 + e * 0.5 * (hash(k, 13) - 0.4); r.w *= a; r.h /= Math.sqrt(a); });
  return scraps(1, e, base);
}
// ---------- 04: new compositions from the same colours ----------
const X = '#c7561f';
const COMP4A = [
  { ...ground('#3c1f3d'), id: 'L3' },
  { id: 'L4', x: -0.6, y: -0.6, w: 1.2, h: 1.2, c: SEQ[4] }, { id: 'L5', x: 0.6, y: -0.6, w: 1.2, h: 1.2, c: SEQ[5] },
  { id: 'L6', x: -0.6, y: 0.6, w: 1.2, h: 1.2, c: SEQ[7] }, { id: 'L7', x: 0.6, y: 0.6, w: 1.2, h: 1.2, c: SEQ[8] },
  sq('sc0o', -0.42, -0.42, 0.22, X), sq('sc3o', 0.42, -0.42, 0.22, X), sq('sc6o', -0.42, 0.42, 0.22, X), sq('sc9o', 0.42, 0.42, 0.22, X),
];
const COMP4B = [
  { ...ground('#3c1f3d'), id: 'L3' },
  { id: 'L4', x: -0.6, y: 0, w: 1.2, h: 2.4, c: '#f0d34a' }, { id: 'L5', x: 0.6, y: 0, w: 1.2, h: 2.4, c: '#4d2a63' },
  { id: 'L6', x: 0, y: 0.05, w: 1.5, h: 0.32, c: '#a0714a' },
  sq('sc0o', -0.5, -0.5, 0.16, '#a0714a'), sq('sc3o', 0.5, -0.5, 0.16, '#a0714a'), sq('sc6o', -0.3, 0.55, 0.1, '#4d2a63'), sq('sc9o', 0.3, 0.55, 0.1, '#f0d34a'),
];
function comp04(u) { return u < 0.5 ? morph(comp03(1), COMP4A, seg(u, 0, 0.42)) : morph(COMP4A, COMP4B, seg(u, 0.5, 0.92)); }
// ---------- 05: several studies ----------
function painting(j, az, r, s, cols) { const [x, y] = [Math.sin(az) * r, Math.cos(az) * r];
  return cols.map((c, k) => ({ id: `p${j}l${k}`, x, y: y + 0.22 * s * (k / cols.length), w: s * (1 - k * 0.22), h: s * (1 - k * 0.22), c })); }
const P3 = [HOMAGE.warm, HOMAGE.clash, HOMAGE.cool];
const C5 = [
  [{ ...ground('#151516'), id: 'L5' }, ...painting(0, 0, 0.45, 0.42, P3[0]), ...painting(1, 2.1, 0.5, 0.42, P3[1]), ...painting(2, -2.1, 0.5, 0.42, P3[2])],
  [{ ...ground('#2a2a2e'), id: 'L5' }, ...painting(0, 0, 0.3, 0.85, P3[0]), ...painting(1, 2.1, 0.35, 0.8, P3[1]), ...painting(2, -2.1, 0.35, 0.8, P3[2])],
  [{ ...ground(P3[0][0]), id: 'L5' }, ...painting(0, 0, 0.15, 2.6, P3[0])],
  [{ ...ground(P3[0][0]), id: 'L5' }, ...painting(0, 0, 0.15, 2.6, P3[0]), ...painting(1, 1.0, 0.62, 0.3, P3[1]), ...painting(2, -1.0, 0.62, 0.3, P3[2])],
  [{ ...ground('#d9c38f'), id: 'L5' }, { id: 'p0l0', x: 0, y: 0.05, w: 0.7, h: 1.4, c: '#7a4a2a' }, { id: 'p1l0', x: -0.62, y: 0.1, w: 0.42, h: 0.9, c: '#c7861f' }, { id: 'p2l0', x: 0.62, y: 0.1, w: 0.42, h: 0.9, c: '#c7861f' },
    { id: 'p0l1', x: 0, y: 0.15, w: 0.32, h: 0.6, c: '#f1c06a' }, { id: 'p1l1', x: -0.62, y: 0.2, w: 0.16, h: 0.34, c: '#6e2418' }, { id: 'p2l1', x: 0.62, y: 0.2, w: 0.16, h: 0.34, c: '#6e2418' }],
];
function comp05(u) {
  if (u < 0.12) return morph(COMP4B, C5[0], seg(u, 0, 0.12));
  const k = (u - 0.12) / 0.88 * (C5.length - 1), i = Math.min(C5.length - 2, Math.floor(k));
  return morph(C5[i], C5[i + 1], seg(k - i, 0.15, 0.85));
}
// ---------- 06: reduction to a point ----------
const C6 = ['#d9c38f', '#7a4a2a', '#c7861f', '#f1c06a', '#6e2418'];
function comp06(u) {
  const ids = ['L5', 'p0l0', 'p1l0', 'p0l1', 'p1l1'];
  const w = ease(seg(u, 0.18, 0.97)), Z = Math.exp(Math.log(0.024 / (S0 * Q ** 3)) * w);
  const L = [0, 0.3 * (1 - ease(seg(u, 0.2, 0.9)))];
  const H = homage(C6, { Z, L }).map((r, k) => ({ ...r, id: ids[k] }));
  H.forEach((r, k) => {
    const d = [0.25, 0.42, 0.56, 0.7, 2][k];
    r.c = k < 4 ? mixHex(r.c, '#000000', smooth(seg(u, d, d + 0.12))) : mixHex(r.c, '#ffffff', smooth(seg(u, 0.6, 0.9)));
    if (k === 4) { r.round = smooth(seg(u, 0.88, 1)); if (u > 0.85) { const s = lerp(r.w, 0.024, smooth(seg(u, 0.85, 1))); r.w = r.h = s; r.y = L[1] - 0.25 * s; } }
  });
  return u < 0.18 ? morph(comp05(1), H, seg(u, 0, 0.18)) : H;
}
/** the closing composition (33): its first square is where the recomposed volumes come to rest */
const FINAL = homage(['#1d3757', '#c7861f', '#efc768', '#f4f1ea'], { Z: 0.62 / S0, L: [0, 0.18] });
/** the final point: where shot 07 begins */
export const POINT = { x: 0, y: 0, r: 0.012 };

// ---------- module ----------
function compFor(n, u) {
  switch (n) {
    case '02': return scraps(u, 0, zoomComp(z02(u)));
    case '03': return comp03(u);
    case '04': return comp04(u);
    case '05': return comp05(u);
    case '06': return comp06(u);
  }
  return null;
}

export default {
  name: 'albers',
  accentColors(S) { if (S.n === '01') { const { i } = plate(S.u); return PLATES[i].map((r) => r.c); } const comp = compFor(S.n, S.u); return comp ? comp.map((r) => r.c) : Object.values(COL); },
  frame(S) {
    const c = S.back.ctx;
    if (S.n === '01') {
      const { i, f } = plate(S.u);
      if (i > 0 && f < 0.07) { drawRects(c, PLATES[i - 1]); drawRects(c, PLATES[i], smooth(f / 0.07)); }
      else drawRects(c, PLATES[i]);
      return;
    }
    const comp = compFor(S.n, S.u);
    if (comp) drawRects(c, comp);
    // VIII: the colour fields return, then settle into the final composition
    if (S.n === '32') {
      c.fillStyle = '#1a1e28'; c.fillRect(-1.1, -1.1, 2.2, 2.2);
      const t = S.since('32'), A = homage(HOMAGE.cool, { Z: 1.3 + 0.05 * Math.sin(t * 0.2) }), B = homage(HOMAGE.warm, { Z: 1.3 });
      drawRects(c, morph(A, B, smooth(seg(S.u, 0.35, 0.95)), 0.4), smooth(seg(S.u, 0, 0.35)));
    }
    if (S.n === '33') drawRects(c, morph(homage(HOMAGE.warm, { Z: 1.3 }), FINAL, ease(seg(S.u, 0, 0.55)), 0.4));
  },

  // ---------- music ----------
  events(n, a, b, j, out) {
    const D = SHOTS[j].dur;
    if (n === '01') {   // a soft bell as each plate settles
      for (let p = 1; p < NP; p++) { const t = p / NP * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'bell', f: [220, 293.66, 329.63, 246.94, 277.18, 196, 220][p - 1], gain: 0.05, dir: [0, 1, -0.2], wet: 0.6 }); }
    }
    if (n === '02') {   // each colour that emerges from within sounds a harmonic
      for (let m = 1; m <= 4; m++) { const t = invert(z02, m - 0.4) * D; if (t >= a && t < b) out.push({ t, kind: 'tone', f: 110 * [3, 4, 5, 6][m - 1], dur: 3, attack: 1.2, release: 3, gain: 0.05, dir: [0, 1, 0.1], wet: 0.6 }); }
      SCRAPS.forEach((s, i) => { const t = s.at * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'pluck', f: 440 * 2 ** ([0, 2, 4, 7, 9, 12][i % 6] / 12), gain: 0.05, dir: dirFromDisk(s.x, s.y), wet: 0.4 }); });
    }
    if (n === '04') {   // a phrase, then the same phrase grown from it
      const ph = [[0.02, [57, 61, 64]], [0.5, [57, 62, 66, 69]]];
      for (const [u0, notes] of ph) notes.forEach((m, k) => { const t = (u0 + k * 0.05) * D; if (t >= a && t < b) out.push({ t, kind: 'tone', midi: m, dur: 1.6, attack: 0.1, release: 1.5, type: 'triangle', cutoff: 2000, gain: 0.07, dir: [(k - 1) * 0.6, 0.8, -0.6], wet: 0.5 }); });
    }
    if (n === '05') {   // a motif, repeated and varied with each new study
      const motif = [0, 4, 7, 4], trans = [0, 5, -2, 7, 3];
      for (let s = 0; s < 5; s++) motif.forEach((iv, k) => { const t = (0.12 + s * 0.22 + k * 0.025) * D, inv = s % 2 ? -iv : iv; if (t >= a && t < b) out.push({ t, kind: 'tone', midi: 62 + trans[s] + inv, dur: 0.5, attack: 0.02, release: 0.8, type: 'triangle', cutoff: 2600, gain: 0.06, dir: dirFromDisk(...azel([0, 2.1, 0, 1.0, -1.0][s], 0.6)), wet: 0.45 }); });
    }
    if (n === '06') {   // the last isolated sound
      const t = 0.97 * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'bell', f: 880, gain: 0.07, decay: 4, dir: [0, 1, 0], wet: 0.7 });
    }
  },
  control(S, out) {
    const i = S.i; if (i > shotIndex['06']) return;
    const u = S.u, up = [0, 1, 0.15];
    // the opening tone: A2, colour-chord partner by plate
    let base = 0.1;
    if (S.n === '06') base = 0.1 * (1 - smooth(seg(u, 0.55, 0.95)));
    out.alb0 = { f: 110, gain: base, type: 'sine', dir: up, wet: 0.5 };
    out.alb0b = { f: 220.6, gain: base * 0.35, type: 'sine', dir: up, wet: 0.5 };
    if (S.n === '01') { const { i: p } = plate(u); const r = [1, 1, 1.5, 1.25, 1.333, 1.2, 1.5, 1.125][p]; out.alb1 = { f: 110 * r * 2, gain: p < 2 ? 0 : 0.035, dir: [0, 0.8, -0.5], wet: 0.5, glide: 0.8 }; }
    // growing density / independent voices: one voice per nested square
    if (i >= shotIndex['02'] && i <= shotIndex['06']) {
      const comp = compFor(S.n, u) || [];
      comp.filter((r) => r.id[0] === 'L' || r.id[0] === 'p').slice(0, 6).forEach((r, k) => {
        const h = [2, 3, 4, 5, 6, 8][k], area = clamp(r.w * r.h * 3, 0, 1);
        let f = 110 * h * (1 + (r.x * 0.08) + (r.w - r.h) * 0.05);
        out['albv' + k] = { f, gain: 0.025 * Math.sqrt(area) * (S.n === '02' ? smooth(u * 2) : 1), type: k % 2 ? 'triangle' : 'sine', cutoff: 1800, dir: dirFromDisk(clamp(r.x, -0.9, 0.9), clamp(r.y, -0.9, 0.9)), wet: 0.5, glide: 0.3 };
      });
    }
    // the point's tone is born at the very end of the reduction and carries into section II
    if (S.n === '06' && u > 0.9) out.point = { f: 880, gain: 0.05 * smooth(seg(u, 0.9, 1)), type: 'sine', dir: [0, 1, 0], wet: 0.4 };
  },
  compFor,
};
/** solve f(u) = y for a monotone f on [0,1] */
function invert(f, y) { let lo = 0, hi = 1; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; }
