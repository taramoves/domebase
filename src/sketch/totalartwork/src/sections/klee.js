// II. Point and line, after Paul Klee's Pedagogical Sketchbook (shots 07–10), and the end of the film (32–33):
// the ten lines draw back into their points, the points meet in one, and the point wanders and is gone.
// The point travels along a fixed curve P(s). How far along it is (s) is a function of shot progress, so
// the line is always the exact trace of where the point has been: no frame-to-frame state.
// In 10 the line runs through ten behaviours (five pairs), each with its own motif; then new points
// around the dome draw them all at once, each heard where it is drawn.
import { clamp, lerp, ease, smooth, seg, hash, noise1, dirFromDisk, azel, mtof, TAU, grid } from '../util.js';
import { SHOTS, shotIndex } from '../score.js';

// ---------- the path ----------
// complexity c (0..1) adds loops: c=0 a slow drift, c=1 a looping, turning line
function rawPath(s, c, seed = 0) {
  const h = (k) => hash(seed, k);
  let x = 0.32 * Math.sin(0.9 * s + 6 * h(1)) + 0.18 * Math.sin(0.43 * s + 6 * h(2));
  let y = 0.3 * Math.sin(0.77 * s + 6 * h(3)) + 0.2 * Math.cos(0.51 * s + 6 * h(4));
  const L = 0.075 * c, w = 2.2 + 1.0 * h(5);                         // loops: a small fast circle riding the drift
  x += L * Math.cos(w * s); y += L * Math.sin(w * s);
  x += 0.03 * c * Math.sin(5.3 * s + h(6) * 6); y += 0.03 * c * Math.cos(4.1 * s + h(7) * 6);
  return [x, y];
}
// main path: starts exactly at the zenith (where the Albers reduction left its point)
const P0 = rawPath(0, 0);
function mainPath(s) {
  const c = smooth(seg(s, 4, 12)), [x, y] = rawPath(s, c), k = Math.exp(-s / 6);
  return [x - P0[0] * k, y - P0[1] * k];
}
// distance along the path at shot progress: 07 0→2, 08 2→6, 09 6→14, 10 14→30 (accelerating, continuous speed)
const SPAN = { '07': [0, 2], '08': [2, 6], '09': [6, 14], '10': [14, 30] };
function sAt(n, u) {
  const [a, b] = SPAN[n];
  if (n === '07') return a + (b - a) * u * u;                            // starts at rest
  return a + (b - a) * u;
}

// ---------- line behaviours ----------
// each is applied to a stretch of line: offset (angular, flowing, regular, irregular), width, dash, straightening
export const BEHAVIOURS = [
  { id: 'straight', pair: 0, motif: 'held' }, { id: 'curved', pair: 0, motif: 'glide' },
  { id: 'continuous', pair: 1, motif: 'legato' }, { id: 'interrupted', pair: 1, motif: 'staccato' },
  { id: 'thick', pair: 2, motif: 'low' }, { id: 'thin', pair: 2, motif: 'high' },
  { id: 'angular', pair: 3, motif: 'arpeggio' }, { id: 'flowing', pair: 3, motif: 'vibrato' },
  { id: 'regular', pair: 4, motif: 'metronome' }, { id: 'irregular', pair: 4, motif: 'scatter' },
];
const NB = BEHAVIOURS.length;
// in 10, the main line shows behaviour b over s in [14 + b*1.2, 14 + (b+1)*1.2): the solo half of the shot
const SOLO0 = 14, SOLO_W = 0.8;   // 10 behaviours * 0.8 = 8 units of s = first half of shot 10
const behaviourAt = (s) => (s < SOLO0 || s >= SOLO0 + NB * SOLO_W ? -1 : Math.floor((s - SOLO0) / SOLO_W));

/** style + geometric offset of a line sample with behaviour b at path parameter s */
function styleOf(b, s, base) {
  const st = { w: base, on: true, dx: 0, dy: 0, straight: 0 };
  switch (BEHAVIOURS[b]?.id) {
    case 'straight': st.straight = 1; break;
    case 'thick': st.w = base * 4.5; break;
    case 'thin': st.w = base * 0.35; break;
    case 'interrupted': st.on = (s * 9) % 1 < 0.55; break;
    case 'angular': { const p = (s * 7) % 1, tri = p < 0.5 ? p * 4 - 1 : 3 - p * 4; st.dy = 0.03 * tri; break; }
    case 'flowing': st.dy = 0.03 * Math.sin(s * 7 * TAU / 2); st.w = base * (1 + 0.5 * Math.sin(s * 5)); break;
    case 'regular': st.dy = 0.02 * Math.sign(Math.sin(s * 12 * Math.PI)); break;
    case 'irregular': st.dy = 0.04 * noise1(s * 9, 3); st.w = base * (0.6 + 1.4 * hash(Math.floor(s * 20), 5)); st.on = hash(Math.floor(s * 14), 9) > 0.18; break;
  }
  return st;
}

