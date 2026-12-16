// Layers that can be added to any shot from the shot editor. Each is a small, self-contained element
// in the film's vocabulary, drawn as a function of the shot's progress (so it holds, scrubs and exports
// like everything else). Settings: colours, size, position (x, y on the dome disc), speed, opacity, and
// whether it sits behind the shot's own layers or in front of them.
import * as THREE from 'three';
import { homage, drawRects } from './sections/albers.js';
import { hash, TAU, ease, smooth, seg, clamp, noise1, dirAzEl } from './util.js';
import { ink } from './print.js';

export const TYPES = {
  field: { label: 'Colour field (nested squares)', colors: ['#1d3757', '#386987', '#79a3a6', '#c4d6c2'], size: 0.8 },
  square: { label: 'Square', colors: ['#f2c230'], size: 0.4 },
  rings: { label: 'Circles (Kandinsky)', colors: ['#2557b8', '#d63a2f', '#f2c12e'], size: 0.4 },
  planes: { label: 'Floating planes', colors: ['#d63a2f', '#f2c12e', '#2557b8', '#151515'], size: 1 },
  points: { label: 'Points', colors: ['#f4f1ea'], size: 1 },
  line: { label: 'A line being drawn', colors: ['#f4f1ea'], size: 1 },
  grid: { label: 'Dome grid', colors: ['#151515'], size: 1 },
  stripes: { label: 'Stripes', colors: ['#151515', '#f4f1ea'], size: 1 },
  wash: { label: 'Colour wash', colors: ['#c63a2f'], size: 1, opacity: 0.35, place: 'front' },
  volumes: { label: 'Volumes (3D)', colors: ['#c63a2f', '#f2c230', '#2a4c9c', '#efece3'], size: 1 },
};

let group, pool = [];
export function initExtras(dome) {
  group = new THREE.Group(); dome.scene.add(group);
  const g = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(0.5, 0.5, 1, 32), new THREE.SphereGeometry(0.5, 24, 12), new THREE.ConeGeometry(0.6, 1, 4)];
  pool = Array.from({ length: 24 }, (_, k) => { const m = new THREE.Mesh(g[k % 4], ink('#ffffff', { transparent: true })); m.visible = false; group.add(m); return m; });
}
/** draw this shot's added layers that sit at `place` ('back' or 'front') */
export function drawExtras(list, place, S, ctx) {
  let used = false, vi = 0;
  if (place === 'back') for (const m of pool) m.visible = false;
  for (const x of list) {
    if (!x.on || (x.place || 'back') !== place) continue;
    used = true;
    const c = ctx, t = S.t * (x.speed ?? 1), u = S.u, C = x.colors?.length ? x.colors : TYPES[x.type]?.colors || ['#ffffff'], s = x.size ?? 1;
    c.save(); c.globalAlpha = clamp(x.opacity ?? 1);
    switch (x.type) {
      case 'field': drawRects(c, homage(C, { Z: s * (1 + 0.04 * Math.sin(t * 0.3)), L: [x.x ?? 0, (x.y ?? 0.25) + 0.25 * s * 0.66] })); break;
      case 'square': { const h = s * 0.5, b = 0.02 * Math.sin(t * 0.5); c.fillStyle = C[0]; c.fillRect((x.x ?? 0) - h, (x.y ?? 0) - h + b, 2 * h, 2 * h); break; }
      case 'rings': C.forEach((col, k) => { c.strokeStyle = col; c.lineWidth = 0.02 * s; c.beginPath(); c.arc(x.x ?? 0, x.y ?? 0, s * (0.3 + 0.22 * k) * (1 + 0.05 * Math.sin(t * 0.4 + k)), 0, TAU); c.stroke(); }); break;
      case 'planes': for (let k = 0; k < 9; k++) {
        const h = (i) => hash(k, i, x.id.length), a = h(1) * TAU + t * 0.05 * (h(2) - 0.5), r = 0.2 + 0.7 * h(3), px = Math.sin(a) * r + 0.03 * noise1(t * 0.2, k), py = Math.cos(a) * r;
        c.save(); c.translate(px, py); c.rotate(h(4) * 3 + t * 0.1 * (h(5) - 0.5)); c.fillStyle = C[k % C.length]; const z = 0.06 * s * (0.6 + h(6)) * smooth(seg(u, h(7) * 0.4, h(7) * 0.4 + 0.15));
        c.beginPath(); if (k % 3 === 0) c.arc(0, 0, z, 0, TAU); else if (k % 3 === 1) { c.moveTo(0, -z * 1.3); c.lineTo(z * 1.1, z * 0.7); c.lineTo(-z * 1.1, z * 0.7); } else c.rect(-z * 1.4, -z * 0.6, z * 2.8, z * 1.2); c.fill(); c.restore(); } break;
      case 'points': for (let k = 0; k < Math.round(12 * s); k++) { const px = 0.85 * noise1(t * 0.15 + k * 3.1, 7 + k), py = 0.85 * noise1(t * 0.13 + k * 1.7, 19 + k); c.fillStyle = C[k % C.length]; c.beginPath(); c.arc(px, py, 0.012, 0, TAU); c.fill(); } break;
      case 'line': { c.strokeStyle = C[0]; c.lineWidth = 0.006 * s; c.lineCap = 'round'; c.beginPath(); const N = Math.max(2, Math.floor(200 * ease(u))); for (let k = 0; k < N; k++) { const q = k / 200; c.lineTo(0.8 * noise1(q * 6, 3 + x.id.length), 0.8 * noise1(q * 6, 11 + x.id.length)); } c.stroke(); break; }
      case 'grid': { c.strokeStyle = C[0]; c.lineWidth = 0.003 * s; for (let r = 0.2; r < 1; r += 0.2) { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } for (let k = 0; k < 12; k++) { const a = k / 12 * TAU + t * 0.02; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a), Math.sin(a)); c.stroke(); } break; }
      case 'stripes': { const w = 0.08 * s; c.rotate(0.4 + t * 0.01); for (let k = -14; k < 14; k++) { c.fillStyle = C[((k % C.length) + C.length) % C.length]; c.fillRect(k * w, -1.5, w, 3); } break; }
      case 'wash': c.fillStyle = C[0]; c.fillRect(-1.1, -1.1, 2.2, 2.2); break;
      case 'volumes': for (let k = 0; k < Math.min(12, Math.round(8 * s)); k++) {
        const m = pool[vi++ % pool.length], h = (i) => hash(k, i, 77), az = h(1) * TAU + t * 0.08 * (h(2) - 0.3), el = 0.15 + 0.9 * h(3);
        m.position.set(...dirAzEl(az, el)).multiplyScalar(6 + 3 * h(4)); m.rotation.set(t * 0.3 * h(5), t * 0.3 * h(6), 0); m.scale.setScalar(0.8 + 1.2 * h(7));
        m.material.color.set(C[k % C.length]); m.material.opacity = clamp(x.opacity ?? 1); m.material.transparent = m.material.opacity < 1; m.visible = true; S.three = true;
      } break;
    }
    c.restore();
  }
  return used;
}
