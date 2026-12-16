// The film's score: sections and shots, with nominal durations (seconds), the core layers each shot
// draws (`mods`, the section modules), and a short list of its core elements for the shot editor.
// Durations, colours and layers can be changed in the Score panel (see edits.js); everything downstream
// reads the durations from here, so a shot that is stretched simply plays its motion more slowly.

export const SECTIONS = [
  { id: 'I', title: 'Colour and composition', after: 'Albers' },
  { id: 'II', title: 'Point and line', after: 'Klee' },
  { id: 'III', title: 'Line and plane', after: 'Kandinsky' },
  { id: 'IV', title: 'Plane and volume', after: '' },
  { id: 'V', title: 'Open space and stage', after: '' },
  { id: 'VI', title: 'The Triadic Ballet', after: 'Schlemmer' },
  { id: 'VII', title: 'Deconstruction and recomposition', after: '' },
  { id: 'VIII', title: 'Synthesis', after: '' },
];

const ALL = ['albers', 'klee', 'kandinsky', 'volume', 'space', 'ballet', 'recompose', 'synthesis'];
const STAGE = ['volume', 'space', 'ballet'];
// the twelve dances of the Triadic Ballet, after the reference performance: act, scene, cast
export const BALLET = [
  { n: 'B1', act: 'yellow', title: 'Yellow I · Round Skirt', cast: ['rundrock'], note: 'Rundrock enters from the left, settles at centre, traces a square of crossings and leaves to the right.' },
  { n: 'B2', act: 'yellow', title: 'Yellow II · Round Skirt and Diver', cast: ['rundrock', 'taucher'], note: 'A mirrored duet: both circle the centre in opposite directions, cross diagonally, meet and leave to opposite sides.' },
  { n: 'B3', act: 'yellow', title: 'Yellow III · Pagoda and Balloon Skirt', cast: ['gelb3', 'ballon'], note: 'Two dancers enter together, circle in mirror image, separate to the front corners.' },
  { n: 'B4', act: 'yellow', title: 'Yellow IV · Ball Hands', cast: ['kugelhaende'], note: 'A stiff zig-zag across the stage, a pause at centre, then forward and off.' },
  { n: 'B5', act: 'yellow', title: 'Yellow V · Harlequin', cast: ['harlekin'], note: 'Diagonals corner to corner, a small circle, a run along the front.' },
  { n: 'B6', act: 'pink', title: 'Pink VI · Pink Series Dancer', cast: ['rosa6'], note: 'A wide circle and an inward spiral to the centre: a pirouette at the still point.' },
  { n: 'B7', act: 'pink', title: 'Pink VII · Dancer in White and Bajazzo', cast: ['taenzerin', 'bajazzo'], note: 'Two circles around the same centre; the Bajazzo turns back against the Dancer in White.' },
  { n: 'B8', act: 'pink', title: 'Pink VIII · Striped Baton, Ball Skirt and Turk', cast: ['streifen', 'kugelrock', 'tuerke'], note: 'Three dancers on a rotating triangle, three lines front to back, the triangle reversed.' },
  { n: 'B9', act: 'black', title: 'Black IX · Spiral', cast: ['spirale'], note: 'An outward spiral and an inward spiral, then off.' },
  { n: 'B10', act: 'black', title: 'Black X · Disc Dancers', cast: ['scheiben', 'scheiben2'], note: 'Two disc dancers, always facing front, exchange places across the stage.' },
  { n: 'B11', act: 'black', title: 'Black XI · Wire Figure and Gold Balls', cast: ['draht', 'goldkugel', 'goldkugel2'], note: 'The Wire Figure holds the centre while the two Gold Balls circle it.' },
  { n: 'B12', act: 'black', title: 'Black XII · The Abstract', cast: ['abstrakte'], note: 'The Abstract walks a square facing front and comes forward to the audience.' },
];
const B_DUR = [20, 24, 18, 18, 18, 20, 22, 24, 18, 20, 22, 22].map((d) => d * 2);   // danced at half speed

