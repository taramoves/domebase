/* state.js — what the page has open, and what it keeps.

   One dome is open at a time: `S` is the dome and `F` its floor. Every change goes through
   push() before and changed() after, so there is one undo for the whole page, the open dome survives
   a reload, and the three drawings are never told apart about what they show. `VIEW` is what the
   drawings show rather than what the dome is: it is kept, and it is neither undone nor saved in a
   dome's file. The shelf is the domes saved by name in this browser. */
var S, F, VIEW, SHELF;
var $ = function (id) { return document.getElementById(id); };

var state = (function () {
  "use strict";
  var OPEN = "floorplanOpen1", KEPT = "floorplanDomes1", LOOK = "floorplanView1", MOST = 100;
  var hist = [], saved = "", after = [];

  function rd(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function wr(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  function snap() { return JSON.stringify(domefile.pack(S, F)); }
  function take(o) { S = o.S; F = o.F; F.sel = null; F.show = VIEW.floor; }
  function push(s) { s = s || snap(); if (hist[hist.length - 1] !== s) hist.push(s); if (hist.length > MOST) hist.shift(); }
  function persist() { wr(OPEN, { dome: domefile.pack(S, F), saved: saved }); }
  function look() { wr(LOOK, VIEW); }
  function draw() { after.forEach(function (f) { f(); }); }
  function changed() { persist(); draw(); }
  function undo() {
    var s;
    while (hist.length && (s = hist.pop()) === snap()) s = null;      // a step that changed nothing is not a step
    if (!s) return false;
    var o = domefile.unpack(JSON.parse(s)), sel = F.sel;
    take(o);
    F.sel = sel;
    changed();
    return true;
  }

  /* Open another dome. It can be undone like anything else, so nothing unsaved is lost by looking. */
  function open(o, isSaved) {
    push();
    take(o);
    saved = isSaved ? snap() : "";
    changed();
  }
  function dirty() { return snap() !== saved; }
  function keep() {
    SHELF[S.name] = JSON.parse(snap());
    if (!wr(KEPT, SHELF)) return false;
    saved = snap();
    persist();
    return true;
  }
  function drop(name) { delete SHELF[name]; saved = ""; wr(KEPT, SHELF); persist(); }

  function start() {
    var v = rd(LOOK) || {}, old = rd("domeMaster2"), fl = rd("domeFloor1"), was = rd(OPEN), o = null;
    var plate = { p: 1, c: 1, s: 1, n: 1, t: 0 };
    var floor = { floor: 1, grid: 1, names: 1, colour: 1, walls: 1, dome: 1, seams: 1, speakers: 1, projectors: 1, exits: 1, items: 1 };
    VIEW = { plate: Object.assign(plate, v.plate), op: v.op >= 0 ? v.op : 100, floor: Object.assign(floor, v.floor) };
    VIEW.plate.t = 0;                 // the pattern is a working layer, not what the page opens on
    SHELF = rd(KEPT) || {};
    if (was) { o = domefile.unpack(was.dome); saved = was.saved || ""; }
    /* what this page kept before a dome was one file: read once, and left where it was */
    if (!o && (old || fl)) o = domefile.unpack({ dome: old, floor: fl && (fl.floor || fl) });
    take(o || domefile.preset("satosphere"));
  }

  return { start: start, snap: snap, push: push, persist: persist, look: look, changed: changed, draw: draw, undo: undo,
           open: open, dirty: dirty, keep: keep, drop: drop, onDraw: function (f) { after.push(f); } };
})();
