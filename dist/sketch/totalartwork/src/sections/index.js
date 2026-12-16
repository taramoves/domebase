// Every section module, in drawing order: each frame every module whose layer is on for the current shot
// draws what it owns (2D layers back to front, its own 3D objects). Modules take part in several sections
// (the colour fields return in 27 and 32–33, the lines in 32–33, and so on). Each module's 3D objects live
// in their own group, so a layer switched off in the shot editor simply disappears.
import albers from './albers.js';
import klee from './klee.js';
import kandinsky from './kandinsky.js';
import volume from './volume.js';
import space from './space.js';
import ballet from './ballet.js';
import recompose from './recompose.js';
import synthesis from './synthesis.js';

export const MODULES = [albers, klee, kandinsky, volume, space, ballet, recompose, synthesis];
export const LAYER_NAMES = { albers: 'Colour fields (Albers)', klee: 'Point and line (Klee)', kandinsky: 'Lines and planes (Kandinsky)', volume: 'Volumes', space: 'Open space and stage', ballet: 'Dancers', recompose: 'Linework and fragments', synthesis: 'Synthesis' };
