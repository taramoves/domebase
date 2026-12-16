// The dome renderer: composes three layers into one domemaster frame, then prints it.
//   back  : a 2D canvas drawn directly in dome coordinates (Albers fields, Klee lines, Kandinsky ink)
//   world : a three.js scene around the audience, captured by a cube camera at the dome centre
//   front : a 2D canvas over everything (performer gestures, added layers)
// The final shader maps each pixel of the disc to a view direction (equidistant fisheye, zenith at the
// centre, front at the bottom), samples the cube, mixes in the 2D layers, and lays the result on paper
// like a risograph print: ink density with mottling and dry specks, paper fibre, and plates that sit a
// hair out of register.
// Speed: when the back layer is a single colour it is not uploaded at all; cube faces the dome cannot
// see are not rendered.
import * as THREE from 'three';
import { remapCss } from './print.js';

const P2D = CanvasRenderingContext2D.prototype;
const FS = Object.getOwnPropertyDescriptor(P2D, 'fillStyle'), SS = Object.getOwnPropertyDescriptor(P2D, 'strokeStyle');
function layer(size, track) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  // a CPU-backed canvas uploads to WebGL far faster than a GPU one on integrated graphics (no readback)
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  // every colour that is drawn passes through the shot's colour swaps
  Object.defineProperty(ctx, 'fillStyle', { get() { return FS.get.call(this); }, set(v) { FS.set.call(this, remapCss(v)); } });
  Object.defineProperty(ctx, 'strokeStyle', { get() { return SS.get.call(this); }, set(v) { SS.set.call(this, remapCss(v)); } });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.flipY = false;   // the shader flips instead (cheaper upload)
  const L = { cv, ctx, tex, size, ops: 0, ground: '#000000' };
  if (track) {   // count drawing; a full-disc fill counts as a new ground instead
    const fr = ctx.fillRect.bind(ctx);
    ctx.fillRect = (x, y, w, h) => {
      if (x <= -1.05 && y <= -1.05 && x + w >= 1.05 && y + h >= 1.05 && ctx.globalAlpha >= 0.999 && ctx.globalCompositeOperation === 'source-over' && typeof FS.get.call(ctx) === 'string') { L.ops = 0; L.ground = FS.get.call(ctx); }
      else L.ops++;
      fr(x, y, w, h);
    };
    for (const k of ['fill', 'stroke', 'drawImage', 'fillText', 'strokeRect', 'putImageData']) { const f = ctx[k].bind(ctx); ctx[k] = (...a) => { L.ops++; return f(...a); }; }
  }
  return L;
}
/** reset a layer and set its transform so that the unit disc fills it (x right, y down = front) */
export function begin(L, fill = null) {
  const c = L.ctx, h = L.size / 2;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.filter = 'none'; c.setLineDash([]);
  c.setTransform(h, 0, 0, h, h, h);
  if (fill) { c.fillStyle = fill; c.fillRect(-1.1, -1.1, 2.2, 2.2); } else { c.clearRect(-1.1, -1.1, 2.2, 2.2); L.ops = 0; }
  return c;
}

