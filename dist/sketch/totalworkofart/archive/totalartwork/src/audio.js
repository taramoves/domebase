// Spatial synthesis engine.
// Two kinds of sound:
//   events      : notes with a start time (tone, organ, perc ...) scheduled ahead by the Scheduler
//   continuous  : named voices (drones, the point's tone) whose pitch / level / position follow the
//                 picture frame by frame. Modules return them from control(S) as { id: params }.
// Every sound has a direction in world coordinates (audience at the origin, +Y up, -Z front), so it is
// placed where its picture is: HRTF binaural on headphones, or equal-power panning for speakers.

import { mtof } from './util.js';
import { SHOTS } from './score.js';

const LOOK = 0.35; // seconds of film time scheduled ahead

// Spatial output: what you hear is binaural (HRTF, headphones) or equal-power (speakers). Alongside, every
// sound can be encoded to ambisonics (AmbiX: ACN channel order, SN3D normalisation, order 1–3), which is what
// is recorded as a multichannel WAV: live (Record), or rendered offline with the frames (exact timing).

/** real spherical harmonics, AmbiX (ACN / SN3D), for a world direction (+X right, +Y up, -Z front) */
export function ambiCoeffs(dir, order) {
  const L = Math.hypot(dir[0], dir[1], dir[2]) || 1, x = -dir[2] / L, y = -dir[0] / L, z = dir[1] / L;   // ambisonic axes: x front, y left, z up
  const c = [1];
  if (order >= 1) c.push(y, z, x);
  if (order >= 2) { const s3 = Math.sqrt(3); c.push(s3 * x * y, s3 * y * z, 0.5 * (3 * z * z - 1), s3 * x * z, s3 / 2 * (x * x - y * y)); }
  if (order >= 3) { const a = Math.sqrt(5 / 8), b = Math.sqrt(15), d = Math.sqrt(3 / 8);
    c.push(a * y * (3 * x * x - y * y), b * x * y * z, d * y * (5 * z * z - 1), 0.5 * z * (5 * z * z - 3), d * x * (5 * z * z - 1), b / 2 * z * (x * x - y * y), a * x * (x * x - 3 * y * y)); }
  return c;
}
const distGain = (d) => 4 / (4 + 0.7 * (Math.max(d, 4) - 4));   // the panner's inverse distance law, for the ambisonic mix
function reverbIR(ac, chans, seed) {
  const len = Math.floor(ac.sampleRate * 3.4), ir = ac.createBuffer(chans, len, ac.sampleRate);
  let r = seed * 9301 + 49297;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  for (let c = 0; c < chans; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((rnd() * 2 - 1) - lp) * (0.5 - 0.42 * i / len); d[i] = lp * Math.pow(1 - i / len, 2.6) * (i < 400 ? i / 400 : 1); } }
  return ir;
}