/** sample a line: path fn, from s0 to s1, behaviour fn(s) -> b, returns points with style */
function sampleLine(path, s0, s1, bOf, base, step = 0.012) {
  const pts = [], n = Math.max(2, Math.ceil((s1 - s0) / step));
  // straight stretches: replace the path by chords between knots every 0.8 units of s
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n, b = bOf(s), st = styleOf(b, s, base);
    let [x, y] = path(s);
    if (st.straight) { const k0 = Math.floor(s / 0.4) * 0.4, k1 = k0 + 0.4, f = (s - k0) / 0.4, A = path(k0), B = path(Math.min(k1, s1 + 0.4)); x = lerp(A[0], B[0], f); y = lerp(A[1], B[1], f); }
    if (st.dx || st.dy) {   // offset perpendicular to the direction of travel
      const [ax, ay] = path(s - 0.01), [bx, by] = path(s + 0.01), L = Math.hypot(bx - ax, by - ay) || 1;
      x += -(by - ay) / L * st.dy; y += (bx - ax) / L * st.dy;
    }
    pts.push({ x, y, w: st.w, on: st.on, s });
  }
  return pts;
}
export function strokePts(c, pts, col, alpha = 1, fadeTail = 0) {
  c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  let i = 0; const n = pts.length;
  while (i < n - 1) {
    const w = pts[i].w, on = pts[i].on; let j = i + 1;
    while (j < n - 1 && pts[j].on === on && Math.abs(pts[j].w - w) < w * 0.15 + 0.0004) j++;
    if (on) {
      c.globalAlpha = alpha * (fadeTail ? clamp(0.15 + 0.85 * (i / n) / fadeTail) : 1);
      c.lineWidth = w; c.beginPath(); c.moveTo(pts[i].x, pts[i].y); for (let k = i + 1; k <= j; k++) c.lineTo(pts[k].x, pts[k].y); c.stroke();
    }
    i = j;
  }
  c.globalAlpha = 1;
}

