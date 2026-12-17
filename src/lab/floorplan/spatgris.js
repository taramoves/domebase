/* spatgris.js — SpatGRIS speaker setups in and out.

   SpatGRIS has written a speaker setup three ways, and this reads all three:
     4.x   <SPEAKER_SETUP><SPEAKER_GROUP><SPEAKER SPEAKER_PATCH_ID CARTESIAN_POSITION="(x, y, z)">
           a speaker's place is counted from its own group's
     3.x   <SPEAKER_SETUP><SPEAKER_12 ...><POSITION X Y Z/>
     older <SpeakerSetup><Ring><Speaker Azimuth Zenith Radius OutputPatch>
           Zenith is the height above the horizon, whatever it is called; PositionX is its front
   x is right, y front, z up, and 1 is the radius of the dome: the file has no size in it.

   It writes the 3.x form, which 3 and 4 both open. The reader is a small tag scanner rather than the
   browser's parser, so the check runs the same code the page does. No DOM. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./rig.js"));
  else root.spatgris = factory(root.rig);
})(typeof globalThis !== "undefined" ? globalThis : this, function (rig) {
  var TAG = /<(\/?)([A-Za-z_][\w.\-]*)((?:\s+[\w:.\-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;

  function attrs(t) {
    var o = {}, m, re = /([\w:.\-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    while ((m = re.exec(t))) o[m[1]] = m[2] == null ? m[3] : m[2];
    return o;
  }
  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }
  function yes(v) { return v === "1" || v === "true"; }
  function vec(t) {
    var p = String(t || "").replace(/[()]/g, "").split(",").map(parseFloat);
    return p.length === 3 && p.every(isFinite) ? p : null;
  }

  /* { speakers, mode, notes }, or { error } saying why not */
  function read(text) {
    text = String(text || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "");
    var out = [], notes = [], mode = null, root = null, stack = [], cur = null, bad = 0, turned = 0, m;
    function put(p, a, n, gain) {
      var q = p && rig.fromXYZ(p[0], p[1], p[2]);
      var s = q && rig.make({ n: n, az: q.az, el: q.el, d: q.d, sub: yes(a.DIRECT_OUT_ONLY), gain: num(gain, 0),
                              hp: num(a.HIGHPASS_FREQ, 0) });
      if (s) out.push(s); else bad++;
      return s;
    }
    TAG.lastIndex = 0;
    while ((m = TAG.exec(text))) {
      var shut = m[1], name = m[2], a = attrs(m[3]), self = m[4];
      if (shut) {
        if (name === "SPEAKER_GROUP") stack.pop();
        if (cur && name === cur.tag) { if (!cur.done) bad++; cur = null; }
        continue;
      }
      if (!root) {
        root = name;
        if (name !== "SPEAKER_SETUP" && name !== "SpeakerSetup")
          return { error: /Project|Preset/i.test(name)
            ? "this is a SpatGRIS project, not a speaker setup" : "not a SpatGRIS speaker setup" };
        mode = name === "SpeakerSetup" ? (num(a.SpatMode, 0) === 1 ? "Cube" : "Dome")
                                       : /cube/i.test(a.SPAT_MODE || "") ? "Cube" : "Dome";
        continue;
      }
      if (name === "SPEAKER_GROUP") {
        if (num(a.YAW, 0) || num(a.PITCH, 0) || num(a.ROLL, 0)) turned++;
        if (!self) stack.push(vec(a.CARTESIAN_POSITION) || [0, 0, 0]);
      } else if (name === "SPEAKER") {
        var g = stack.length ? stack[stack.length - 1] : [0, 0, 0], p = vec(a.CARTESIAN_POSITION);
        put(p && [p[0] + g[0], p[1] + g[1], p[2] + g[2]], a, num(a.SPEAKER_PATCH_ID, 0), a.GAIN);
      } else if (/^SPEAKER_\d+$/.test(name)) {
        if (self) bad++;
        else cur = { tag: name, n: +name.slice(8), a: a, done: null };
      } else if (name === "POSITION" && cur) {
        cur.done = put([num(a.X, NaN), num(a.Y, NaN), num(a.Z, NaN)].every(isFinite) && [+a.X, +a.Y, +a.Z], cur.a, cur.n, cur.a.GAIN);
      } else if (name === "HIGHPASS" && cur && cur.done) {
        if (num(a.FREQ, 0) > 0) cur.done.hp = num(a.FREQ, 0);
      } else if (name === "Speaker") {
        var s = rig.make({ n: num(a.OutputPatch, 0), az: num(a.Azimuth, NaN), el: num(a.Zenith, NaN), d: num(a.Radius, 1),
                           sub: yes(a.DirectOut), gain: num(a.Gain, 0), hp: num(a.HighPassCutoff, 0) });
        if (s) out.push(s); else bad++;
      }
    }
    if (!root) return { error: "not a SpatGRIS speaker setup" };
    if (!out.length) return { error: "no speakers in this file" };
    if (bad) notes.push(bad + " without a readable place, left out");
    if (turned) notes.push(turned + " turned group" + (turned > 1 ? "s" : "") + " read without the turn: check those speakers");
    return { speakers: rig.sorted(out), mode: mode, notes: notes };
  }

  /* The rig as a file SpatGRIS opens, or { error }. In Dome mode a speaker is a direction, so it goes
     out on the unit sphere; a subwoofer, and everything in Cube mode, keeps its distance. */
  function write(list, mode) {
    var p = rig.problems(list);
    if (!list.length) return { error: "no speakers to save" };
    if (p.dup.length) return { error: "number " + rig.runs(p.dup) + " is used more than once" };
    if (p.out.length) return { error: "numbers have to be between 1 and " + rig.MAX };
    function f(v) { return (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6).replace(/\.?0+$/, ""); }
    var cube = mode === "Cube";
    var h = '<?xml version="1.0" encoding="UTF-8"?>\n\n<SPEAKER_SETUP VERSION="3.3.0" SPAT_MODE="' + (cube ? "Cube" : "Dome") +
            '" DIFFUSION="0.0" GENERAL_MUTE="0">\n';
    rig.sorted(list).forEach(function (s) {
      var v = rig.toXYZ(cube || s.sub ? s : { az: s.az, el: s.el, d: 1 });
      h += "  <SPEAKER_" + s.n + ' STATE="normal" GAIN="' + (s.gain || 0) + '" DIRECT_OUT_ONLY="' + (s.sub ? 1 : 0) + '">\n' +
           '    <POSITION X="' + f(v[0]) + '" Y="' + f(v[1]) + '" Z="' + f(v[2]) + '"/>\n' +
           (s.hp ? '    <HIGHPASS FREQ="' + s.hp + '"/>\n' : "") + "  </SPEAKER_" + s.n + ">\n";
    });
    return { text: h + "</SPEAKER_SETUP>\n" };
  }

  return { read: read, write: write };
});
