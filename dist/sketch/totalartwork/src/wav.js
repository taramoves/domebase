// Streaming multichannel WAV writer (24-bit PCM, WAVE_FORMAT_EXTENSIBLE). Writes to a file handle as samples
// arrive, then fills in the header; without file access it keeps the data in memory and downloads at the end.
export class WavWriter {
  constructor(N, sr) { this.N = N; this.sr = sr; this.frames = 0; this.peak = 0; this.parts = []; this.w = null; this.q = Promise.resolve(); }
  async open(fileHandle) { if (fileHandle) { this.w = await fileHandle.createWritable(); await this.w.write({ type: 'write', position: 0, data: this.header(0) }); } }
  header(frames) {
    const N = this.N, ba = N * 3, data = frames * ba, b = new DataView(new ArrayBuffer(68)); let o = 0;
    const str = (s) => { for (const ch of s) b.setUint8(o++, ch.charCodeAt(0)); }, u32 = (v) => { b.setUint32(o, v, true); o += 4; }, u16 = (v) => { b.setUint16(o, v, true); o += 2; };
    str('RIFF'); u32(60 + data); str('WAVE'); str('fmt '); u32(40); u16(0xfffe); u16(N); u32(this.sr); u32(this.sr * ba); u16(ba); u16(24);
    u16(22); u16(24); u32(0);                                   // extension: valid bits, channel mask 0 (ambisonics: no speaker positions)
    u32(0x00000001); u32(0x00100000); u32(0xaa000080); u32(0x719b3800);   // KSDATAFORMAT_SUBTYPE_PCM
    str('data'); u32(data);
    return b.buffer;
  }
  /** interleaved float samples (length = frames * N) */
  push(f32) {
    const n = f32.length, out = new Uint8Array(n * 3);
    for (let i = 0, o = 0; i < n; i++, o += 3) { let v = f32[i]; const a = Math.abs(v); if (a > this.peak) this.peak = a; v = Math.max(-1, Math.min(1, v)); const x = Math.round(v < 0 ? v * 8388608 : v * 8388607); out[o] = x & 255; out[o + 1] = (x >> 8) & 255; out[o + 2] = (x >> 16) & 255; }
    const pos = 68 + this.frames * this.N * 3; this.frames += n / this.N;
    if (this.w) this.q = this.q.then(() => this.w.write({ type: 'write', position: pos, data: out })); else this.parts.push(out);
    return this.q;
  }
  /** from an AudioBuffer, skipping the first `skip` frames */
  pushBuffer(buf, skip = 0) {
    const N = this.N, len = buf.length - skip; if (len <= 0) return this.q;
    const ch = Array.from({ length: N }, (_, c) => buf.getChannelData(c)), f = new Float32Array(len * N);
    for (let i = 0; i < len; i++) for (let c = 0; c < N; c++) f[i * N + c] = ch[c][i + skip];
    return this.push(f);
  }
  async close(name) {
    await this.q;
    if (this.w) { await this.w.write({ type: 'write', position: 0, data: this.header(this.frames) }); await this.w.close(); return; }
    const blob = new Blob([this.header(this.frames), ...this.parts], { type: 'audio/wav' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
  }
  get peakDb() { return this.peak > 0 ? 20 * Math.log10(this.peak) : -Infinity; }
}
