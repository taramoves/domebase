// Shared maths, colour and dome-projection helpers.
//
// DOME COORDINATES (used by every 2D layer): a domemaster disc, unit radius.
//   centre (0,0) = zenith, rim (r = 1) = horizon, +x = audience right, +y = front (bottom of the image).
//   Equidistant fisheye: elevation angle from the zenith  theta = r * PI/2.
// WORLD COORDINATES (3D layers): audience at the origin, +Y up, -Z = front, +X = right (three.js defaults).

export const PI = Math.PI, TAU = PI * 2, HALF = PI / 2;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const ease = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;
export const easeIn = (t) => clamp(t) ** 3;
/** progress of u through the sub-range [a, b], clamped 0..1 */
export const seg = (u, a, b) => clamp((u - a) / (b - a));
/** a bump that rises over [a,b] and falls over [c,d] */
export const window4 = (u, a, b, c, d) => Math.min(smooth(seg(u, a, b)), 1 - smooth(seg(u, c, d)));

/** deterministic hash of integers -> [0,1) */
export function hash(...n) {
  let h = 2166136261 >>> 0;
  for (const v of n) { h ^= (v * 2654435761) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; }
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** smooth 1D value noise, deterministic */
export function noise1(x, seed = 0) { const i = Math.floor(x), f = x - i, a = hash(i, seed) * 2 - 1, b = hash(i + 1, seed) * 2 - 1, s = f * f * (3 - 2 * f); return a + (b - a) * s; }

// ---------- colour ----------
export const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const rgb2hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const toSrgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** mix two hex colours in linear light (no muddy midpoints) */
export function mixHex(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const A = hex2rgb(a).map(toLin), B = hex2rgb(b).map(toLin);
  return rgb2hex(A.map((v, i) => toSrgb(v + (B[i] - v) * t)));
}
export const grey = (hex) => { const [r, g, b] = hex2rgb(hex); const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; return rgb2hex([y, y, y]); };

export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// ---------- dome projection ----------
/** disc point -> unit world direction [x, y, z] */
export function dirFromDisk(x, y) {
  const r = Math.hypot(x, y), th = r * HALF, s = Math.sin(th);
  if (r < 1e-9) return [0, 1, 0];
  return [s * x / r, Math.cos(th), -s * y / r];
}
/** world direction -> disc point [x, y] (r > 1 below the horizon) */
export function diskFromDir(X, Y, Z) {
  const L = Math.hypot(X, Y, Z) || 1, th = Math.acos(clamp(Y / L, -1, 1)), h = Math.hypot(X, Z);
  if (h < 1e-9) return [0, 0];
  const r = th / HALF; return [r * X / h, r * -Z / h];
}
/** azimuth (0 = front, +PI/2 = right) and elevation (0 horizon .. PI/2 zenith) -> disc point */
export function azel(az, el) { const r = 1 - el / HALF; return [r * Math.sin(az), r * Math.cos(az)]; }
/** azimuth / elevation -> world direction */
export function dirAzEl(az, el) { const c = Math.cos(el); return [c * Math.sin(az), Math.sin(el), -c * Math.cos(az)]; }

/** run fn(k, t) for every grid time t = off + k*step within [a, b) */
export function grid(a, b, step, off, fn) {
  const k0 = Math.ceil((a - off) / step - 1e-9), k1 = Math.ceil((b - off) / step - 1e-9);
  for (let k = Math.max(0, k0); k < k1; k++) fn(k, off + k * step);
}
