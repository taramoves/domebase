// Records the ambisonic bus: interleaves N channels and hands blocks of samples to the page.
class AmbiRec extends AudioWorkletProcessor {
  constructor(o) { super(); this.n = o.processorOptions.n; this.buf = []; this.on = true;
    this.port.onmessage = (e) => { if (e.data === 'stop') { this.flush(); this.on = false; this.port.postMessage('done'); } }; }
  process(inputs) {
    if (!this.on) return false;
    const inp = inputs[0], n = this.n, L = 128, fr = new Float32Array(L * n);
    for (let c = 0; c < n; c++) { const ch = inp[c]; if (ch) for (let i = 0; i < L; i++) fr[i * n + c] = ch[i]; }
    this.buf.push(fr); if (this.buf.length >= 48) this.flush();
    return true;
  }
  flush() { if (!this.buf.length) return; const out = new Float32Array(this.buf.length * 128 * this.n); let o = 0; for (const b of this.buf) { out.set(b, o); o += b.length; } this.port.postMessage(out, [out.buffer]); this.buf = []; }
}
registerProcessor('ambi-rec', AmbiRec);