export class AudioEngine {
  constructor() { this.ac = null; this.spatial = 'HRTF'; this.cont = new Map(); this.live = new Set(); this.volume = 0.8; this.mode = 'listen'; this.tap = null; }
  init() {
    if (this.ac) return;
    const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback', sampleRate: 48000 });
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master = ac.createGain(); this.master.gain.value = this.volume;
    this.bus = ac.createGain(); this.bus.connect(comp);
    this.wetBus = ac.createGain(); this.wetBus.gain.value = 1;
    const conv = ac.createConvolver(); conv.buffer = reverbIR(ac, 2, 1); this.wetBus.connect(conv); const wg = ac.createGain(); wg.gain.value = 0.9; conv.connect(wg).connect(comp);
    comp.connect(this.master); this.master.connect(ac.destination);
    this.rec = ac.createMediaStreamDestination(); this.master.connect(this.rec);
    this._common(ac);
  }
  /** an engine that renders only the ambisonic mix into an OfflineAudioContext with (order+1)^2 channels */
  static offline(ctx, order) {
    const e = new AudioEngine(); e.ac = ctx; e.mode = 'ambi'; e.offline = true; e._common(ctx);
    ctx.destination.channelCount = (order + 1) ** 2; ctx.destination.channelCountMode = 'explicit'; ctx.destination.channelInterpretation = 'discrete';
    e.amb = e._ambiBus(order, ctx.destination); return e;
  }
  _common(ac) {
    const H = [0, 1, 0.62, 0.38, 0.3, 0.16, 0.12, 0.06, 0.08, 0.03, 0.03, 0.02, 0.025];   // organ wave (from the Triadic Ballet's mechanical organ)
    this.organWave = ac.createPeriodicWave(new Float32Array(H.length), new Float32Array(H));
    const nb = this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), nd = nb.getChannelData(0); let r = 7;
    for (let i = 0; i < nd.length; i++) { r = (r * 16807) % 2147483647; nd[i] = r / 1073741823.5 - 1; }
  }
  /** an ambisonic bus: N-channel merger (+ a diffuse reverb on the first-order channels) into dest */
  _ambiBus(order, dest) {
    const ac = this.ac, N = (order + 1) ** 2, merger = ac.createChannelMerger(N), out = ac.createGain();
    out.gain.value = 0.7; out.channelCount = N; out.channelCountMode = 'explicit'; out.channelInterpretation = 'discrete';
    merger.connect(out).connect(dest);
    const wet = ac.createGain();
    [1, 0.55, 0.55, 0.55].forEach((g, c) => { const cv = ac.createConvolver(); cv.normalize = true; cv.buffer = reverbIR(ac, 1, 11 + c); const gg = ac.createGain(); gg.gain.value = g * 0.9; wet.connect(cv).connect(gg).connect(merger, 0, c); });
    return { order, N, merger, wet, out };
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ac.currentTime, 0.05); }
  get now() { return this.ac ? this.ac.currentTime : 0; }

  // ---------- live ambisonic recording (an AudioWorklet hands the samples over in blocks) ----------
  async startTap(order, onData) {
    this.init(); const ac = this.ac;
    if (!this._wl) { await ac.audioWorklet.addModule(new URL('./rec-worklet.js', import.meta.url)); this._wl = true; }
    const N = (order + 1) ** 2, node = new AudioWorkletNode(ac, 'ambi-rec', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: N, channelCountMode: 'explicit', channelInterpretation: 'discrete', processorOptions: { n: N } });
    node.port.onmessage = (e) => { if (e.data === 'done') this._tapDone?.(); else onData(e.data); };
    const sink = ac.createGain(); sink.gain.value = 0; node.connect(sink).connect(ac.destination);
    this.tap = this._ambiBus(order, node); this.tap.node = node; this.tap.sink = sink;
    for (const v of this.cont.values()) v.pl.attach(v.last);   // voices already sounding join the recording
  }
  stopTap() {
    const t = this.tap; if (!t) return Promise.resolve();
    this.tap = null;
    return new Promise((res) => { this._tapDone = () => { t.out.disconnect(); t.node.disconnect(); t.sink.disconnect(); res(); }; t.node.port.postMessage('stop'); setTimeout(res, 1500); });
  }

  // ---------- routing ----------
  /** place a source: returns a placer with set(dir, dist, at) */
  _place(node, dir = [0, 0.5, -1], dist = 4, wet = 0.25) {
    const ac = this.ac, eng = this, pl = { pan: null, enc: null, amb: null };
    if (this.mode === 'listen') {
      const p = ac.createPanner();
      p.panningModel = this.spatial; p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = 0.7;
      const L = Math.hypot(...dir) || 1; p.positionX.value = dir[0] / L * dist; p.positionY.value = dir[1] / L * dist; p.positionZ.value = dir[2] / L * dist;
      node.connect(p); p.connect(this.bus);
      if (wet > 0) { const s = ac.createGain(); s.gain.value = wet; p.connect(s).connect(this.wetBus); }
      pl.pan = p;
    }
    pl.attach = (st) => {
      const amb = eng.mode === 'ambi' ? eng.amb : eng.tap; if (!amb || pl.amb === amb) return;
      const g = distGain(st.dist), c = ambiCoeffs(st.dir, amb.order);
      pl.enc = c.map((k, ch) => { const n = ac.createGain(); n.gain.value = k * g; node.connect(n); n.connect(amb.merger, 0, ch); return n; });
      if (st.wet > 0) { const s = ac.createGain(); s.gain.value = st.wet * g; node.connect(s).connect(amb.wet); }
      pl.amb = amb;
    };
    pl.set = (d, ds, at, tc) => {
      const L = Math.hypot(...d) || 1;
      if (pl.pan) { pl.pan.positionX.setTargetAtTime(d[0] / L * ds, at, tc); pl.pan.positionY.setTargetAtTime(d[1] / L * ds, at, tc); pl.pan.positionZ.setTargetAtTime(d[2] / L * ds, at, tc); }
      if (pl.enc) { const g = distGain(ds), c = ambiCoeffs(d, pl.amb.order); pl.enc.forEach((n, ch) => n.gain.setTargetAtTime(c[ch] * g, at, tc)); }
    };
    pl.attach({ dir, dist, wet });
    return pl;
  }
  _track(nodes, end) { if (this.offline) return; const v = { nodes, end }; this.live.add(v); setTimeout(() => this.live.delete(v), Math.max(0, (end - this.ac.currentTime) * 1000 + 200)); }
  stopAll() { if (!this.ac) return; for (const v of this.live) for (const n of v.nodes) { try { n.stop(); } catch (e) { /* not started */ } } this.live.clear(); }

  // ---------- events ----------
  play(ev, when) {
    const ac = this.ac; when = Math.max(when, this.offline ? 0 : ac.currentTime + 0.005);
    const f = ev.f ?? mtof(ev.midi ?? 60), gain = (ev.gain ?? 0.2), dir = ev.dir, dist = ev.dist ?? 4, wet = ev.wet ?? 0.25;
    if (ev.kind === 'tone') {
      const dur = ev.dur ?? 1, at = ev.attack ?? 0.02, rel = ev.release ?? 0.3, end = when + dur + rel;
      const g = ac.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(gain, when + at); g.gain.setValueAtTime(gain, when + Math.max(at, dur)); g.gain.exponentialRampToValueAtTime(0.0001, end);
      let head = g;
      if (ev.cutoff) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = ev.cutoff; lp.Q.value = ev.q ?? 0.7; lp.connect(g); head = lp; }
      const oscs = [];
      for (const [mul, amp] of ev.partials || [[1, 1]]) {
        const o = ac.createOscillator(); o.type = ev.type || 'sine'; o.frequency.setValueAtTime(f * mul, when);
        if (ev.glide) o.frequency.exponentialRampToValueAtTime(ev.glide * mul, when + dur);
        if (ev.detune) o.detune.value = ev.detune;
        const a = ac.createGain(); a.gain.value = amp; o.connect(a).connect(head); o.start(when); o.stop(end + 0.05); oscs.push(o);
      }
      this._place(g, dir, dist, wet); this._track(oscs, end);
    } else if (ev.kind === 'organ') {
      const dur = ev.dur ?? 0.3, end = when + dur + 0.08, g = ac.createGain();
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(gain, when + 0.014); g.gain.setValueAtTime(gain, when + dur); g.gain.linearRampToValueAtTime(0, end);
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.setPeriodicWave(this.organWave); o2.setPeriodicWave(this.organWave);
      o1.frequency.value = f; o2.frequency.value = f * 1.0025; const g2 = ac.createGain(); g2.gain.value = 0.45;
      o1.connect(g); o2.connect(g2).connect(g); o1.start(when); o2.start(when); o1.stop(end + 0.02); o2.stop(end + 0.02);
      const n = ac.createBufferSource(); n.buffer = this.noise; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 3); bp.Q.value = 2.5;
      const ng = ac.createGain(); ng.gain.setValueAtTime(0.06, when); ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.06); n.connect(bp).connect(ng).connect(g); n.start(when); n.stop(when + 0.08);
      this._place(g, dir, dist, wet); this._track([o1, o2, n], end);
    } else if (ev.kind === 'perc') {
      const k = ev.perc || 'wood', g = ac.createGain(), nodes = [];
      const dec = ev.decay ?? ({ wood: 0.12, drum: 0.5, click: 0.03, bell: 2.2, metal: 1.2, pluck: 0.6 }[k] || 0.2);
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(gain, when + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, when + dec);
      if (k === 'bell' || k === 'metal') {
        const ratios = k === 'bell' ? [1, 2.76, 5.4, 8.93] : [1, 1.48, 2.13, 3.17, 4.4];
        ratios.forEach((r, j) => { const o = ac.createOscillator(); o.frequency.value = f * r; const a = ac.createGain(); a.gain.setValueAtTime(0.5 / (j + 1), when); a.gain.exponentialRampToValueAtTime(0.0001, when + dec / (1 + j * 0.6)); o.connect(a).connect(g); o.start(when); o.stop(when + dec + 0.05); nodes.push(o); });
      } else {
        const o = ac.createOscillator(); o.type = k === 'pluck' ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(f * (k === 'drum' ? 2.2 : k === 'wood' ? 1.6 : 1), when); o.frequency.exponentialRampToValueAtTime(f, when + (k === 'drum' ? 0.06 : 0.02));
        o.connect(g); o.start(when); o.stop(when + dec + 0.05); nodes.push(o);
        if (k !== 'pluck') {
          const n = ac.createBufferSource(); n.buffer = this.noise; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = k === 'click' ? 5000 : f * 4; bp.Q.value = 1.5;
          const ng = ac.createGain(); ng.gain.setValueAtTime(k === 'click' ? 1.2 : 0.5, when); ng.gain.exponentialRampToValueAtTime(0.0001, when + Math.min(dec, 0.05)); n.connect(bp).connect(ng).connect(g); n.start(when, Math.random() * 0.5); n.stop(when + 0.1); nodes.push(n);
        }
      }
      this._place(g, dir, dist, wet); this._track(nodes, when + dec);
    }
  }

  // ---------- continuous voices ----------
  /** map: { id: { f, gain, dir, dist, type, cutoff, wet } }  absent ids fade out. at: context time (offline) */
  control(map, at) {
    if (!this.ac) return;
    const ac = this.ac, now = at ?? ac.currentTime, tc = 0.06;
    for (const [id, p] of Object.entries(map)) {
      // a voice with a non-finite value is skipped for this frame rather than throwing
      if (!Number.isFinite(p.f) || !Number.isFinite(p.gain ?? 0) || (p.cutoff != null && !Number.isFinite(p.cutoff)) || (p.dir && !p.dir.every(Number.isFinite))) {
        if (!this._warned?.[id]) { (this._warned ||= {})[id] = 1; console.warn('audio voice skipped (non-finite):', id, JSON.stringify(p)); }
        continue;
      }
      let v = this.cont.get(id);
      const st = { dir: p.dir || [0, 0.5, -1], dist: p.dist ?? 4, wet: p.wet ?? 0.3 };
      if (!v) {
        const o = ac.createOscillator(); o.type = p.type || 'sine'; o.frequency.setValueAtTime(p.f, now);
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(p.cutoff || 12000, now);
        const g = ac.createGain(); g.gain.setValueAtTime(0, now); o.connect(lp).connect(g);
        const pl = this._place(g, st.dir, st.dist, st.wet); o.start(now);
        v = { o, lp, g, pl }; this.cont.set(id, v);
      }
      v.last = st;
      v.o.frequency.setTargetAtTime(p.f, now, p.glide ?? tc);
      v.g.gain.setTargetAtTime(p.gain ?? 0.1, now, p.fade ?? 0.15);
      if (p.cutoff) v.lp.frequency.setTargetAtTime(p.cutoff, now, tc);
      if (p.dir) v.pl.set(st.dir, st.dist, now, tc);
      v.seen = true;
    }
    for (const [id, v] of this.cont) {
      if (v.seen) { v.seen = false; continue; }
      v.g.gain.setTargetAtTime(0, now, 0.4); v.o.stop(now + 2.5); this.cont.delete(id);
    }
  }
  releaseAll() { this.control({}); }
}

