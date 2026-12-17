// The printed look, after the Triadic Ballet's risograph pass, done cheaply in one pass.
//  - ink(colour): every 3D surface is a flat ink. Light is not shaded smoothly; it falls into three flat
//    tones (shadow, ink, paper-lifted highlight), like a print with an extra plate. No outlines.
//  - The paper, mottled ink, dry specks and slight misregistration are added to the whole domemaster
//    in the dome compositor (dome.js), so 2D and 3D share the same sheet.
//  - REMAP: the colour swaps chosen in the shot editor. They apply to 3D inks here (in the shader) and to
//    every 2D fill and stroke (dome.js wraps the canvases), so a colour changes everywhere it appears.
import * as THREE from 'three';

export const PRINT = {
  key: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() },   // light direction (world)
  shT: { value: 0.08 }, hiT: { value: 0.74 }, shK: { value: 0.6 }, hiK: { value: 0.28 },
};
// ---------- colour remap (sRGB 0..1, up to 8 pairs) ----------
const MAXR = 8;
export const REMAP = {
  n: { value: 0 }, from: { value: Array.from({ length: MAXR }, () => new THREE.Vector3()) }, to: { value: Array.from({ length: MAXR }, () => new THREE.Vector3()) },
  pairs: [], cache: new Map(), collect: null,
};
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const rgbHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
/** set the active swaps: [[fromHex, toHex], ...] */
export function setRemap(pairs) {
  const P = (pairs || []).filter((p) => p[0] && p[1] && p[0].toLowerCase() !== p[1].toLowerCase()).slice(0, MAXR);
  REMAP.pairs = P.map(([a, b]) => [hexRgb(a), hexRgb(b)]); REMAP.cache.clear(); REMAP.n.value = P.length;
  REMAP.pairs.forEach(([a, b], i) => { REMAP.from.value[i].set(...a); REMAP.to.value[i].set(...b); });
}
const w8 = (d) => { const t = Math.max(0, Math.min(1, (d - 0.05) / 0.11)); return 1 - t * t * (3 - 2 * t); };
/** 2D: remap a CSS colour (only #rrggbb is touched); also counts colours while the editor is collecting */
export function remapCss(v) {
  if (typeof v !== 'string' || v[0] !== '#' || v.length !== 7) return v;
  if (REMAP.collect) { const k = v.toLowerCase(); REMAP.collect.set(k, (REMAP.collect.get(k) || 0) + 1); }
  if (!REMAP.pairs.length) return v;
  let r = REMAP.cache.get(v); if (r) return r;
  const c = hexRgb(v), o = c.slice();
  for (const [a, b] of REMAP.pairs) { const w = w8(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])); if (w > 0) for (let k = 0; k < 3; k++) o[k] += (b[k] - a[k]) * w; }
  r = rgbHex(o); if (REMAP.cache.size > 5000) REMAP.cache.clear(); REMAP.cache.set(v, r); return r;
}

/** a print-ink material. opts: { flat: 0..1 (1 = no light at all), side, transparent, opacity, shared } */
const cache = new Map();
export function ink(color, opts = {}) {
  const key = new THREE.Color(color).getHexString() + '|' + (opts.side || 0) + '|' + (opts.flat || 0);
  if (opts.shared && cache.has(key)) return cache.get(key);
  const m = new THREE.MeshLambertMaterial({ color, side: opts.side ?? THREE.FrontSide, transparent: !!opts.transparent, opacity: opts.opacity ?? 1 });
  m.userData.flat = { value: opts.flat ?? 0 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uKey: PRINT.key, uShT: PRINT.shT, uHiT: PRINT.hiT, uShK: PRINT.shK, uHiK: PRINT.hiK, uFlat: m.userData.flat, uRN: REMAP.n, uRF: REMAP.from, uRT: REMAP.to });
    sh.fragmentShader = `uniform vec3 uKey; uniform float uShT, uHiT, uShK, uHiK, uFlat; uniform int uRN; uniform vec3 uRF[${MAXR}], uRT[${MAXR}];\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uRN > 0) { vec3 s = pow(max(diffuseColor.rgb, 0.), vec3(1. / 2.2)), o = s;
        for (int i = 0; i < ${MAXR}; i++) { if (i >= uRN) break; float w = 1. - smoothstep(.05, .16, distance(s, uRF[i])); o += (uRT[i] - uRF[i]) * w; }
        diffuseColor.rgb = pow(clamp(o, 0., 1.), vec3(2.2)); }`)
      .replace('#include <opaque_fragment>', `
      { vec3 Lv = normalize((viewMatrix * vec4(uKey, 0.)).xyz); float nl = dot(normal, Lv);
        vec3 c = diffuseColor.rgb, paperC = vec3(.84, .8, .72);
        vec3 toned = nl < uShT ? c * uShK : (nl > uHiT ? mix(c, paperC, uHiK) : c);
        outgoingLight = mix(toned, c, uFlat); }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'print-ink-v2';
  if (opts.shared) cache.set(key, m);
  return m;
}
/** the flat amount of an ink material (0 = toned by light, 1 = flat colour) */
export const setFlat = (m, f) => { if (m.userData.flat) m.userData.flat.value = f; };
/** unlit ink that still follows the colour swaps: for lines and instanced linework */
export const flatInk = (color, opts = {}) => ink(color, { ...opts, flat: 1 });
