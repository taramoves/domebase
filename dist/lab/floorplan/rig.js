/* rig.js — the speakers of a dome, one entry each, and everything that places and numbers them.

   A speaker is { n, az, el, d, sub }: its output number; its bearing in degrees clockwise from the
   front as seen from above; its height in degrees above the horizon; its distance from the dome's
   centre, 1 being the dome itself; and `sub` for a subwoofer, which takes a direct feed and is left
   out of the panning. `gain` and `hp` ride along when a SpatGRIS file carried them.

   These are places in the room, not places on a drawing. The plate is drawn from above with the back
   at the top, so it turns a bearing by 180; a drawing made looking up mirrors it. Each view does its
   own turning, and nothing stored here depends on which one is open.

   A ring is not stored. It is whatever speakers hang at one height, read off when it is needed, so a
   rig that is uneven — and many are — is the same kind of thing as one that is not. No DOM. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.rig = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var D = Math.PI / 180;
  var MAX = 256;                    // the most outputs SpatGRIS will address
  var SAME = 3;                     // speakers closer in height than this, in degrees, are one ring

  function fin(v) { return typeof v === "number" && isFinite(v); }
  function norm(a) { a %= 360; if (a < 0) a += 360; return a >= 359.9995 ? 0 : a; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* One speaker from anything that looks like one; null when it has no place to stand. */
  function make(q) {
    if (!q || !fin(+q.az) || !fin(+q.el)) return null;
    var s = { n: fin(+q.n) ? Math.max(0, Math.round(+q.n)) : 0, az: r3(norm(+q.az)), el: r3(clamp(+q.el, -90, 90)),
              d: q.d != null && fin(+q.d) ? r3(clamp(+q.d, 0, 20)) : 1, sub: q.sub ? 1 : 0 };
    if (fin(q.gain) && q.gain) s.gain = r3(q.gain);
    if (fin(q.hp) && q.hp > 0) s.hp = r3(q.hp);
    return s;
  }
  function copy(list) { return list.map(make); }

  /* x to the right of someone facing the front, y to the front, z up: SpatGRIS's own frame */
  function toXYZ(s) {
    var c = Math.cos(s.el * D) * s.d;
    return [c * Math.sin(s.az * D), c * Math.cos(s.az * D), Math.sin(s.el * D) * s.d];
  }
  function fromXYZ(x, y, z) {
    var h = Math.hypot(x, y), d = Math.hypot(h, z);
    if (d < 1e-9) return { az: 0, el: 0, d: 0 };
    return { az: h < 1e-6 ? 0 : norm(Math.atan2(x, y) / D), el: Math.atan2(z, h) / D, d: d };
  }

  /* The plate: azimuth from the back, radius in % of the way from the zenith to the screen's edge,
     `deg` the screen's span. A speaker below the edge is past 100. */
  function toPlate(s, deg) { return { az: norm(s.az + 180), r: (90 - s.el) / ((deg || 180) / 2) * 100 }; }
  function fromPlate(az, r, deg) {
    return { az: r3(norm(az + 180)), el: r3(clamp(90 - r / 100 * (deg || 180) / 2, -90, 90)) };
  }

  /* `n` speakers at one height. A full turn starts at `at`; a shorter arc is centred on it. */
  function ring(n, o) {
    n = clamp(Math.round(n) || 1, 1, MAX);
    var span = o.span == null ? 360 : clamp(+o.span, 1, 360), at = +o.at || 0, out = [], i;
    for (i = 0; i < n; i++) {
      var a = n === 1 ? at : span >= 360 ? at + 360 * i / n : at - span / 2 + span * i / (n - 1);
      out.push(make({ n: 0, az: a, el: +o.el || 0, d: o.d, sub: o.sub }));
    }
    return out;
  }

  /* The numbers no speaker has yet, lowest first. */
  function free(list, count) {
    var used = {}, out = [], k = 1;
    list.forEach(function (s) { used[s.n] = 1; });
    while (out.length < count) { if (!used[k]) out.push(k); k++; }
    return out;
  }
  function add(list, more) {
    var k = free(list, more.length);
    more.forEach(function (s, i) { s.n = k[i]; list.push(s); });
    return list;
  }

  /* The rings, highest first, each a list of indexes. A ring ends where the next speaker down hangs
     more than SAME below the ring's own top one, so a slow spiral does not read as one ring. */
  function rings(list, subs) {
    var ix = [], out = [], top = 0;
    list.forEach(function (s, i) { if (!!s.sub === !!subs) ix.push(i); });
    ix.sort(function (a, b) { return list[b].el - list[a].el || a - b; });
    ix.forEach(function (i) {
      if (!out.length || top - list[i].el > SAME) { out.push([]); top = list[i].el; }
      out[out.length - 1].push(i);
    });
    return out;
  }
  function ringOf(list, i) {
    var f = rings(list, list[i].sub).filter(function (r) { return r.indexOf(i) >= 0; });
    return f.length ? f[0] : [i];
  }

  /* Number the whole rig. `order` is bottom or top first; `way` goes round clockwise (`cw`),
     anticlockwise (`ccw`), or in left-right pairs from the start (`pairs`); `start` is the bearing a
     ring begins at; `first` the first speaker's number; `subs` the first subwoofer's, or nothing to
     carry on after the speakers. Returns the rig numbered, in its own order. */
  function number(list, o) {
    o = o || {};
    var out = copy(list), start = +o.start || 0, first = Math.max(1, Math.round(+o.first) || 1);
    function key(s) {
      var a = norm(s.az - start), near = a > 180 ? 360 - a : a;
      if (o.way === "pairs") return near + (a > 180 ? 0 : .25);      // the left one of a pair first
      if (o.way === "ccw") a = norm(-a);
      return a > 359 ? 0 : a;                                       // a hair before the start is the start
    }
    function run(subs, k) {
      var rs = rings(out, subs);
      if (o.order !== "top") rs.reverse();
      rs.forEach(function (r) {
        r.slice().sort(function (a, b) { return key(out[a]) - key(out[b]) || a - b; })
          .forEach(function (i) { out[i].n = k++; });
      });
      return k;
    }
    var next = run(0, first), want = Math.round(+o.subs) || 0;
    run(1, want > 0 ? want : next);
    return out;
  }

  /* Give speaker `i` the number `n`. Whoever had it takes the number `i` gives up, so numbering by
     hand, one click after another, never leaves two speakers on one output. */
  function assign(list, i, n) {
    var old = list[i].n;
    list.forEach(function (s, j) { if (j !== i && s.n === n) s.n = old; });
    list[i].n = n;
    return list;
  }

  /* What is wrong with the numbers (shared, or outside 1 to 256), and which are skipped. */
  function problems(list) {
    var seen = {}, dup = [], out = [], gaps = [], max = 0, k;
    list.forEach(function (s) {
      seen[s.n] = (seen[s.n] || 0) + 1;
      if (s.n < 1 || s.n > MAX) out.push(s.n);
      else max = Math.max(max, s.n);
    });
    for (k in seen) if (seen[k] > 1) dup.push(+k);
    for (k = 1; k < max; k++) if (!seen[k]) gaps.push(k);
    return { dup: dup.sort(function (a, b) { return a - b; }), out: out, gaps: gaps };
  }
  /* 1, 2, 3, 7 as "1–3, 7" */
  function runs(a) {
    var out = [], i = 0, j;
    while (i < a.length) {
      j = i;
      while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
      out.push(j > i ? a[i] + "–" + a[j] : "" + a[i]);
      i = j + 1;
    }
    return out.join(", ");
  }
  function sorted(list) { return list.slice().sort(function (a, b) { return a.n - b.n; }); }

  return { MAX: MAX, make: make, copy: copy, norm: norm, toXYZ: toXYZ, fromXYZ: fromXYZ, toPlate: toPlate,
           fromPlate: fromPlate, ring: ring, add: add, rings: rings, ringOf: ringOf, number: number,
           assign: assign, problems: problems, runs: runs, sorted: sorted };
});