// n: shot number (the treatment's, or B1–B12 for the dances); sec: index into SECTIONS
export const SHOTS = [
  { n: '01', sec: 0, dur: 80, mods: ['albers'], els: 'Albers plates: figure on ground, split grounds', title: 'Colour field', note: 'Single Albers plates fill the dome, 10 s each: yellow on blue, blue on yellow, split grounds with identical greys. Static. A sustained tone.' },
  { n: '02', sec: 0, dur: 30, mods: ['albers'], els: 'Nested squares zooming; scraps of colour', title: 'Expansion', note: 'The central square expands to cover the dome; new colour emerges from within. Scraps of colour appear. Harmonic density grows.' },
  { n: '03', sec: 0, dur: 30, mods: ['albers'], els: 'Squares shifting off centre', title: 'Displacement', note: 'Inner shapes shift relative to one another; proportions change; slight asymmetry. Voices move independently.' },
  { n: '04', sec: 0, dur: 35, mods: ['albers'], els: 'Rectangles rearranging into new compositions', title: 'New composition', note: 'Shapes rearrange (no cut) into new compositions; the same colours meet new surroundings. A new phrase grows from the last.' },
  { n: '05', sec: 0, dur: 45, mods: ['albers'], els: 'Five studies in succession', title: 'Multiple studies', note: 'Studies emerge in succession; some fill the dome, some sit small within it. Expand, overlap, vanish, return. Repetition and variation.' },
  { n: '06', sec: 0, dur: 60, mods: ['albers'], els: 'Squares contracting to one point', title: 'Reduction', note: 'Outer shapes contract to the centre; nested squares shrink until one point remains. Music strips back to one sound.' },
  { n: '07', sec: 1, dur: 30, mods: ['klee'], els: 'One white point on black', title: 'The point', note: 'A white point on black begins to move. A single pitch moves with it in space.' },
  { n: '08', sec: 1, dur: 30, mods: ['klee'], els: 'The point and its trace', title: 'The first line', note: 'The point leaves a trace. Direction, speed and curvature change. A continuous tone follows.' },
  { n: '09', sec: 1, dur: 40, mods: ['klee'], els: 'A line that bends, turns, loops', title: 'Line as movement', note: 'The line bends, turns, loops. Melodic gestures follow its turns.' },
  { n: '10', sec: 1, dur: 80, mods: ['klee'], els: 'Ten line behaviours; ten points around the dome', title: 'Line variations', note: 'Straight/curved, continuous/interrupted, thick/thin, angular/flowing, regular/irregular, each with a motif; then new points around the dome play them together, spatialised.' },
  { n: '12', sec: 2, dur: 35, mods: ['kandinsky'], els: 'Straight lines; small forms at crossings; paper ground', title: 'Intersection', note: 'Lines straighten and cross; small shapes appear at the crossings with percussive hits.' },
  { n: '13', sec: 2, dur: 35, mods: ['kandinsky'], els: 'Triangles, circles, squares fill in', title: 'Enclosed forms', note: 'Spaces between lines fill: triangles, squares, circles. Line and shape merge. Gestures become chords.' },
  { n: '14', sec: 2, dur: 40, mods: ['kandinsky'], els: 'Flat planes in space: grow, overlap, recolour', title: 'Plane composition', note: 'Planes expand, overlap, change size, colour and orientation; some pass behind others.' },
  { n: '15', sec: 2, dur: 40, mods: ['kandinsky'], els: 'Planes tilt and move in depth; ground to night', title: 'Plane movement', note: 'Planes rotate, tilt and move in depth; flatness becomes ambiguous. Musical depth and separation.' },
  { n: '19', sec: 3, dur: 60, mods: ['volume', 'ballet'], els: 'The planes extrude into solids; volumes multiply and circle the audience; the costumes appear high in the sky, in pieces', title: 'Extrusion and spatial composition', note: 'The flat shapes extrude into solids right in front of the audience, multiply, and move around, above and behind. Sound occupies positions.' },
  { n: '20', sec: 4, dur: 40, mods: ['volume', 'space', 'ballet'], els: 'Gridded floor to the horizon; staircases, arches, lattices rise; the volumes land; a round stage spreads out on the floor', title: 'Open space', note: 'A vast open space: a gridded floor to the horizon. Staircases, arches and lattices rise out of it; the volumes come to rest in the landscape. A round stage spreads out flush on the floor. The music finds a clear form.' },
  { n: '22', sec: 4, dur: 25, mods: ['volume', 'space', 'ballet'], els: 'Empty stage; the sky takes the first act colour; a small geometric figure', title: 'The empty stage', note: 'Stillness. The sky and the stage take the colour of the first act. A small geometric figure appears on the stage. A motif announces the performer.' },
  ...BALLET.map((b, k) => ({ n: b.n, sec: 5, dur: B_DUR[k], mods: STAGE, els: 'Dancers: ' + b.cast.join(', ') + ' · ' + b.act + ' act', title: b.title, note: b.note, act: b.act, cast: b.cast })),
  { n: '26', sec: 5, dur: 40, mods: ['space', 'ballet'], els: 'Floor and stage dissolve; every dancer assembles from its pieces around the audience; all dance together, feet drawing lines', title: 'The company together', note: 'The stage surface goes; only the objects remain. Every dancer assembles from its pieces in a ring around the audience and they dance together, their feet drawing lines.' },
  { n: '28', sec: 5, dur: 50, mods: ['space', 'ballet'], els: 'Dancers float upward and come apart into points, lines and planes', title: 'Rising and breakdown', note: 'The dancers float upward and slowly come apart into points, lines and planes; the architecture disintegrates. Music fragments.' },
  { n: '28b', sec: 5, dur: 45, mods: ['space', 'ballet'], els: 'Big coloured pieces moving around the audience', title: 'Colour between shapes', note: 'The large pieces of the costumes drift around the audience, passing in front of and behind each other: the colour is in how they meet. Slow chords.' },
  { n: '29', sec: 6, dur: 30, mods: ['space', 'ballet', 'recompose'], els: 'White skeletal linework of dancers and architecture', title: 'Linework', note: 'Colour disappears; figures and architecture become black-and-white skeletal lines.' },
  { n: '30', sec: 6, dur: 30, mods: ['space', 'ballet', 'recompose'], els: 'Lines keep moving and split into points and planes', title: 'Fragmentation', note: 'Without stopping, the lines separate into points and planes, moving independently. Disjointed sound.' },
  { n: '31', sec: 6, dur: 30, mods: ['space', 'ballet', 'recompose'], els: 'The pieces join into long lines', title: 'Recombination', note: 'Points and pieces find each other again and join into ten long lines across the dome.' },
  { n: '32', sec: 7, dur: 40, mods: ['recompose', 'klee', 'synthesis'], els: 'The ten lines of shot 10, then they draw back into a single point', title: 'Back to the line', note: 'The lines become the ten line behaviours of shot 10, each heard where it is; then they draw back into their points, and the points meet in one.' },
  { n: '33', sec: 7, dur: 30, mods: ['klee', 'synthesis'], els: 'One point wanders around the dome, then disappears', title: 'The point', note: 'The single point moves around the dome as it did at the start of part II, then disappears. The end.' },
];

export const DEFAULT_DURS = SHOTS.map((s) => s.dur);
export const shotIndex = Object.fromEntries(SHOTS.map((s, i) => [s.n, i]));
export function starts() { let a = 0; return SHOTS.map((s) => { const t = a; a += s.dur; return t; }); }
export const total = () => SHOTS.reduce((a, s) => a + s.dur, 0);

/** seconds since the start of shot n0 up to time t into the current shot i (for motion that spans shots) */
export function since(n0, i, t) { let a = 0; for (let k = shotIndex[n0]; k < i; k++) a += SHOTS[k].dur; return a + t; }