// ---------- the ensemble in the second half of 10: new points around the dome ----------
export const ENSEMBLE = BEHAVIOURS.map((b, k) => {
  const az = (k / NB) * TAU + 0.25, el = 0.35 + 0.35 * hash(k, 21), [cx, cy] = azel(az, el);
  return { b: k, cx, cy, az, el, seed: 10 + k, scale: 0.35, enter: 0.5 + 0.035 * k };
});
// some points stop wandering now and then to draw a closed figure (triangle, circle or square), then go on
const FIG_KINDS = ['triangle', 'circle', 'square'], FIG_N = { triangle: 3, circle: 0, square: 4 };
export const FIGS = ENSEMBLE.map((e, k) => {
  const h = hash(k, 41), n = h < 0.25 ? 0 : h < 0.7 ? 1 : 2, out = [];
  for (let i = 0; i < n; i++) {
    const kind = FIG_KINDS[(k + i * 2) % 3], len = kind === 'circle' ? 1.0 : FIG_N[kind] * 0.3;
    const s0 = Math.round((1 + i * 2.6 + 1.6 * hash(k, i, 42)) / 0.02) * 0.02;
    out.push({ s0, len, kind, r: 0.05 + 0.03 * hash(k, i, 43), rot: TAU * hash(k, i, 44) });
  }
  return out;
});
function figOffset(f, t) {   // closed figure, starting and ending at offset (0, 0)
  if (f.kind === 'circle') { const a = f.rot + TAU * t; return [f.r * (Math.cos(a) - Math.cos(f.rot)), f.r * (Math.sin(a) - Math.sin(f.rot))]; }
  const n = FIG_N[f.kind], q = Math.min(n - 1e-9, t * n), i = Math.floor(q), g = q - i, V = (j) => [f.r * Math.cos(f.rot + TAU * j / n), f.r * Math.sin(f.rot + TAU * j / n)];
  const A = V(i), B = V(i + 1), O = V(0);
  return [lerp(A[0], B[0], g) - O[0], lerp(A[1], B[1], g) - O[1]];
}
const ensPath = (e) => (s) => {
  let sd = s, ox = 0, oy = 0;
  for (const f of FIGS[e.b]) {
    if (s <= f.s0) break;
    if (s < f.s0 + f.len) { sd -= s - f.s0; [ox, oy] = figOffset(f, (s - f.s0) / f.len); break; }
    sd -= f.len;
  }
  const [x, y] = rawPath(sd * 1.3, 0.4, e.seed); return [e.cx + x * e.scale + ox, e.cy + y * e.scale + oy];
};
/** how far ensemble point e has drawn at shot-10 progress u (and after: v > 1 continues for 12) */
const ensS = (e, u) => Math.max(0, (u - e.enter) / (1 - e.enter)) * 7;
export function ensembleLines(u, base = 0.0045) {
  return ENSEMBLE.map((e) => { const s1 = ensS(e, u); return s1 <= 0.02 ? null : { e, pts: sampleLine(ensPath(e), 0, s1, () => e.b, base, 0.02) }; }).filter(Boolean);
}
export function mainLine(n, u, base = 0.004) {
  if (n === '07') {   // the point first circles the dome, then settles onto its path
    const s = 2 * seg(u, 0.72, 1) ** 2, w = wander(u), m = mainPath(s), k = smooth(seg(u, 0.7, 1));
    return { s, head: [lerp(w[0], m[0], k), lerp(w[1], m[1], k)], pts: [] };
  }
  const s = sAt(n, u), s0 = 2;
  return { s, head: mainPath(s), pts: s > s0 + 0.01 ? sampleLine(mainPath, s0, s, behaviourAt, base) : [] };
}
/** the point travelling around the azimuth: before it draws (07), and at the very end (33) */
export function wander(u, seed = 0, turns = 1.3, R = 0.44) {
  const g = smooth(seg(u, 0, 0.22)), a = 0.4 + seed * 2.1 + TAU * turns * ease(seg(u, 0.04, 0.9)), r = R * g * (1 - 0.55 * smooth(seg(u, 0.62, 1)));
  return [r * Math.sin(a) + 0.025 * g * Math.sin(u * 23 + seed), r * Math.cos(a) + 0.025 * g * Math.cos(u * 19 + seed)];
}
// 32: each line draws back into its point (tail first), then the ten points meet at the zenith
const backOf = (k, u) => ease(seg(u, 0.3 + 0.02 * k, 0.6 + 0.02 * k));
const meetOf = (u) => ease(seg(u, 0.62, 0.92));
function endPoint(k, u, hd) { const m = meetOf(u); return [lerp(hd.x, 0, m) + Math.sin(m * Math.PI) * 0.06 * Math.cos(k * 1.7), lerp(hd.y, 0, m) + Math.sin(m * Math.PI) * 0.06 * Math.sin(k * 1.7)]; }
const lastDot = (u) => wander(seg(u, 0, 0.8), 1, 1.1, 0.4);

// ---------- draw ----------
function drawPoint(c, x, y, r, col = '#fff') { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }

