/* pane.js — the dome's own pane: the shelf and the files, the size, the speakers and their numbers,
   the projectors and the panels. What it edits is `S` and `F`, in state.js: push(), the change,
   changed(). `draw` fills the pane from them again, and the page calls it after every change. */
var pane = (function () {
  "use strict";
  var sure = "", VEN = [["vma", "map"], ["vpl", "play"], ["vli", "link"]];

  function push() { state.push(); }
  function done() { state.changed(); }
  function say(id, t) { $(id).textContent = t; }
  function note(t) { say("dfn", t); }
  function busy(id) { return document.activeElement === $(id); }
  function set(id, v) { if (!busy(id)) $(id).value = +(+v).toFixed(2); }
  function val(id, d) { var v = parseFloat($(id).value); return isFinite(v) ? v : d; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function each(list, f) { Array.prototype.forEach.call(list, f); }

  function count() {
    var subs = S.sp.filter(function (s) { return s.sub; }).length, n = S.sp.length - subs;
    return n + (n === 1 ? " speaker" : " speakers") + (subs ? " · " + subs + (subs === 1 ? " subwoofer" : " subwoofers") : "");
  }

  function draw() {
    var sp = S.sp[plate.selected()], p = rig.problems(S.sp), next = plate.counting();
    if (!busy("dnm")) $("dnm").value = S.name;
    say("dkeep", state.dirty() ? "not saved" : "saved");
    set("dR", F.R); set("dW", F.wall); set("dG", F.deg); set("dT", F.tilt); set("dTa", rig.norm(F.tiltAz + 180));
    $("dSh").value = S.shape;
    if (!busy("dN")) $("dN").value = S.N.join(" ");

    say("dst", count() + (S.sp.length ? " · " + rig.rings(S.sp).map(function (r) { return r.length; }).reverse().join("·") : ""));
    $("dbad").hidden = !(p.dup.length || p.out.length);
    say("dbad", (p.dup.length ? "shared: " + rig.runs(p.dup) + ". " : "") + (p.out.length ? "not between 1 and " + rig.MAX + ": " + rig.runs(p.out) + "." : ""));
    $("dgap").hidden = !p.gaps.length;
    say("dgap", "numbers not used: " + rig.runs(p.gaps));

    $("spf").disabled = !sp;
    say("spt", sp ? (sp.sub ? "subwoofer " : "speaker ") + sp.n : "none · click one on the dome");
    if (sp) { set("spn", sp.n); set("spa", sp.az); set("spe", sp.el); set("spd", sp.d); }
    else ["spn", "spa", "spe", "spd"].forEach(function (k) { $(k).value = ""; });
    $("sps").checked = !!(sp && sp.sub);

    $("nby").className = next ? "on" : "";
    say("nby", next ? "stop numbering" : "number by clicking");
    if (next) set("nnx", next);
    say("st", next ? "click speaker " + next + " · esc to stop" : "");

    set("dPr", S.circ.length);
    $("dPm").value = S.prj.mode;
    set("dPr2", S.prj.r); set("dPs", S.prj.span); set("dPa", rig.norm(S.prj.at + 180));
    ["dPr2", "dPs", "dPa"].forEach(function (k) { $(k).disabled = S.prj.mode !== "round"; });

    if (S.venue.computer === undefined) { if (!busy("vco")) $("vco").value = ""; } else set("vco", S.venue.computer);
    VEN.forEach(function (q) { if (!busy(q[0])) $(q[0]).value = S.venue[q[1]] || ""; });

    $("splist").innerHTML = S.sp.map(function (s, i) { return [s, i]; })
      .sort(function (a, b) { return a[0].n - b[0].n; }).map(function (q) {
        var s = q[0];
        return '<tr data-i="' + q[1] + '"' + (s === sp ? ' class="on"' : "") + "><td>" + s.n + (s.sub ? " sub" : "") + "</td><td>" +
               +s.az.toFixed(1) + "</td><td>" + +s.el.toFixed(1) + "</td><td>" + +(s.d * F.R).toFixed(2) + "</td></tr>";
      }).join("");
  }

  /* ---- the shelf ------------------------------------------------------------------------ */
  function shelf() {
    function opt(v, t) { return '<option value="' + esc(v) + '">' + esc(t) + "</option>"; }
    var names = Object.keys(SHELF).sort(function (a, b) { return a.localeCompare(b); });
    $("lib").innerHTML = opt("", "open a dome…") +
      (names.length ? '<optgroup label="saved">' + names.map(function (n) { return opt("s:" + n, n); }).join("") + "</optgroup>" : "") +
      '<optgroup label="start from">' + domefile.presets.map(function (q) { return opt("p:" + q.key, q.name); }).join("") +
      opt("n:", "an empty dome") + "</optgroup>";
  }
  function opened(o, saved, t) { plate.counting(0); plate.choose(-1); state.open(o, saved); note(t); }
  $("lib").onchange = function () {
    var v = $("lib").value, k = v.slice(2), o;
    $("lib").value = "";
    $("lib").blur();
    if (v[0] === "s") {
      o = domefile.unpack(JSON.parse(JSON.stringify(SHELF[k] || null)));
      if (o) opened(o, true, "opened " + k); else note("could not read " + k);
    } else if (v[0] === "p") {
      o = domefile.preset(k);
      opened(o, false, "started from " + o.S.name + (k === "satosphere" ? "" : " · its size is not known: set the radius"));
    } else if (v[0] === "n") opened({ S: domefile.blank(), F: floorplan.def() }, false, "an empty dome");
  };
  $("dnm").onchange = function () {
    var n = $("dnm").value.trim().slice(0, 80);
    if (n && n !== S.name) { push(); S.name = n; done(); } else $("dnm").value = S.name;
  };
  /* A button that throws something away asks once and is pressed again; pressing anything else
     takes the question back. */
  function twice(id, text) {
    if (sure === id) { sure = ""; return true; }
    sure = id;
    note(text);
    return false;
  }
  addEventListener("click", function (e) { if (sure && e.target.id !== sure) sure = ""; }, true);
  $("dsv").onclick = function () {
    if (SHELF[S.name] && state.dirty() && !twice("dsv", "“" + S.name + "” is already saved · press save again to replace it, or change the name")) return;
    if (!state.keep()) { note("the browser would not keep it · download the file instead"); return; }
    shelf(); draw();
    note("saved “" + S.name + "” in this browser");
  };
  $("ddl").onclick = function () {
    if (!SHELF[S.name]) { note("“" + S.name + "” is not saved, so there is nothing to delete"); return; }
    if (!twice("ddl", "press again to delete the saved “" + S.name + "” · it cannot be undone")) return;
    state.drop(S.name); shelf(); draw();
    note("deleted the saved copy · it is still open here");
  };

  /* ---- files ---------------------------------------------------------------------------- */
  function give(name, text, type) {
    var a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = u;
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
  }
  function fileName() { return S.name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "dome"; }
  function take(name, text) {
    var o, j, base = name.replace(/\.[^.]*$/, "").slice(0, 80);
    if (/^﻿?\s*</.test(text)) {
      o = spatgris.read(text);
      if (o.error) { note(name + ": " + o.error); return; }
      push();
      plate.counting(0); plate.choose(-1);
      S.sp = o.speakers; S.mode = o.mode; S.name = base;
      done();
      note(count() + " from SpatGRIS · the file has no size in it: check the radius" + (o.notes.length ? " · " + o.notes.join(" · ") : ""));
      return;
    }
    try { j = JSON.parse(text.replace(/^﻿/, "")); } catch (e) { j = null; }
    o = domefile.unpack(j, { S: S, F: F });
    if (!o) { note(name + " is not a dome file or a SpatGRIS speaker setup"); return; }
    if (j.app !== domefile.APP && o.S !== S) o.S.name = base;
    opened(o, false, "opened " + name);
  }
  function read(f) { if (f) f.text().then(function (t) { take(f.name, t); }, function () { note("could not read " + f.name); }); }
  $("dop").onclick = function () { $("lf").click(); };
  $("lf").onchange = function () { var f = $("lf").files[0]; $("lf").value = ""; read(f); };
  addEventListener("dragover", function (e) { e.preventDefault(); });
  addEventListener("drop", function (e) { e.preventDefault(); read(e.dataTransfer && e.dataTransfer.files[0]); });
  $("dex").onclick = function () {
    give(fileName() + ".json", JSON.stringify(domefile.pack(S, F), null, 1), "application/json");
    note("downloaded the dome file");
  };
  $("dxm").onclick = function () {
    var o = spatgris.write(S.sp, S.mode);
    if (o.error) { note("not downloaded: " + o.error); return; }
    give(fileName() + ".xml", o.text, "application/xml");
    note("downloaded for SpatGRIS, " + S.mode + " mode");
  };

  /* On paper: the numbered plate, and the list of where everything hangs, for whoever is up the
     ladder. Filled whenever the page is printed, however that was asked for. */
  function sheet() {
    $("print").innerHTML = "<h1>" + esc(S.name) + "</h1><p>" + count() + " · radius " + F.R + " m · wall " + F.wall +
      " m. Seen from above. Number, bearing clockwise from the front, height above the horizon, distance from the dome's centre.</p>" +
      plate.sheet() + '<div class="cols">' + rig.sorted(S.sp).map(function (s) {
        return "<div><b>" + s.n + (s.sub ? " sub" : "") + "</b><span>" + +s.az.toFixed(1) + "°</span><span>" + +s.el.toFixed(1) +
               "°</span><span>" + +(s.d * F.R).toFixed(2) + " m</span></div>";
      }).join("") + "</div>";
  }
  addEventListener("beforeprint", sheet);
  $("dpr").onclick = function () { window.print(); };

  /* ---- speakers ------------------------------------------------------------------------- */
  $("rad").onclick = function () {
    var n = Math.round(val("rn", 8));
    if (n < 1 || S.sp.length + n > rig.MAX) { note("a dome holds up to " + rig.MAX + " speakers"); return; }
    push();
    rig.add(S.sp, rig.ring(n, { el: val("re", 0), span: val("rs", 360), at: val("ra", 0), sub: $("rsub").checked }));
    done();
    if (n === 1) plate.choose(S.sp.length - 1);
  };
  $("rcl").onclick = function () { push(); S.sp = []; plate.choose(-1); done(); };
  function del() {
    var i = plate.selected();
    if (!S.sp[i]) return;
    push();
    S.sp.splice(i, 1);
    plate.choose(-1);
    done();
  }
  /* the chosen speaker with something about it changed, held to what a speaker can be */
  function edit(what) {
    var s = S.sp[plate.selected()];
    if (!s) return;
    push();
    Object.assign(s, rig.make(Object.assign({}, s, what)));
    done();
  }
  $("spx").onclick = del;
  [["spn", "n"], ["spa", "az"], ["spe", "el"], ["spd", "d"]].forEach(function (q) {
    $(q[0]).onchange = function () {
      var v = val(q[0], null), o = {};
      if (v === null) { draw(); return; }
      o[q[1]] = v;
      edit(o);
    };
  });
  $("sps").onchange = function () { edit({ sub: $("sps").checked }); };
  $("splist").onclick = function (e) { var r = e.target.closest("tr"); if (r) plate.choose(+r.getAttribute("data-i")); };

  function nextNumber() { return Math.max(1, Math.min(rig.MAX, Math.round(val("nnx", 1)))); }
  function counting(n) { plate.counting(n); if (!n) $("nnx").value = 1; draw(); }
  $("nby").onclick = function () { counting(plate.counting() ? 0 : nextNumber()); };
  $("nnx").onchange = function () { if (plate.counting()) counting(nextNumber()); };
  $("ngo").onclick = function () {
    push();
    S.sp = rig.number(S.sp, { start: val("nst", 0), way: $("nwy").value, order: $("nor").value, first: nextNumber(), subs: val("nsu", 0) });
    plate.counting(0);
    done();
  };

  /* ---- projectors and panels ------------------------------------------------------------ */
  function around(n) { return dome.around(n, { r: S.prj.r, span: S.prj.span, at: S.prj.at, dia: (S.circ[0] || {}).dia || 1.5 }); }
  $("dPr").onchange = function () {
    var n = Math.round(val("dPr", -1));
    if (n < 0 || n === S.circ.length) { draw(); return; }
    push();
    S.circ = !n ? [] : S.prj.mode === "round" || !S.circ.length ? around(n) : dome.projectors(S.circ, n);
    done();
  };
  /* Switching to one circle puts the rings aside, so switching back leaves them where they were. */
  $("dPm").onchange = function () {
    var g = S.prj;
    push();
    g.mode = $("dPm").value;
    if (g.mode === "round") { g.circ = S.circ; if (S.circ.length) { g.r = S.circ[0].d; S.circ = around(S.circ.length); } }
    else if (g.circ) { S.circ = g.circ; g.circ = undefined; }
    done();
  };
  [["dPr2", "r"], ["dPs", "span"], ["dPa", "at"]].forEach(function (q) {
    $(q[0]).onchange = function () {
      var v = val(q[0], null);
      if (v === null) { draw(); return; }
      push();
      S.prj[q[1]] = q[1] === "r" ? Math.max(0, Math.min(100, v)) : q[1] === "span" ? Math.max(1, Math.min(360, v)) : rig.norm(v + 180);
      if (S.circ.length) S.circ = around(S.circ.length);
      done();
    };
  });
  $("dSh").onchange = function () { push(); S.shape = $("dSh").value; done(); };
  $("dN").onchange = function () {
    var N = domefile.panels($("dN").value.split(/\D+/).filter(Boolean));
    if (!N || N.join() === S.N.join()) { $("dN").value = S.N.join(" "); return; }
    push();
    if (N.length !== S.N.length) S.w = N.map(function () { return null; });
    S.N = N;
    $("dN").value = N.join(" ");
    Object.keys(S.col).forEach(function (id) { var q = id.split("-"); if (!(+q[1] < N[+q[0]])) delete S.col[id]; });
    done();
  };

  /* ---- what the welcome video says about the room's computer ------------------------------ */
  VEN.concat([["vco", "computer"]]).forEach(function (q) {
    $(q[0]).onchange = function () {
      var o = Object.assign({}, S.venue);
      o[q[1]] = q[1] === "computer" ? val(q[0], null) : $(q[0]).value;
      push();
      S.venue = domefile.venue(o);
      done();
    };
  });
  /* The video keeps its own templates, under its own key; this puts the open dome among them. */
  var TPL = "welcomeTemplates1";
  function templates() { try { return JSON.parse(localStorage.getItem(TPL)) || {}; } catch (e) { return {}; } }
  $("vsv").onclick = function () {
    var all = templates(), p = rig.problems(S.sp), now = domefile.pack(S, F);
    if (p.dup.length || p.out.length) { say("vnt", "not saved: some speaker numbers are shared or out of range"); return; }
    if (all[S.name] && JSON.stringify(all[S.name]) !== JSON.stringify(now) && sure !== "vsv") {
      sure = "vsv"; say("vnt", "“" + S.name + "” is already a template · press again to replace it"); return;
    }
    sure = "";
    all[S.name] = now;
    try { localStorage.setItem(TPL, JSON.stringify(all)); } catch (e) { say("vnt", "the browser would not keep it"); return; }
    say("vnt", "“" + S.name + "” is in the welcome video's menu in this browser · for another computer, download the dome file and open it there");
  };
  $("vgo").onclick = function () {
    location.href = "../../sketch/tools/welcomevideo/" + (templates()[S.name] ? "?dome=" + encodeURIComponent("my:" + S.name) : "");
  };

  /* ---- what the plate shows ------------------------------------------------------------- */
  each(document.querySelectorAll("[data-sh]"), function (e) {
    var k = e.getAttribute("data-sh");
    e.checked = !!VIEW.plate[k];
    e.onchange = function () { VIEW.plate[k] = e.checked ? 1 : 0; state.look(); plate.render(); };
  });
  $("op").value = VIEW.op;
  $("op").oninput = function () { VIEW.op = +$("op").value; state.look(); plate.render(); };
  $("clr").onclick = function () { push(); S.col = {}; done(); };

  /* keys over the plate; true when the key was this pane's */
  function key(e, arrow) {
    var s = S.sp[plate.selected()], by = e.shiftKey ? .1 : 1;
    if (e.key === "Escape") { if (plate.counting()) counting(0); plate.choose(-1); return true; }
    if (!s) return false;
    if (e.key === "Delete" || e.key === "Backspace") { del(); return true; }
    if (arrow) { edit({ az: s.az + arrow[0] * by, el: s.el + arrow[1] * by }); return true; }
    return false;
  }

  plate.onTell(draw);
  shelf();
  return { draw: draw, count: count, note: note, key: key };
})();
