// The clock. Film time is (shot index i, seconds t into that shot).
//  - FLOW mode: t runs on and carries into the next shot, start to end, untouched.
//  - PERFORM mode: each shot plays to its end and then holds there (u stays at 1, the music keeps
//    breathing) until the performer cues the next shot. The progress of a shot can also be
//    played by hand (fader / MIDI CC1).
// rate scales everything (pictures and music tempo together).
import { SHOTS, starts, total } from './score.js';

export class Transport {
  constructor() { this.i = 0; this.t = 0; this.rate = 1; this.playing = false; this.mode = 'flow'; this.epoch = 0; this.ended = false; }
  get shot() { return SHOTS[this.i]; }
  get dur() { return SHOTS[this.i].dur; }
  get u() { return Math.min(1, this.t / this.dur); }
  get T() { return starts()[this.i] + Math.min(this.t, this.dur); }
  get total() { return total(); }
  step(dt) {
    if (!this.playing) return;
    this.t += dt * this.rate;
    if (this.mode === 'flow') {
      while (this.t >= this.dur) {
        if (this.i >= SHOTS.length - 1) { this.t = this.dur; this.playing = false; this.ended = true; break; }
        this.t -= this.dur; this.i++;
      }
    }
  }
  /** jump (anything that breaks continuity bumps epoch so the audio scheduler resets) */
  go(i, t = 0) { this.i = Math.max(0, Math.min(SHOTS.length - 1, i)); this.t = Math.max(0, t); this.epoch++; this.ended = false; }
  seekGlobal(T) {
    const s = starts(); let i = SHOTS.length - 1; while (i > 0 && s[i] > T) i--;
    this.go(i, Math.min(SHOTS[i].dur, T - s[i]));
  }
  next() { if (this.i < SHOTS.length - 1) this.go(this.i + 1, 0); }
  prev() { this.go(this.t > 2 || this.i === 0 ? this.i : this.i - 1, 0); }
  setU(u) { this.t = Math.max(0, Math.min(1, u)) * this.dur; this.epoch++; }
}