export default {
  name: 'klee',
  accentColors() { return ['#f4f1ea']; },
  frame(S) {
    if (S.n === '32') {
      const c = S.back.ctx, u = S.u;
      ensembleLines(1).forEach((L, k) => {
        const pts = L.pts, from = Math.floor((pts.length - 1) * backOf(k, u));
        if (from < pts.length - 2) strokePts(c, pts.slice(from), '#f4f1ea', 0.95);
        const [x, y] = endPoint(k, u, pts[pts.length - 1]); drawPoint(c, x, y, lerp(0.01, 0.012, meetOf(u)));
      });
      return;
    }
    if (S.n === '33') {   // one point, wandering; then gone
      const [x, y] = lastDot(S.u), r = 0.012 * (1 - smooth(seg(S.u, 0.7, 0.84)));
      if (r > 1e-4) drawPoint(S.back.ctx, x, y, r);
      return;
    }
    if (!S.in('07', '10')) return;
    const c = S.back.ctx, u = S.u;
    const { s, head, pts } = mainLine(S.n, u);
    // in 09 and 10 the oldest part of the line slowly fades, so the dome never clogs
    if (pts.length) {
      const keep = S.n === '10' ? 6 : 99, cut = pts.findIndex((p) => p.s > s - keep);
      strokePts(c, cut > 0 ? pts.slice(cut) : pts, '#f4f1ea', 1, S.n === '10' ? 0.6 : 0);
    }
    drawPoint(c, head[0], head[1], 0.012 * (S.n === '07' ? 1 : 0.9));
    if (S.n === '10') for (const L of ensembleLines(u)) {
      strokePts(c, L.pts, '#f4f1ea', 0.95);
      const h = L.pts[L.pts.length - 1]; drawPoint(c, h.x, h.y, 0.01);
    }
  },

  // ---------- music ----------
  events(n, a, b, j, out) {
    if (n === '32') {   // each line's motif where it is, until it has drawn back into its point
      const D = SHOTS[j].dur;
      ENSEMBLE.forEach((e, k) => motif(BEHAVIOURS[e.b].motif, 0, (0.3 + 0.02 * k + 0.15) * D, a, b, D, dirFromDisk(e.cx, e.cy), 0.05, out, e.b));
      ENSEMBLE.forEach((e, k) => { const t = (0.6 + 0.02 * k) * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'bell', f: mtof(74 + SCALE[k % SCALE.length]), gain: 0.05, decay: 3, dir: dirFromDisk(e.cx, e.cy), wet: 0.5 }); });
      return;
    }
    if (!SPAN[n]) return;
    const D = SHOTS[j].dur;
    // 09–10: melodic gestures at the main line's turns (where its direction changes fastest)
    if (n === '09' || n === '10') {
      turns(n).forEach((ev) => { const t = ev.u * D; if (t >= a && t < b) out.push({ t, kind: 'tone', midi: ev.midi, dur: 0.35, attack: 0.01, release: 0.6, type: 'triangle', cutoff: 3000, gain: 0.07, dir: dirFromDisk(ev.x, ev.y), wet: 0.35 }); });
    }
    if (n === '10') {
      // solo half: the current behaviour's motif at the head of the main line
      const motifs = (k, t0, t1, dir, gain) => motif(BEHAVIOURS[k].motif, t0, t1, a, b, D, dir, gain, out, k);
      for (let k = 0; k < NB; k++) {
        const u0 = invS((SOLO0 + k * SOLO_W)), u1 = invS(SOLO0 + (k + 1) * SOLO_W);
        const [hx, hy] = mainPath(SOLO0 + (k + 0.5) * SOLO_W);
        motifs(k, u0 * D, u1 * D, dirFromDisk(hx, hy), 0.08);
      }
      // ensemble: every point plays its motif where it is, from its entry onwards (continues during a hold)
      for (const e of ENSEMBLE) motif(BEHAVIOURS[e.b].motif, e.enter * D, Infinity, a, b, D, dirFromDisk(e.cx, e.cy), 0.045, out, e.b);
      // a figure sounds as it is drawn: a note on each corner (the circle one long glide round)
      for (const e of ENSEMBLE) for (const f of FIGS[e.b]) {
        const uOf = (sv) => e.enter + sv / 7 * (1 - e.enter), dir = dirFromDisk(e.cx, e.cy), base = 72 + SCALE[e.b % SCALE.length] - 12;
        if (f.kind === 'circle') { const t = uOf(f.s0) * D; if (t >= a && t < b) out.push({ t, kind: 'tone', midi: base, glide: mtof(base + 12), dur: f.len / 7 * (1 - e.enter) * D, attack: 0.1, release: 0.6, type: 'sine', gain: 0.05, dir, wet: 0.4 }); }
        else for (let i = 0; i <= FIG_N[f.kind]; i++) { const t = uOf(f.s0 + f.len * i / FIG_N[f.kind]) * D; if (t >= a && t < b) out.push({ t, kind: 'perc', perc: 'bell', f: mtof(base + [0, 4, 7, 12, 16][i]), gain: 0.045, decay: 1.2, dir, wet: 0.4 }); }
      }
    }
  },
  control(S, out) {
    if (S.n === '32' || S.n === '33') {   // the last point's own pitch, as in 07
      let x, y, g;
      if (S.n === '32') { const m = meetOf(S.u); [x, y] = [0, 0]; g = 0.06 * smooth(seg(S.u, 0.7, 0.95)); if (m < 1) { const e = ENSEMBLE[0]; x = lerp(e.cx, 0, m); y = lerp(e.cy, 0, m); } }
      else { [x, y] = lastDot(S.u); g = 0.07 * (1 - smooth(seg(S.u, 0.68, 0.84))); }
      const r = Math.hypot(x, y);
      if (g > 0.001) out.point = { f: 880 * 2 ** (-r * 0.9), gain: g, type: 'sine', cutoff: 2500, dir: dirFromDisk(x, y), wet: 0.45, glide: 0.1 };
      return;
    }
    if (!S.in('07', '10')) return;
    const { s, head } = mainLine(S.n, S.u), [x, y] = head, r = Math.hypot(x, y);
    // the point's own pitch: higher near the zenith, gliding with its motion
    const f = 880 * 2 ** (-r * 0.9 + 0.15 * Math.sin(s * 1.3));
    const g = S.n === '10' ? 0.04 * (1 - smooth(seg(S.u, 0.45, 0.6))) : 0.07;
    out.point = { f, gain: g, type: S.n === '07' ? 'sine' : 'triangle', cutoff: 2500, dir: dirFromDisk(x, y), wet: 0.4, glide: 0.08 };
    if (S.n !== '07') out.line = { f: f / 2, gain: S.n === '08' ? 0.04 * smooth(S.u * 3) : g * 0.6, type: 'sine', dir: dirFromDisk(x, y), wet: 0.5, glide: 0.2 };
  },
};
const invS = (s) => clamp((s - SPAN['10'][0]) / (SPAN['10'][1] - SPAN['10'][0]));

