/* page.js — the floor plan, the room stood up in 3d, and the tabs.

   The plan shares the master's frame — the top of the drawing is the back of the house — so the
   three views are three readings of one room. What is open is `S` and `F`, in state.js; a change
   here is push(), the change, done(). */
(function () {
  var FP = floorplan, SD = solid, BOX = 680, DEG = Math.PI / 180, T = floorplan.TYPES;
  var cam = { yaw: 0, pitch: 26, dist: 2.7, fov: 42 };
  var ui = { view: "d", map: "dome" }, drag = null;
  var carry = null, bankIds = [];
  var SW = [["floor", "floor"], ["grid", "grid"], ["walls", "wall"], ["dome", "panels"],
            ["seams", "seams"], ["speakers", "speakers"], ["projectors", "projectors"],
            ["exits", "exits"], ["items", "items"], ["names", "names"], ["colour", "colour"]];
  var FOCUS = /^(INPUT|SELECT|TEXTAREA)$/;

  function say(el, t) { $(el).textContent = t; }
  function push() { state.push(); }
  function done() { state.changed(); }
  function num(el, v, fix) { var s = (+v).toFixed(fix == null ? 2 : fix); if (s.indexOf(".") >= 0) s = s.replace(/\.?0+$/, ""); el.value = s; }
  function snapTo(v, s) { return s > 0 ? Math.round(v / s) * s : v; }

  /* The dome's own numbers as the drawings want them: the ring radii in %, the panel counts, every
     speaker where it hangs, and the projectors and exits on the plate. */
  function facts() {
    var b = plate.edges(), out = { rings: b, panels: S.N, shape: S.shape, circ: [], exits: [] };
    out.spk = S.sp.map(function (s) {
      return { az: rig.norm(s.az + 180), el: s.el, d: s.d, n: s.n, lfe: s.sub, w: s.sub ? 6 : 8, h: s.sub ? 6 : 10 };
    });
    S.circ.forEach(function (g) { out.circ.push({ az: g.az, r: g.d, dia: g.dia }); });
    Object.keys(S.col).forEach(function (id) {
      var p = id.split("-"), k = +p[0];
      if (S.col[id] !== 4 || k < 1 || !(+p[1] < S.N[k])) return;
      out.exits.push({ az: (+p[1] + 0.5) * 360 / S.N[k], r: (b[k] + b[k + 1]) / 2 });
    });
    return out;
  }
  function shell() { return { R: F.R, wall: F.wall, deg: F.deg, tilt: F.tilt, tiltAz: F.tiltAz }; }

  /* ---- the plan ------------------------------------------------------------------------- */
  function fitFloor() {
    var c = $("fcv"), s = $("fs");
    var n = Math.max(160, Math.min(c.clientWidth, c.clientHeight) - 40);
    s.style.width = n + "px";
    s.style.height = n + "px";
  }
  function fitDome() {
    var c = $("dcv"), s = $("s");
    var n = Math.max(160, Math.min(c.clientWidth, c.clientHeight) - 40);
    s.style.width = n + "px";
    s.style.height = n + "px";
  }
  function master2d() {
    var f = facts(), h = "", U = 340 / F.R;                 // px to the metre in the 680 box
    /* Every reading of the master lands on the plan where the screen does, so a tilt turns the
       master's circles into the ellipse the tilted rim makes. */
    function at(az, pct) {
      return px(SD.planPoint(az, pct, shell()));
    }
    function px(p) {
      return [(340 + p[0] * U).toFixed(1), (340 - p[1] * U).toFixed(1)];
    }
    for (var i = 1; i < f.rings.length; i++) {
      var q = [], j;
      for (j = 0; j <= 96; j++) q.push(at(360 * j / 96, f.rings[i]).join(","));
      h += '<polyline points="' + q.join(" ") + '" fill="none" stroke="#c9c9c9" stroke-width=".6"/>';
    }
    f.spk.forEach(function (s) {
      var p = px(SD.speakerPoint(s, shell()));
      h += '<rect x="' + (-s.w * 1.7).toFixed(1) + '" y="' + (-s.h * 1.7).toFixed(1) + '" width="' + (s.w * 3.4).toFixed(1) +
           '" height="' + (s.h * 3.4).toFixed(1) + '" transform="translate(' + p[0] + " " + p[1] + ") rotate(" + s.az.toFixed(1) +
           ')" fill="' + (s.lfe ? "#c9c9c9" : "#fff") + '" stroke="#c9c9c9" stroke-width=".7"/>';
    });
    f.circ.forEach(function (g) {
      var p = at(g.az, g.r);
      h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + Math.max(.8, g.dia / 2 * 3.4).toFixed(1) + '" fill="none" stroke="#c9c9c9" stroke-width=".7"/>';
    });
    f.exits.forEach(function (e) {
      var p = at(e.az, e.r), x = +p[0], y = +p[1];
      h += '<rect x="' + (x - 2.5) + '" y="' + (y - 2.5) + '" width="5" height="5" fill="#000"/>';
    });
    return h;
  }
  function drawFloor() {
    if (ui.view !== "f" && ui.view !== "a") return;
    var R = F.R, U = 340 / R, i, h = "", st = F.step, n;
    while (st * U < 5) st *= 2;
    n = Math.floor(R / st);
    for (i = -n; i <= n; i++) {
      var p = (340 + i * st * U).toFixed(1);
      h += '<line x1="' + p + '" y1="0" x2="' + p + '" y2="680" stroke="#c9c9c9" stroke-width=".6"/>' +
           '<line x1="0" y1="' + p + '" x2="680" y2="' + p + '" stroke="#c9c9c9" stroke-width=".6"/>';
    }
    $("g1").innerHTML = h;
    h = '<circle cx="340" cy="340" r="340" fill="none" stroke="#000" stroke-width="1"/>';
    if (F.show.dome) h += master2d();
    $("g2").innerHTML = h;
    h = ""; var lab = "";
    F.items.forEach(function (it) {
      var t = T[it.t], w = it.w * U, d = it.d * U, p = FP.m2p(F, it.x, it.y, BOX);
      var body = t.round
        ? '<circle r="' + (w / 2).toFixed(1) + '"/>'
        : '<rect x="' + (-w / 2).toFixed(1) + '" y="' + (-d / 2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + d.toFixed(1) + '"/>';
      h += '<g transform="translate(' + p[0].toFixed(1) + " " + p[1].toFixed(1) + ") rotate(" + it.rot.toFixed(1) + ')" fill="' +
           (F.show.colour ? t.c : "#fff") + '" stroke="#000" stroke-width="' + (it.id === F.sel ? 1.4 : .9) + '">' + body + "</g>";
      /* the name only where it fits the item's own box, so a ring of small things reads as a ring
         and not as a pile of words */
      if (F.show.names && w >= t.n.length * 5.4 + 6 && d >= 13)
        lab += '<text x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="10">' + t.n + "</text>";
    });
    if (carry && carry.over) {                       // the one the pointer is carrying, where it would land
      var ct = T[carry.t], cw = ct.w * U, cd = ct.d * U, cp = FP.m2p(F, carry.x, carry.y, BOX);
      var cb = ct.round
        ? '<circle r="' + (cw / 2).toFixed(1) + '"/>'
        : '<rect x="' + (-cw / 2).toFixed(1) + '" y="' + (-cd / 2).toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + cd.toFixed(1) + '"/>';
      h += '<g transform="translate(' + cp[0].toFixed(1) + " " + cp[1].toFixed(1) + ')" fill="' + (F.show.colour ? ct.c : "#fff") +
           '" stroke="#000" stroke-width="1" opacity=".55">' + cb + "</g>";
      if (F.show.names && cw >= 30)
        lab += '<text x="' + cp[0].toFixed(1) + '" y="' + cp[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="10">' + ct.n + "</text>";
    }
    $("g3").innerHTML = h;
    $("g4").innerHTML = lab;
    $("g5").innerHTML = handles();
  }
  function handles() {
    var it = FP.byId(F, F.sel);
    if (!it) return "";
    var U = 340 / F.R, p = FP.m2p(F, it.x, it.y, BOX), w = it.w * U, d = it.d * U, off = FP.TURNOFF * U;
    var h = '<g transform="translate(' + p[0].toFixed(1) + " " + p[1].toFixed(1) + ") rotate(" + it.rot.toFixed(1) + ')">';
    h += '<rect x="' + (-w / 2).toFixed(1) + '" y="' + (-d / 2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + d.toFixed(1) + '" fill="none" stroke="#000" stroke-width="1"/>';
    h += '<line x1="0" y1="' + (-d / 2).toFixed(1) + '" x2="0" y2="' + (-d / 2 - off).toFixed(1) + '" stroke="#000" stroke-width="1"/>';
    h += '<circle cx="0" cy="' + (-d / 2 - off).toFixed(1) + '" r="4" fill="#fff" stroke="#000" stroke-width="1"/>';
    FP.CORNERS.forEach(function (o) {
      h += '<rect x="' + (o[0] * w / 2 - 3.5).toFixed(1) + '" y="' + (-o[1] * d / 2 - 3.5).toFixed(1) + '" width="7" height="7" fill="#fff" stroke="#000" stroke-width="1"/>';
    });
    return h + "</g>";
  }

  /* ---- the pointer on the plan ---------------------------------------------------------- */
  function pin(e) {
    var r = $("fs").getBoundingClientRect();
    return FP.p2m(F, (e.clientX - r.left) / r.width * BOX, (e.clientY - r.top) / r.height * BOX, BOX);
  }
  function overPlan(e) {
    var el = document.elementFromPoint(e.clientX, e.clientY);
    return !!el && (el === $("fs") || $("fs").contains(el));
  }
  function grab() { return 7 / (340 / F.R); }
  function down(e) {
    var p = pin(e), h = FP.hit(F, p[0], p[1], grab(), F.sel);
    if (!h) { if (F.sel != null) { F.sel = null; drawFloor(); fields(); } return; }
    F.sel = h.it.id;
    drawFloor();
    fields();
    var mode = h.part === "corner" ? "corner" : h.part === "turn" ? "turn" : (e.altKey ? "turn" : "move");
    drag = { m: mode, i: h.i, it: h.it, x0: p[0], y0: p[1], a0: FP.az(h.it), dx: p[0] - h.it.x, dy: p[1] - h.it.y,
             s0: state.snap() };
    $("fs").setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function move(e) {
    if (!drag) return;
    var p = pin(e), it = drag.it, x = p[0], y = p[1];
    if (drag.m === "move") {
      x -= drag.dx; y -= drag.dy;
      if (e.ctrlKey) { x = snapTo(x, F.step); y = snapTo(y, F.step); }
      FP.move(it, x, y, F.R);
    } else if (drag.m === "turn") {
      var a = Math.atan2(p[0] - it.x, p[1] - it.y) / DEG;
      var rot = it.rot0 == null ? it.rot : it.rot0;
      if (drag.r0 == null) { drag.r0 = it.rot; }
      if (e.ctrlKey) { rot = drag.r0 + snapTo(a - drag.a0, 15); } else { rot = drag.r0 + (a - drag.a0); }
      FP.turn(it, rot);
    } else {
      if (e.ctrlKey) { x = snapTo(x, .1); y = snapTo(y, .1); }
      FP.resize(it, drag.i, x, y);
    }
    drawFloor();
    fields();
  }
  function up() {
    if (!drag) return;
    var s0 = drag.s0;
    drag = null;
    if (state.snap() !== s0) { state.push(s0); done(); } else fields();
  }

  /* ---- the room, stood up --------------------------------------------------------------- */
  function paint(ctx, list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i], s = m.s, j;
      ctx.beginPath();
      ctx.moveTo(s[0][0], s[0][1]);
      for (j = 1; j < s.length; j++) ctx.lineTo(s[j][0], s[j][1]);
      if (m.close) ctx.closePath();
      if (m.fill) { ctx.fillStyle = m.fill; ctx.fill(); }
      if (m.line) { ctx.strokeStyle = m.line; ctx.lineWidth = m.w || .7; ctx.stroke(); }
    }
  }
  function draw3d() {
    if (ui.view !== "g" && ui.view !== "a") return;
    var c = $("gc"), w = c.clientWidth, h = c.clientHeight, dpr = window.devicePixelRatio || 1;
    if (w < 8 || h < 8) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    var ctx = c.getContext("2d"), f = facts();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    var sc = SD.scene({
      R: F.R, wall: F.wall, deg: F.deg, tilt: F.tilt, tiltAz: F.tiltAz, map: ui.map,
      rings: f.rings, panels: f.panels, shape: f.shape, speakers: f.spk,
      projectors: f.circ, exits: f.exits, grid: F.step, show: F.show,
      items: F.items.map(function (it) {
        var t = T[it.t];
        return { n: t.n, x: it.x, y: it.y, w: it.w, d: it.d, h: t.h, round: t.round, r: it.w / 2,
                 c: FP.corners(it), fill: F.show.colour ? t.c : "#fff" };
      })
    });
    /* a leaning dome is a taller room, so the camera stands back and looks higher to hold it */
    var lean = Math.sin((F.tilt || 0) * DEG);
    var cm = SD.camera({ R: F.R, yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist * (1 + .55 * lean), fov: cam.fov,
                         target: [0, 0, F.R * (.35 + .6 * lean)], w: w, h: h });
    paint(ctx, SD.project(sc.ground, cm));
    paint(ctx, SD.project(sc.solids, cm));
    var lb = SD.projectLabels(sc.labels, cm), kept = [];
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lb.forEach(function (l) {
      /* the rig's own labels are numbered, so where two of them would sit on top of each other the
         farther one steps aside and the near one keeps its number readable */
      if (l.kind === "dev") {
        /* a speaker on the far side of the screen is drawn through it; its number need not be */
        if (l.n && l.n[0] * (cm.pos[0] - l.p[0]) + l.n[1] * (cm.pos[1] - l.p[1]) + l.n[2] * (cm.pos[2] - l.p[2]) <= 0) return;
        for (var i = 0; i < kept.length; i++) if (Math.hypot(kept[i][0] - l.x, kept[i][1] - l.y) < 14) return;
        kept.push([l.x, l.y]);
      }
      ctx.font = (l.kind === "dev" ? "9px" : "10px") + " Arial,Helvetica,sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff";
      ctx.strokeText(l.text, l.x, l.y);
      ctx.fillStyle = "#000";
      ctx.fillText(l.text, l.x, l.y);
    });
    say("gst", F.R + " m · wall " + F.wall + " m · " + F.deg + "°" +
              (F.tilt ? " · tilt " + F.tilt + "° at " + F.tiltAz + "°" : "") + " · " + pane.count() + " · " +
              f.circ.length + " projectors · " + f.exits.length + " exits · " + F.items.length + " items");
  }
  function gmove(e) {
    if (!drag || drag.m !== "cam") return;
    cam.yaw = (((drag.yaw + (e.clientX - drag.x) * .4) % 360) + 360) % 360;
    cam.pitch = Math.max(2, Math.min(88, drag.pitch - (e.clientY - drag.y) * .3));
    draw3d();
  }
  function preset(k) {
    if (k === "plan") { cam.yaw = 0; cam.pitch = 88; cam.dist = 2.6; }
    else if (k === "front") { cam.yaw = 0; cam.pitch = 4; cam.dist = 3.1; }
    else if (k === "34") { cam.yaw = 24; cam.pitch = 26; cam.dist = 2.7; }
    else { cam.yaw = 0; cam.pitch = 26; cam.dist = 2.7; cam.fov = 42; }
    draw3d();
  }

  /* ---- the panel ------------------------------------------------------------------------ */
  function setv(id, v, fix) { var el = $(id); if (document.activeElement !== el) num(el, v, fix); }
  function fields() {
    var it = FP.byId(F, F.sel);
    if (!it) F.sel = null;
    $("fsf").disabled = !it;
    $("ftn").textContent = it ? T[it.t].n + " · " + F.items.filter(function (q) { return q.t === it.t; }).length + " of " + F.items.length : F.items.length + " items";
    if (it) { setv("fx", it.x); setv("fy", it.y); setv("fw", it.w); setv("fd", it.d); setv("frt", it.rot, 1); }
    else ["fx", "fy", "fw", "fd", "frt"].forEach(function (k) { $(k).value = ""; });
    setv("fR", F.R); setv("fWa", F.wall); setv("fS", F.step);
    setv("gR", F.R); setv("gWa", F.wall);
    $("fc1").checked = !!F.show.grid;
    $("fc2").checked = !!F.show.dome;
    $("fc3").checked = !!F.show.names;
    $("fc4").checked = !!F.show.colour;
    SW.forEach(function (s) {
      var box = document.querySelector('#gsh input[data-s="' + s[0] + '"]');
      if (box) box.checked = !!F.show[s[0]];
    });
    say("fst", F.items.length + " items · R " + F.R + " m · grid " + F.step + " m");
    pane.draw();
  }
  function undo() {
    bankIds = [];
    pane.note(state.undo() ? "undone" : "nothing to undo");
  }
  function del() {
    var it = FP.byId(F, F.sel);
    if (!it) return;
    push();
    FP.del(F, it.id);
    F.sel = null;
    done();
  }
  function field(id) {
    var it = FP.byId(F, F.sel), v = parseFloat($(id).value);
    if (!it || !isFinite(v)) { fields(); return; }
    if (id === "fx" || id === "fy") FP.move(it, id === "fx" ? v : it.x, id === "fy" ? v : it.y, F.R);
    else if (id === "fw") it.w = Math.max(FP.MIN, v);
    else if (id === "fd") it.d = Math.max(FP.MIN, v);
    else if (id === "frt") FP.turn(it, v);
    done();
  }
  function room() {
    var R = Math.min(200, Math.max(1, parseFloat($("fR").value) || 10));
    F.R = R;
    F.wall = Math.max(0, Math.min(R, parseFloat($("fWa").value) || 0));
    F.deg = FP.degrees(parseFloat($("dG").value));
    F.tilt = FP.tiltDeg(parseFloat($("dT").value));
    F.tiltAz = FP.norm360((parseFloat($("dTa").value) || 0) + 180);   // typed from the front, kept from the back
    F.step = Math.max(.05, parseFloat($("fS").value) || .5);
    F.items.forEach(function (it) { FP.clampIn(it, F.R); });
    done();
  }
  /* The three readings side by side are the same three drawings, moved. A canvas draws into the
     element it lives in, so the all view borrows the master, the plan and the solids rather than
     growing a second copy of each: the containers go home first, then into the row. */
  function park() {
    $("stage").appendChild($("dcv"));
    $("fl").appendChild($("fcv"));
    $("gv").appendChild($("gcv"));
  }
  function spread() {
    $("sa").appendChild($("dcv"));
    $("sf").appendChild($("fcv"));
    $("sg").appendChild($("gcv"));
  }
  function view(v) {
    ui.view = v;
    park();
    $("stage").hidden = v !== "d";
    $("fl").hidden = v !== "f";
    $("gv").hidden = v !== "g";
    $("av").hidden = v !== "a";
    if (v === "a") spread();
    Array.prototype.forEach.call($("tabs").children, function (b) { b.className = b.getAttribute("data-v") === v ? "on" : ""; });
    if (v === "d") fitDome();
    if (v === "f") { fitFloor(); drawFloor(); }
    if (v === "g") { draw3d(); }
    if (v === "a") { fitDome(); fitFloor(); drawFloor(); draw3d(); }
    fields();
  }

  /* ---- wiring --------------------------------------------------------------------------- */
  var h = "";
  FP.ORDER.forEach(function (t) {
    h += '<button data-t="' + t + '"><i style="background:' + T[t].c + '"></i>' + T[t].n + "</button>";
  });
  $("fty").innerHTML = h;
  function place(t, x, y) {
    push();
    var it = FP.add(F, t, x, y);
    F.sel = it.id;
    done();
  }
  $("fty").onclick = function (e) {
    var b = e.target.closest ? e.target.closest("button[data-t]") : null;
    if (!b) return;
    if (b.getAttribute("data-drop")) { b.removeAttribute("data-drop"); return; }   // the click the drop earned
    place(b.getAttribute("data-t"), 0, 0);               // a plain click puts it in the middle
  };
  /* Dragging one out of the menu: the pointer carries the kind, the plan draws it where it would
     land, and letting go over the plan puts it down there. A press that never moves is still a
     click, so the menu works both ways. */
  $("fty").addEventListener("pointerdown", function (e) {
    var b = e.target.closest ? e.target.closest("button[data-t]") : null;
    if (!b || e.button) return;
    $("fty").querySelectorAll("button[data-drop]").forEach(function (x) { x.removeAttribute("data-drop"); });
    carry = { t: b.getAttribute("data-t"), el: b, px: e.clientX, py: e.clientY, moved: 0, over: false, x: 0, y: 0 };
  });
  addEventListener("pointermove", function (e) {
    if (!carry) return;
    if (!carry.moved && Math.hypot(e.clientX - carry.px, e.clientY - carry.py) < 4) return;
    if (!carry.moved) { carry.moved = 1; carry.el.className = "hot"; }
    e.preventDefault();
    carry.over = overPlan(e);
    if (carry.over) { var p = pin(e); carry.x = p[0]; carry.y = p[1]; }
    drawFloor();
  });
  addEventListener("pointerup", function (e) {
    if (!carry) return;
    var c = carry;
    carry = null;
    c.el.className = "";
    if (c.moved && c.over) { place(c.t, c.x, c.y); c.el.setAttribute("data-drop", "1"); }
    drawFloor();
  });
  addEventListener("pointercancel", function () {
    if (!carry) return;
    carry.el.className = "";
    carry = null;
    drawFloor();
  });
  h = "";
  SW.forEach(function (s) { h += '<label><input type="checkbox" data-s="' + s[0] + '"> ' + s[1] + "</label>"; });
  $("gsh").innerHTML = h;
  $("gsh").onchange = function (e) {
    var k = e.target.getAttribute("data-s");
    if (!k) return;
    F.show[k] = e.target.checked ? 1 : 0;
    state.look(); state.draw();
  };
  $("tabs").onclick = function (e) { var v = e.target.getAttribute("data-v"); if (v) view(v); };
  $("fl").getElementsByClassName("cv")[0].addEventListener("pointerdown", down);
  $("fs").addEventListener("pointermove", move);
  $("fs").addEventListener("pointerup", up);
  $("fs").addEventListener("pointercancel", up);
  $("gc").addEventListener("pointerdown", function (e) {
    drag = { m: "cam", x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch };
    $("gc").setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  $("gc").addEventListener("pointermove", gmove);
  $("gc").addEventListener("pointerup", function () { drag = null; });
  $("gc").addEventListener("pointercancel", function () { drag = null; });
  $("gc").addEventListener("wheel", function (e) {
    e.preventDefault();
    cam.dist = Math.max(1.15, Math.min(6, cam.dist * Math.exp(e.deltaY * .0012)));
    draw3d();
  }, { passive: false });
  $("gv").getElementsByClassName("pane")[0].onclick = function (e) {
    var k = e.target.getAttribute("data-cam");
    if (k) preset(k);
  };
  ["fR", "fWa", "fS"].forEach(function (id) { $(id).onchange = function () { push(); room(); }; });
  [["fc1", "grid"], ["fc2", "dome"], ["fc3", "names"], ["fc4", "colour"]].forEach(function (p) {
    $(p[0]).onchange = function () { F.show[p[1]] = $(p[0]).checked ? 1 : 0; state.look(); state.draw(); };
  });
  ["fx", "fy", "fw", "fd", "frt"].forEach(function (id) { $(id).onchange = function () { push(); field(id); }; });
  ["dG", "dT", "dTa"].forEach(function (id) { $(id).onchange = function () { push(); room(); }; });
  ["gR", "gWa", "dR", "dW"].forEach(function (id) {
    $(id).onchange = function () {
      $(/W$/.test(id) ? "fWa" : "fR").value = $(id).value;
      push(); room();
    };
  });
  $("gmap").onchange = function () { ui.map = $("gmap").value; draw3d(); };
  $("fdup").onclick = function () {
    var it = FP.byId(F, F.sel);
    if (!it) return;
    push();
    F.sel = FP.dupe(F, it).id;
    done();
  };
  $("fdel").onclick = del;
  $("frg").onclick = function () {
    var it = FP.byId(F, F.sel);
    if (!it) return;
    push();
    FP.ring(F, it, parseFloat($("frc").value) || 12, F.R);
    done();
  };
  /* ---- the bank of seats --------------------------------------------------------------- */
  h = "";
  FP.ORDER.forEach(function (t) { h += '<option value="' + t + '">' + T[t].n + "</option>"; });
  $("flt").innerHTML = h;
  $("flt").value = "chair";
  /* What the group asks for. The kind's own size, or the selected item's when it is that kind —
     so a bank can be laid out of a chair you already sized by hand. */
  function bankOpts() {
    var t = $("flt").value, sel = FP.byId(F, F.sel), size = sel && sel.t === t ? sel : T[t];
    return { shape: $("fsh").value, type: t, w: size.w, d: size.d,
             seats: +$("fln").value, rows: +$("flm").value,
             seatGap: +$("flg").value, rowGap: +$("flr").value, first: +$("fli").value,
             at: +$("flc").value, facing: $("flf").value, bearing: +$("flbr").value,
             aisles: +$("fla").value, aisleW: +$("flw").value, aisleAt: +$("flah").value, R: F.R };
  }
  function why(L) {
    return (L.outside ? " · " + L.outside + " past the wall" : "") + (L.aisle ? " · " + L.aisle + " in an aisle" : "");
  }
  function bankNote() {
    var L = FP.layout(bankOpts());
    if (!L.placed) { say("fbn", "nothing fits · a smaller first row, or a bigger room" + why(L)); return; }
    say("fbn", L.placed + " of " + L.asked + " seats fit" + why(L));
  }
  function bank() {
    var o = bankOpts(), L = FP.layout(o);
    if (!L.placed) { bankNote(); return; }
    push();
    bankIds.forEach(function (id) { FP.del(F, id); });     // the last bank of this kind steps aside
    bankIds = [];
    L.seats.forEach(function (s) {
      var it = FP.add(F, o.type, s.x, s.y);
      it.w = o.w; it.d = o.d; FP.turn(it, s.rot);
      bankIds.push(it.id);
    });
    F.sel = null;
    done();
    say("fbn", L.placed + " seats laid · " + o.rows + (o.rows === 1 ? " row" : " rows") + why(L));
  }
  $("flo").onclick = bank;
  ["input", "change"].forEach(function (ev) { $("flb").addEventListener(ev, bankNote); });
  $("fcl").onclick = function () { push(); F.items = []; F.sel = null; bankIds = []; done(); };
  $("fud").onclick = $("undo").onclick = undo;
  addEventListener("resize", function () { fitFloor(); fitDome(); draw3d(); });
  addEventListener("keydown", function (e) {
    if (FOCUS.test(document.activeElement.tagName)) return;
    var it = FP.byId(F, F.sel);
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
    if (ui.view === "g") {
      if (e.key === "r") preset("reset");
      return;
    }
    if (e.key >= "1" && e.key <= "4") { view(["d", "f", "g", "a"][+e.key - 1]); return; }
    if (ui.view === "d" && pane.key(e, d)) { e.preventDefault(); return; }
    if (ui.view !== "f") return;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); del(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); $("fdup").click(); return; }
    if (e.key === "Escape") { F.sel = null; drawFloor(); fields(); return; }
    if (d && it) {
      e.preventDefault();
      push();
      var s = e.shiftKey ? .1 : F.step;
      FP.move(it, it.x + d[0] * s, it.y + d[1] * s, F.R);
      done();
    }
  });

  state.onDraw(function () { plate.render(); drawFloor(); draw3d(); fields(); });
  view("d");
  state.draw();
  bankNote();
})();