/** Looks ahead along the film clock and asks the modules for the notes that fall in each window. */
export class Scheduler {
  constructor(engine, transport, modules) { this.e = engine; this.tr = transport; this.mods = modules; this.head = null; this.epoch = -1; }
  reset() { this.head = null; this.e.stopAll(); }
  tick() {
    const tr = this.tr, e = this.e;
    if (!e.ac || !tr.playing) { this.head = null; return; }
    if (tr.epoch !== this.epoch) { this.epoch = tr.epoch; this.reset(); }
    if (!this.head) this.head = { i: tr.i, t: tr.t };
    if (this.head.i < tr.i) this.head = { i: tr.i, t: tr.t };    // fell behind (tab asleep): skip ahead
    // target = now + LOOK seconds of real time, in film time (may spill into later shots in flow mode)
    let ti = tr.i, tt = tr.t + LOOK * tr.rate;
    if (tr.mode === 'flow') while (tt >= SHOTS[ti].dur && ti < SHOTS.length - 1) { tt -= SHOTS[ti].dur; ti++; }
    const now = e.now;
    while (this.head.i < ti || (this.head.i === ti && this.head.t < tt)) {
      const j = this.head.i, a = this.head.t, b = j < ti ? SHOTS[j].dur : tt;
      if (b > a) {
        const evs = [];
        for (const m of this.mods) if (m.events) m.events(SHOTS[j].n, a, b, j, evs);
        for (const ev of evs) {
          let d = ev.t - tr.t; for (let k = tr.i; k < j; k++) d += SHOTS[k].dur;   // film seconds from now
          const when = now + 0.06 + d / tr.rate;
          if (when >= now) e.play(ev, when);
        }
      }
      if (j < ti) this.head = { i: j + 1, t: 0 }; else this.head.t = b;
    }
  }
}