// direction changes along the main line, computed once per shot
const TURNS = {};
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
function turns(n) {
  if (TURNS[n]) return TURNS[n];
  const [s0, s1] = SPAN[n], ev = []; let prevA = null, acc = 0;
  for (let s = s0; s < s1; s += 0.01) {
    const [ax, ay] = mainPath(s), [bx, by] = mainPath(s + 0.01), A = Math.atan2(by - ay, bx - ax);
    if (prevA !== null) { let d = A - prevA; d = Math.atan2(Math.sin(d), Math.cos(d)); acc += Math.abs(d); }
    prevA = A;
    if (acc > (n === '09' ? 1.1 : 1.6)) { acc = 0; const deg = ((A + Math.PI) / TAU) * SCALE.length | 0; ev.push({ u: (s - s0) / (s1 - s0), midi: 62 + SCALE[deg % SCALE.length], x: ax, y: ay }); }
  }
  return (TURNS[n] = ev);
}
// a behaviour's motif, as notes on a grid between t0 and t1 (shot seconds), clipped to the window [a, b)
function motif(kind, t0, t1, a, b, D, dir, gain, out, k) {
  const A = Math.max(a, t0), B = Math.min(b, t1); if (B <= A) return;
  const base = [57, 64, 60, 69, 45, 81, 62, 67, 72, 74][k];
  const push = (t, o) => out.push({ t, dir, wet: 0.35, gain, ...o });
  switch (kind) {
    case 'held': grid(A, B, 4, t0, (q, t) => push(t, { kind: 'tone', midi: base, dur: 3.6, attack: 0.3, release: 0.8, type: 'sine' })); break;
    case 'glide': grid(A, B, 3, t0, (q, t) => push(t, { kind: 'tone', midi: base, glide: mtof(base + (q % 2 ? -7 : 7)), dur: 2.4, attack: 0.2, release: 0.6, type: 'sine' })); break;
    case 'legato': grid(A, B, 1.2, t0, (q, t) => push(t, { kind: 'tone', midi: base + [0, 2, 4, 2][q % 4], dur: 1.2, attack: 0.15, release: 0.3, type: 'triangle', cutoff: 1800 })); break;
    case 'staccato': grid(A, B, 0.3, t0, (q, t) => { if (q % 4 !== 3) push(t, { kind: 'tone', midi: base, dur: 0.06, attack: 0.005, release: 0.08, type: 'square', cutoff: 2400, gain: gain * 0.6 }); }); break;
    case 'low': grid(A, B, 2, t0, (q, t) => push(t, { kind: 'tone', midi: base, dur: 1.8, attack: 0.05, release: 0.5, type: 'sawtooth', cutoff: 500, gain: gain * 1.4 })); break;
    case 'high': grid(A, B, 1.6, t0, (q, t) => push(t, { kind: 'tone', midi: base, dur: 1.2, attack: 0.3, release: 0.6, type: 'sine', gain: gain * 0.5 })); break;
    case 'arpeggio': grid(A, B, 0.2, t0, (q, t) => push(t, { kind: 'tone', midi: base + [0, 4, 7, 12, 7, 4][q % 6], dur: 0.12, attack: 0.003, release: 0.1, type: 'square', cutoff: 3000, gain: gain * 0.5 })); break;
    case 'vibrato': grid(A, B, 2.5, t0, (q, t) => push(t, { kind: 'tone', midi: base, dur: 2.2, attack: 0.5, release: 0.6, type: 'triangle', partials: [[1, 1], [1.006, 0.8]] })); break;
    case 'metronome': grid(A, B, 0.5, t0, (q, t) => push(t, { kind: 'perc', perc: 'wood', f: mtof(base + (q % 4 ? 0 : 7)) })); break;
    case 'scatter': grid(A, B, 0.125, t0, (q, t) => { if (hash(q, k, 77) < 0.22) push(t + 0.1 * hash(q, 2), { kind: 'perc', perc: 'pluck', f: mtof(base + Math.floor(hash(q, 4) * 12)) }); }); break;
  }
}
