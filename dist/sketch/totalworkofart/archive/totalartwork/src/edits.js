// What the shot editor changes, per shot, saved in the browser:
//   dur    : length in seconds
//   off    : core layers switched off (module names)
//   remap  : colour swaps [[fromHex, toHex], ...] applied to everything in the shot
//   extra  : added layers [{ id, type, on, colors: [...], opacity, size, speed, place: 'back'|'front', x, y }]
// Edits are keyed by shot number, so they survive changes to the running order.
import { SHOTS, DEFAULT_DURS } from './score.js';

const KEY = 'ta.edits.v2';
export const ED = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } })();
export const edit = (n) => (ED[n] ||= { off: [], remap: [], extra: [] });
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ED)); } catch (e) { /* full or private */ } };
/** apply saved durations to the score */
export function applyDurs() { SHOTS.forEach((s, i) => { const d = ED[s.n]?.dur; s.dur = d > 0 ? d : DEFAULT_DURS[i]; }); }
export function setDur(n, v) { edit(n).dur = v; save(); }
export function resetDurs() { for (const k in ED) delete ED[k].dur; save(); applyDurs(); }
export const layerOn = (n, mod) => !(ED[n]?.off || []).includes(mod);
export function toggleLayer(n, mod, on) { const e = edit(n); e.off = e.off.filter((m) => m !== mod); if (!on) e.off.push(mod); save(); }
export const remapOf = (n) => ED[n]?.remap || [];
export function setSwap(n, from, to) { const e = edit(n); e.remap = e.remap.filter((p) => p[0] !== from); if (to && to !== from) e.remap.push([from, to]); save(); }
export const extrasOf = (n) => ED[n]?.extra || [];
let uid = Date.now() % 100000;
export function addExtra(n, type, defaults) { const e = edit(n); const x = { id: 'x' + uid++, type, on: true, opacity: 1, size: 1, speed: 1, place: 'back', x: 0, y: 0.25, ...defaults }; e.extra.push(x); save(); return x; }
export function removeExtra(n, id) { const e = edit(n); e.extra = e.extra.filter((x) => x.id !== id); save(); }
/** copy one shot's colour swaps to every shot */
export function swapsEverywhere(n) { const r = remapOf(n); for (const s of SHOTS) if (s.n !== n) edit(s.n).remap = r.map((p) => p.slice()); save(); }
export function clearShot(n) { const d = ED[n]?.dur; ED[n] = { off: [], remap: [], extra: [] }; if (d) ED[n].dur = d; save(); }
/** what a shot's saved edits change, in words (empty if nothing that changes the picture) */
export function editsOf(n) {
  const e = ED[n]; if (!e) return '';
  const w = [];
  if (e.off?.length) w.push(e.off.join(', ') + ' switched off');
  if (e.remap?.length) w.push(e.remap.length + ' colour swap' + (e.remap.length > 1 ? 's' : ''));
  if (e.extra?.length) w.push(e.extra.length + ' added layer' + (e.extra.length > 1 ? 's' : ''));
  return w.join(', ');
}
/** forget every saved edit (lengths included) */
export function clearAll() { for (const k in ED) delete ED[k]; save(); applyDurs(); }