export function createDome(canvas, { res2d = 1280, cube = 768 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  // the print materials (print.js) ignore lights; these remain for anything that is not ink
  const hemi = new THREE.HemisphereLight(0xffffff, 0x303040, 1.4); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(4, 10, 6); scene.add(sun);
  const fillL = new THREE.DirectionalLight(0xffffff, 0.7); fillL.position.set(-6, 3, -4); scene.add(fillL);

  let back = layer(res2d, true), front = layer(res2d, false);
  const cubeOpts = { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter };
  let cubeRT = new THREE.WebGLCubeRenderTarget(cube, cubeOpts);
  const cam = new THREE.CubeCamera(0.05, 600, cubeRT); scene.add(cam);

  const mat = new THREE.ShaderMaterial({
    uniforms: { back: { value: back.tex }, front: { value: front.tex }, env: { value: cubeRT.texture }, rot: { value: new THREE.Matrix3() },
      use3d: { value: 0 }, useFront: { value: 0 }, useBack: { value: 1 }, ground: { value: new THREE.Color(0) }, fade: { value: 1 },
      printOn: { value: 1 }, grain: { value: 1 }, misreg: { value: 1 }, boil: { value: 0 }, paper: { value: new THREE.Color('#f3eee3') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D back, front; uniform samplerCube env; uniform mat3 rot;
      uniform float use3d, useFront, useBack, fade, printOn, grain, misreg, boil; uniform vec3 ground, paper; varying vec2 vUv;
      float h21(vec2 p){ p = mod(p, 263.); p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
      vec3 comp(vec2 uv){
        vec2 p = uv * 2. - 1.; float r = min(length(p), 1.);
        vec3 col = useBack > .5 ? texture2D(back, vec2(uv.x, 1. - uv.y)).rgb : ground;
        if (use3d > .5) {
          float th = r * 1.5707963, s = sin(th); vec2 q = length(p) > 1e-6 ? p / length(p) : vec2(0.);
          vec4 c3 = textureCube(env, rot * vec3(q.x * s, cos(th), q.y * s));       // image top = behind (+z), bottom = front (-z)
          col = mix(col, c3.rgb, clamp(c3.a, 0., 1.));
        }
        if (useFront > .5) { vec4 f = texture2D(front, vec2(uv.x, 1. - uv.y)); col = mix(col, f.rgb, f.a); }
        return col;
      }
      vec3 toS(vec3 c){ return pow(max(c, 0.), vec3(1. / 2.2)); }
      void main(){
        vec2 p = vUv * 2. - 1.; float r = length(p);
        if (r > 1.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
        vec3 col;
        if (printOn > .5) {
          vec2 q = vUv * 1400.; float bs = boil;
          // the plates sit a hair out of register, and wander a little
          vec2 wob = (vec2(vn(q * .003 + bs * 1.7), vn(q * .003 + bs * 3.1 + 7.)) - .5) * .0012 * misreg;
          vec3 a = toS(comp(vUv)), b = toS(comp(vUv + vec2(.0009, .0004) * misreg + wob)), c = toS(comp(vUv + vec2(-.0005, .0009) * misreg - wob));
          vec3 t = 1. - vec3(a.r, b.g, c.b);                        // ink density per plate
          float mott = vn(q * .018 + bs * 5.) * .6 + vn(q * .06 + bs * 9.) * .4;
          t *= 1. - grain * (.11 * mott + .05 * vn(q * .45 + bs * 7.));
          t *= 1. - step(h21(floor(q * .5) + floor(bs) * 7.31), .012 * grain) * .8;  // dry specks
          float fib = vn(q * .2 + 3.) * .5 + vn(q * .4 + 11.) * .5;
          vec3 pap = toS(paper) * (1. - .03 * grain + .03 * grain * vn(q * .015) - .025 * grain * smoothstep(.62, .95, fib));
          col = pow(pap * (1. - t), vec3(2.2));
        } else col = comp(vUv);
        col *= fade * smoothstep(1., .996, r);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));

  const m4 = new THREE.Matrix4(), m4b = new THREE.Matrix4(), axis = new THREE.Vector3();
  // corners of the six cube faces (+x, -x, +y, -y, +z, -z), normalised
  const FACES = [0, 1, 2].flatMap((ax) => [1, -1].map((sg) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => { const v = [0, 0, 0]; v[ax] = sg; v[(ax + 1) % 3] = a; v[(ax + 2) % 3] = b; return v.map((x) => x / Math.sqrt(3)); })));
  const dome = {
    THREE, renderer, scene, lights: { hemi, sun, fill: fillL }, print: mat.uniforms,
    get back() { return back; }, get front() { return front; }, get cubeSize() { return cubeRT.width; },
    setRes2d(n) { if (n === back.size) return; back.tex.dispose(); front.tex.dispose(); back = layer(n, true); front = layer(n, false); mat.uniforms.back.value = back.tex; mat.uniforms.front.value = front.tex; },
    setCube(n) { if (n === cubeRT.width) return; cubeRT.dispose(); cubeRT = new THREE.WebGLCubeRenderTarget(n, cubeOpts); cam.renderTarget = cubeRT; mat.uniforms.env.value = cubeRT.texture; },
    setSize(px) { renderer.setSize(px, px, false); },
    /** S.three: draw the 3D world; S.tilt: dome axis pitched toward the front (radians); S.yaw: turn; S.cam: camera position */
    render(S) {
      const u = mat.uniforms;
      u.use3d.value = S.three ? 1 : 0; u.useFront.value = S.useFront ? 1 : 0; u.fade.value = S.fade ?? 1;
      u.boil.value = Math.floor((S.T || 0) * 8);
      const plain = back.ops === 0; u.useBack.value = plain ? 0 : 1; u.ground.value.set(back.ground);
      m4.makeRotationY(S.yaw || 0).multiply(m4b.makeRotationX(-(S.tilt || 0))); u.rot.value.setFromMatrix4(m4);
      if (!plain) back.tex.needsUpdate = true; if (S.useFront) front.tex.needsUpdate = true;
      if (S.three) {
        const P = S.cam || [0, 0, 0]; cam.position.set(P[0], P[1], P[2]);   // the camera can move (performer's camera controls)
        // render only the cube faces the dome can see: the hemisphere around the (tilted) dome axis
        renderer.setClearColor(0x000000, 0);
        if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); }
        axis.set(0, 1, 0).applyMatrix4(m4);
        FACES.forEach((corners, f) => {
          if (!corners.some((c) => c[0] * axis.x + c[1] * axis.y + c[2] * axis.z > -0.02)) return;
          renderer.setRenderTarget(cubeRT, f); renderer.clear(); renderer.render(scene, cam.children[f]);
        });
      }
      renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
    },
  };
  return dome;
}
