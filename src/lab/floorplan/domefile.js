/* domefile.js — one dome, one file.

   Everything a dome is: its name, the room's size and the screen's lean, the panels, the speakers,
   the projectors and what stands on the floor. The page works on two objects, `S` for the dome and
   `F` for the floor; `pack` writes the pair as the file and `unpack` reads it back. A bearing in the
   file is clockwise from the front seen from above and a height is degrees above the horizon, so a
   page that draws the dome some other way can read it without knowing how this one does.

   unpack also takes what the page saved before there was such a file — a dome master, a room, or the
   two it kept in the browser — and turns the rings in them into speakers. No DOM. */
(function (root, factory) {
  if (typeof module === "object" && module.exports)
    module.exports = factory(require("./rig.js"), require("./dome.js"), require("./floorplan.js"), require("./presets.js"));
  else root.domefile = factory(root.rig, root.dome, root.floorplan, root.presets);
})(typeof globalThis !== "undefined" ? globalThis : this, function (rig, dome, FP, presets) {
  var APP = "domebase-dome", VERSION = 1;
  var SAT_N = [1, 2, 20, 40, 40, 80, 80, 80, 80, 80, 80, 80];      // the Satosphere's panels, band by band
  var PLAIN_N = [1, 12, 12];                                       // a ruled 30-degree net, for a dome whose panels are not known

  function fin(v) { return typeof v === "number" && isFinite(v); }
  function isList(v) { return Object.prototype.toString.call(v) === "[object Array]"; }
  function r2(v) { return Math.round(v * 100) / 100; }

  function panels(N) {
    var out = (N || []).map(function (v) { return Math.round(+v); }).filter(function (v) { return v >= 1 && v <= 400; });
    if (!out.length) return null;
    out = out.slice(0, 40);
    out[0] = 1;                                                    // the cap over the pole is one panel
    return out;
  }
  function blank(name) {
    return { name: name || "new dome", N: PLAIN_N.slice(), w: PLAIN_N.map(function () { return null; }), col: {}, shape: "quad",
             sp: [], mode: "Dome", circ: [], prj: { mode: "rings", r: 45, span: 360, at: 0 }, venue: {} };
  }
  /* What the welcome video says about the dome's own computer: the bearing it stands at, the software
     that maps, what plays into it, and the link a laptop sends by. All of it may be missing. */
  function venue(v) {
    var out = {};
    v = v || {};
    if (fin(v.computer)) out.computer = r2(rig.norm(v.computer));
    ["map", "play", "link"].forEach(function (k) { if (typeof v[k] === "string" && v[k].trim()) out[k] = v[k].trim().slice(0, 40); });
    return out;
  }
  function satCirc() {
    var out = [];
    [20, 45].forEach(function (d) { [45, 135, 225, 315].forEach(function (a) { out.push({ d: d, dia: 1.5, az: a }); }); });
    return out;
  }

  /* A dome the page ships with, by its key: { S, F } */
  function preset(key) {
    var p = presets.filter(function (q) { return q.key === key; })[0], F = FP.def(), S = blank(p ? p.name : "");
    if (!p) return { S: S, F: F };
    S.sp = p.speakers.map(function (q) { return rig.make({ n: q[0], az: q[1], el: q[2], sub: q[3], d: q[4] }); });
    if (key === "satosphere") {
      S.N = SAT_N.slice();
      S.w = [2.7, 5.4].concat(SAT_N.slice(2).map(function () { return null; }));
      S.circ = satCirc();
    }
    S.venue = venue(p.venue);
    if (p.projectors) S.circ = p.projectors.map(function (q) { return { d: q[1], dia: 1.5, az: rig.norm(q[0] + 180) }; });
    return { S: S, F: F };
  }

  function pack(S, F) {
    var half = (F.deg || 180) / 2, fl = FP.out(F).floor;
    return {
      app: APP, version: VERSION, name: S.name,
      units: "metres and degrees; az clockwise from the front seen from above, el above the horizon, " +
             "d 1 = on the dome; floor items x east, y back, rot clockwise from the back",
      dome: { radius: fl.R, wall: fl.wall, span: fl.deg, tilt: fl.tilt, tiltAz: rig.norm(fl.tiltAz + 180) },
      mode: S.mode,
      speakers: rig.copy(S.sp),
      projectors: S.circ.map(function (g, i) {
        return { n: i + 1, az: r2(rig.norm(g.az + 180)), el: r2(90 - g.d / 100 * half), dia: g.dia };
      }),
      panels: { rings: S.N.slice(), widths: S.w.slice(), shape: S.shape, colours: S.col },
      projectorRing: S.prj,
      venue: venue(S.venue),
      floor: { step: fl.step, items: fl.items }
    };
  }

  /* The speakers of a save from before: rings of evenly spread marks at % radii, numbered by
     counting them off, with some of them, and for the Satosphere five more, subwoofers. */
  function oldSpeakers(o, deg) {
    var list = [], n = 0, counts = o.spk.map(function (s) { return s.n; }).join();
    if (o.spk.map(function (s) { return [s.n, s.r, s.o || 0].join(":"); }).join() === "1:0:0,4:22:0,8:34:0,16:47:0,32:62:0,32:80:0")
      return preset("satosphere").S.sp;                            // the rig the page drew before it had the real one
    o.spk.forEach(function (s, r) {
      for (var i = 0; i < s.n; i++) {
        var p = rig.fromPlate(dome.azOf(s, i), s.r, deg);
        list.push(rig.make({ n: ++n, az: p.az, el: p.el, sub: o.lfe && (o.lfe[r] || []).indexOf(i) >= 0 }));
      }
    });
    var round = o.rig && o.rig.spk && o.rig.spk.mode === "round";
    if (!round && counts === "1,4,8,16,32,32") (o.sub || []).forEach(function (q) {
      var p = rig.fromPlate(q.az, q.r, deg);
      list.push(rig.make({ n: q.n, az: p.az, el: p.el, sub: 1 }));
    });
    return list;
  }
  function oldDome(o, F) {
    var S = preset("satosphere").S, i, p;
    S.sp = oldSpeakers(o, F.deg);
    if (isList(o.w) && o.w.length === SAT_N.length) S.w = o.w.map(function (v) { return fin(v) && v > 0 ? v : null; });
    S.col = o.col && typeof o.col === "object" ? o.col : {};
    S.shape = o.shape === "tri" ? "tri" : "quad";
    if (isList(o.circ) && o.circ.length) {
      S.circ = [];
      o.circ.forEach(function (g) {
        if (g.az !== undefined) S.circ.push({ d: +g.d || 0, dia: +g.dia || 1.5, az: rig.norm(+g.az || 0) });
        else for (i = 0; i < 4; i++)                               // a circle from when they were laid in fours
          S.circ.push({ d: +g.d || 0, dia: r2((+g.dia || 6) / 4), az: rig.norm((+o.az || 45) + 90 * i) });
      });
    }
    p = o.rig && o.rig.prj;
    if (p) S.prj = ring(p);
    S.name = same(S.sp, preset("satosphere").S.sp) ? "Satosphère" : "my dome";
    return S;
  }
  function same(a, b) {
    return a.length === b.length && a.every(function (s, i) {
      return s.n === b[i].n && Math.abs(s.el - b[i].el) < 1 && s.sub === b[i].sub;
    });
  }
  function ring(p) {
    p = p || {};
    return { mode: p.mode === "round" ? "round" : "rings", r: fin(p.r) ? Math.max(0, Math.min(100, p.r)) : 45,
             span: fin(p.span) ? Math.max(1, Math.min(360, p.span)) : 360, at: fin(p.at) ? rig.norm(p.at) : 0,
             circ: isList(p.circ) ? p.circ : undefined };
  }

  /* { S, F } from a file, or null when it is not one. A file that holds only a floor, or only a dome
     master, takes the other half from `have`. */
  function unpack(j, have) {
    if (!j || typeof j !== "object") return null;
    var S, F;
    if (j.app === APP) {
      var d = j.dome || {}, half;
      F = FP.load({ R: d.radius, wall: d.wall, deg: d.span, tilt: d.tilt, tiltAz: rig.norm((+d.tiltAz || 0) + 180),
                    step: (j.floor || {}).step, items: isList((j.floor || {}).items) ? j.floor.items : [] });
      half = F.deg / 2;
      S = blank(String(j.name || "").slice(0, 80));
      S.mode = j.mode === "Cube" ? "Cube" : "Dome";
      S.sp = (isList(j.speakers) ? j.speakers : []).map(rig.make).filter(Boolean);
      S.circ = (isList(j.projectors) ? j.projectors : []).filter(function (g) { return g && fin(g.az) && fin(g.el); })
        .map(function (g) { return { d: r2(Math.max(0, Math.min(100, (90 - g.el) / half * 100))), dia: fin(g.dia) ? g.dia : 1.5, az: r2(rig.norm(g.az + 180)) }; });
      var p = j.panels || {}, N = isList(p.rings) && panels(p.rings);
      if (N) {
        S.N = N;
        S.w = N.map(function (_, i) { var v = isList(p.widths) ? p.widths[i] : null; return fin(v) && v > 0 ? v : null; });
      }
      S.shape = p.shape === "tri" ? "tri" : "quad";
      S.col = {};
      Object.keys(p.colours || {}).forEach(function (k) { if (/^\d+-\d+$/.test(k) && p.colours[k] >= 1 && p.colours[k] <= 4) S.col[k] = Math.round(p.colours[k]); });
      S.prj = ring(j.projectorRing);
      S.venue = venue(j.venue);
      return { S: S, F: F };
    }
    var master = j.dome && isList(j.dome.spk) ? j.dome : j.state && isList(j.state.spk) ? j.state : isList(j.spk) ? j : null;
    F = j.floor ? FP.load(j) : isList(j.items) ? FP.load(j) : null;
    if (!master && !F) return null;
    have = have || preset("satosphere");
    F = F || have.F;
    return { S: master && master.spk.length ? oldDome(master, F) : have.S, F: F };
  }

  return { APP: APP, blank: blank, panels: panels, preset: preset, presets: presets, pack: pack, unpack: unpack, venue: venue };
});
