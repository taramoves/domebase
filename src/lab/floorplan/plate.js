/* plate.js — the dome master: the panels, projectors and speakers on one circle, and the hand on it.

   The plate is drawn from above with the back of the house at the top. A panel is painted by
   clicking, a ring resized by its edge, a projector dragged. A speaker is its own: a drag moves that
   one, alt turns the ring it hangs in, shift raises or lowers the ring. While numbering is on, a
   click gives the speaker the next number instead of choosing it. */
var plate = (function () {
  "use strict";
  var CX = dome.CX, K = dome.K, RAD = Math.PI / 180, COL = ["#fff", "#e5484d", "#f5c518", "#2f6fed", "#000"];
  var RIM = 106;                            // a speaker below the screen's edge is drawn just off it, at this %
  var SPW = 8, SPH = 10, SUB = 6;           // a mark's size, in % of the radius
  var hv = null, drag = null, paintAs = 0, sel = -1, next = 0, tell = function () {};
  var svg = $("s");

  /* the ring radii in %, from widths where an empty one shares what is left */
  function edges() {
    var fixed = 0, open = 0, auto = 0, scale = 1, b = [0];
    S.w.forEach(function (v) { if (v == null) open++; else fixed += v; });
    if (open && fixed < 100) auto = (100 - fixed) / open;
    else if (open) { auto = .5; scale = (100 - .5 * open) / fixed; }
    else scale = 100 / fixed;
    S.w.forEach(function (v) { b.push(b[b.length - 1] + (v == null ? auto : v * scale)); });
    return b;
  }
  function band(v, b) { var k = 0; while (k < S.N.length - 1 && v >= b[k + 1]) k++; return k; }

  function at(az, r) { return { t: az, x: CX + r * K * Math.sin(az * RAD), y: CX - r * K * Math.cos(az * RAD) }; }
  function spAt(s) { var p = rig.toPlate(s, F.deg); return at(p.az, Math.min(RIM, p.r)); }
  function size(s) { return s.sub ? [SUB, SUB] : [SPW, SPH]; }
  function mark(s, p, more) {
    var z = size(s);
    return '<rect x="' + -z[0] * K / 2 + '" y="' + -z[1] * K / 2 + '" width="' + z[0] * K + '" height="' + z[1] * K +
           '" transform="translate(' + p.x.toFixed(2) + " " + p.y.toFixed(2) + ") rotate(" + p.t.toFixed(2) + ')" ' + more + "/>";
  }
  function group(on, h) { return '<g style="display:' + (on ? "" : "none") + '">' + h + "</g>"; }

  function panels() {
    var b = edges(), h = "";
    S.N.forEach(function (m, k) {
      for (var i = 0; i < m; i++) {
        var id = k + "-" + i;
        h += '<path data-id="' + id + '" d="' + dome.cellPath(k, i, m, b[k] * K, b[k + 1] * K, S.shape) +
             '" fill="' + COL[S.col[id] || 0] + '" stroke="#000" stroke-width=".6"/>';
      }
    });
    return h;
  }
  function lamps() {
    return S.circ.map(function (g) {
      var c = at(g.az, g.d);
      return '<circle cx="' + c.x.toFixed(2) + '" cy="' + c.y.toFixed(2) + '" r="' + Math.max(0, g.dia / 2 * K) +
             '" fill="none" stroke="#0a9b6e" stroke-width="1.2"/>';
    }).join("");
  }
  /* a number two speakers share is ringed in red on both, so it is found by looking */
  function speakers(numbers) {
    var dup = rig.problems(S.sp).dup;
    return S.sp.map(function (s) {
      var p = spAt(s), bad = dup.indexOf(s.n) >= 0 || s.n < 1 || s.n > rig.MAX;
      var h = mark(s, p, 'fill="' + (s.sub ? "#000" : "#ff8a3d") + '" fill-opacity=".9" stroke="' + (bad ? "#e5484d" : "#333") +
                         '" stroke-width="' + (bad ? 3 : 1) + '"');
      if (numbers) h += '<text x="' + p.x.toFixed(2) + '" y="' + p.y.toFixed(2) + '" text-anchor="middle" dominant-baseline="central" font-size="' +
        (s.sub ? 9 : 10) + '" fill="' + (s.sub ? "#fff" : "#000") + '" font-family="Arial,Helvetica,sans-serif" pointer-events="none">' + s.n + "</text>";
      return h;
    }).join("");
  }
  function hover() {
    var h = "", b, c;
    if (S.sp[sel]) h += mark(S.sp[sel], spAt(S.sp[sel]), 'fill="none" stroke="#000" stroke-width="3"');
    if (hv && hv.t === "e") {
      b = edges();
      h += '<circle cx="' + CX + '" cy="' + CX + '" r="' + b[hv.k + 1] * K + '" fill="none" stroke="#2f6fed" stroke-width="4"/>';
    } else if (hv && hv.t === "c" && S.circ[hv.g]) {
      c = at(S.circ[hv.g].az, S.circ[hv.g].d);
      h += '<circle cx="' + c.x.toFixed(2) + '" cy="' + c.y.toFixed(2) + '" r="' + Math.max(4, S.circ[hv.g].dia / 2 * K) +
           '" fill="rgba(245,158,11,.25)" stroke="#f59e0b" stroke-width="2.5"/>';
    } else if (hv && hv.t === "s" && S.sp[hv.i]) {
      (hv.ring ? rig.ringOf(S.sp, hv.i) : [hv.i]).forEach(function (i) {
        h += mark(S.sp[i], spAt(S.sp[i]), 'fill="none" stroke="#2f6fed" stroke-width="3"');
      });
    }
    $("H").innerHTML = h;
  }
  function render() {
    if (sel >= S.sp.length) sel = -1;
    var v = VIEW.plate;
    $("D1").innerHTML = group(v.p, panels());
    $("D2").innerHTML = group(v.c, lamps()) + group(v.s, speakers(v.n));
    if (v.t && !$("tpi").getAttribute("href")) $("tpi").setAttribute("href", "testpattern.jpg");
    $("T").style.display = v.t ? "" : "none";
    $("T").setAttribute("opacity", VIEW.op / 100);
    hover();
  }

  /* ---- the hand ------------------------------------------------------------------------- */
  function pos(e) { var r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 680, (e.clientY - r.top) / r.height * 680]; }
  function angle(x, y) { return Math.atan2(x - CX, CX - y) / RAD; }
  function away(x, y) { return Math.hypot(x - CX, y - CX) / K; }
  function hit(x, y, panelsOnly) {
    var v = VIEW.plate, i, b, q, best = null, near = 1e9;
    if (!panelsOnly && v.s) for (i = S.sp.length - 1; i >= 0; i--) {
      var p = spAt(S.sp[i]), z = size(S.sp[i]), c = Math.cos(p.t * RAD), n = Math.sin(p.t * RAD), dx = x - p.x, dy = y - p.y;
      if (Math.abs(dx * c + dy * n) <= z[0] * K / 2 && Math.abs(dy * c - dx * n) <= z[1] * K / 2) return { t: "s", i: i };
    }
    if (!panelsOnly && v.c) {
      S.circ.forEach(function (g, j) {
        var c = at(g.az, g.d), d = Math.hypot(x - c.x, y - c.y);
        if (d <= Math.max(9, g.dia * K) && d < near) { near = d; best = { t: "c", g: j }; }
      });
      if (best) return best;
    }
    if (!v.p) return null;
    b = edges(); q = away(x, y);
    if (!panelsOnly) {
      near = 6;
      for (i = 1; i < S.N.length; i++) if (Math.abs(q - b[i]) * K < near) { near = Math.abs(q - b[i]) * K; best = { t: "e", k: i - 1 }; }
      if (best) return best;
    }
    if (q > 100) return null;
    var k = band(q, b), a = rig.norm(angle(x, y));
    return { t: "p", k: k, i: Math.min(S.N[k] - 1, Math.floor(a / (360 / S.N[k]))) };
  }
  function tint(h) {
    var id = h.k + "-" + h.i, el = svg.querySelector('[data-id="' + id + '"]');
    if (paintAs) S.col[id] = paintAs; else delete S.col[id];
    if (el) el.setAttribute("fill", COL[paintAs]);
  }

  svg.addEventListener("pointerdown", function (e) {
    var p = pos(e), h = hit(p[0], p[1]);
    if (h && h.t === "e" && e.shiftKey) h = hit(p[0], p[1], true);
    if (!h) { if (sel >= 0) choose(-1); return; }
    drag = { h: h, x: p[0], y: p[1], a: angle(p[0], p[1]), r: away(p[0], p[1]), cx: e.clientX, cy: e.clientY, moved: false, was: state.snap() };
    if (h.t === "s") {
      drag.m = e.altKey ? "turn" : e.shiftKey ? "lift" : "move";
      drag.from = spAt(S.sp[h.i]);
      drag.ring = rig.ringOf(S.sp, h.i).map(function (i) { return { i: i, az: S.sp[i].az, el: S.sp[i].el }; });
    } else if (h.t === "c") { drag.m = e.altKey ? "turn" : "move"; drag.az = S.circ[h.g].az; drag.d = S.circ[h.g].d; }
    else if (h.t === "p" && e.shiftKey) { drag.m = "paint"; paintAs = S.col[h.k + "-" + h.i] === 4 ? 0 : 4; tint(h); }
    hv = h; hover();
    svg.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  svg.addEventListener("pointermove", function (e) {
    var p = pos(e), x = p[0], y = p[1], h, d = drag, snap = e.ctrlKey || e.metaKey;
    if (!d) {
      h = hit(x, y);
      if (h && h.t === "s" && (e.altKey || e.shiftKey)) h.ring = 1;
      if (JSON.stringify(h) !== JSON.stringify(hv)) { hv = h; hover(); }
      svg.style.cursor = h ? (h.t === "e" ? "nesw-resize" : "pointer") : "";
      return;
    }
    if (!d.moved && d.m !== "paint" && Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 4) return;
    d.moved = true;
    h = d.h;
    if (h.t === "p") {
      if (d.m !== "paint") return;
      h = hit(x, y, true);
      if (h) tint(h);
      return;
    }
    if (h.t === "e") {
      var b = edges();
      if (!d.held) {                                     // the rings inside the one moved stay where they are
        for (var j = 0; j < h.k; j++) if (S.w[j] == null) S.w[j] = +(b[j + 1] - b[j]).toFixed(2);
        d.held = S.circ.map(function (g) { var k = band(g.d, b); return { k: k, f: Math.min(1, (g.d - b[k]) / (b[k + 1] - b[k] || 1)) }; });
        b = edges();
      }
      S.w[h.k] = +Math.max(.3, Math.min(100, away(x, y)) - b[h.k]).toFixed(2);
      b = edges();
      S.circ.forEach(function (g, i) { var m = d.held[i]; g.d = +(b[m.k] + m.f * (b[m.k + 1] - b[m.k])).toFixed(2); });
    } else if (h.t === "c") {
      var g = S.circ[h.g];
      if (d.m === "move") g.d = +Math.max(0, Math.min(100, d.d + away(x, y) - d.r)).toFixed(1);
      else { var a = d.az + angle(x, y) - d.a; g.az = +rig.norm(snap ? Math.round(a / 15) * 15 : a).toFixed(1); }
    } else if (d.m === "move") {
      var tx = d.from.x + x - d.x, ty = d.from.y + y - d.y, q = rig.fromPlate(angle(tx, ty), Math.min(RIM, away(tx, ty)), F.deg), s = S.sp[h.i];
      s.az = rig.norm(to(q.az, snap)); s.el = to(q.el, snap);
    } else {
      var da = angle(x, y) - d.a, de = (d.r - away(x, y)) / 100 * F.deg / 2;
      if (snap) { da = Math.round(da / 5) * 5; de = Math.round(de / 5) * 5; }
      d.ring.forEach(function (o) {
        if (d.m === "turn") S.sp[o.i].az = rig.norm(to(o.az + da));
        else S.sp[o.i].el = Math.max(-90, Math.min(90, to(o.el + de)));
      });
    }
    render();
    tell();
  });
  function to(v, snap) { return snap ? Math.round(v / 5) * 5 : Math.round(v * 10) / 10; }
  function up() {
    if (!drag) return;
    var d = drag, h = d.h;
    drag = null;
    if (!d.moved && h.t === "p" && d.m !== "paint") { paintAs = ((S.col[h.k + "-" + h.i] || 0) + 1) % 4; tint(h); }
    if (!d.moved && h.t === "s") {
      if (next) { rig.assign(S.sp, h.i, next); next = Math.min(rig.MAX, next + 1); }
      sel = h.i;
    } else if (h.t === "s") sel = h.i;
    if (state.snap() !== d.was) { state.push(d.was); state.changed(); }
    else { hover(); tell(); }
  }
  svg.addEventListener("pointerup", up);
  svg.addEventListener("pointercancel", up);
  svg.addEventListener("pointerleave", function () { if (!drag) { hv = null; hover(); } });

  function choose(i) { sel = i; hover(); tell(); }

  /* the plate on paper: the rings without their panels, every speaker and its number, and which way
     the room faces, since a list of bearings is no use to someone who cannot tell the front */
  function sheet() {
    var h = edges().slice(1).map(function (r) {
      return '<circle cx="340" cy="340" r="' + (r * K).toFixed(1) + '" fill="none" stroke="#c9c9c9" stroke-width=".7"/>';
    }).join("");
    function word(y, t) { return '<text x="340" y="' + y + '" text-anchor="middle" font-size="13" font-family="Arial,Helvetica,sans-serif">' + t + "</text>"; }
    return '<svg viewBox="-40 -60 760 800">' + h + lamps() + speakers(1) + word(-42, "back") + word(732, "front") + "</svg>";
  }

  return { render: render, edges: edges, sheet: sheet, choose: choose,
           selected: function () { return sel; },
           counting: function (n) { if (n !== undefined) next = n; return next; },
           onTell: function (f) { tell = f; } };
})();
