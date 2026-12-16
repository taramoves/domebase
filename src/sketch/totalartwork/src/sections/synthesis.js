// VIII. The end (32–33): the pictures and the point's sound are klee's; this module holds the ending together:
// a low held fifth under the lines as they draw back, and the fade to black once the point has gone.
import { smooth, seg, dirAzEl } from '../util.js';
import { SHOTS } from '../score.js';

export default {
  name: 'synthesis',
  frame(S) { if (S.n === '33') S.fade = 1 - smooth(seg(S.u, 0.86, 1)); },
  events(n, a, b, j, out) {
    const D = SHOTS[j].dur;
    if (n === '32') [[0.28, 45], [0.3, 52]].forEach(([u0, m], k) => { const t = u0 * D; if (t >= a && t < b) out.push({ t, kind: 'tone', midi: m, dur: 0.4 * D, attack: 3, release: 5, type: 'sine', gain: 0.035, dir: dirAzEl(k * 3.1, 0.3), wet: 0.6 }); });
  },
};
