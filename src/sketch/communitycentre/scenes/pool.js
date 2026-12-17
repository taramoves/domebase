// pool: 25 × 15 m, 2 m deep. The water is 60 tiles and the basin 92 panels, so both can lift off and
// go anywhere like everything else; lane ropes, backstroke flags, kickboards, rings, noodles, beach balls.
import { THREE, G, mat, build, atlas, atlasMat, setAtlas, rng, clamp, UP } from '../dome.js';

const WAVES = [[0.35, 6.2, 0.050, 0], [1.95, 4.1, 0.034, 0], [-0.8, 2.9, 0.024, 0], [2.6, 1.15, 0.014, 1], [0.9, 0.78, 0.011, 1], [-1.75, 0.56, 0.008, 1], [3.9, 0.41, 0.006, 1], [5.2, 0.3, 0.0045, 1]]
  .map(([a, l, amp, c], i) => ({ dx: Math.cos(a), dz: Math.sin(a), k: 2 * Math.PI / l, w: Math.sqrt(9.81 * 2 * Math.PI / l), amp, c, ph: i * 1.37 }));
const f = x => x.toFixed(5), NR = 24;
const GL_COMMON = `
uniform float uTime,uSwell,uChop,uRipAmp,uFog,uCaus,uFoam;
uniform vec4 uRip[${NR}];
uniform vec3 uSunDir;
const vec3 WATER=vec3(0.03,0.36,0.46);
float baseH(vec2 p){float h=0.,th;float t=uTime;
${WAVES.map(v => `th=dot(p,vec2(${f(v.dx)},${f(v.dz)}))*${f(v.k)}-t*${f(v.w)}+${f(v.ph)};h+=${v.c ? 'uChop' : 'uSwell'}*${f(v.amp)}*${v.c ? 'mix(sin(th),1.-2.*abs(sin(th*.5)),.6)' : 'sin(th)'};`).join('\n')}
return h;}
float ripH(vec2 p,out float foam){float h=0.;foam=0.;
for(int i=0;i<${NR};i++){vec4 r=uRip[i];float age=uTime-r.z;if(age<0.||age>7.)continue;
 float d=length(p-r.xy);float x=d-0.9*age-0.05;float xe=x<0.?x*0.35:x;float env=exp(-xe*xe*6.);
 float dec=exp(-age*0.7)*r.w;h+=dec*env*cos(x*14.)*0.05/(1.+d*1.2);
 foam+=r.w*(exp(-age*2.2)*exp(-d*d*10.)*1.2+exp(-age*1.4)*env*0.3*smoothstep(0.,.6,cos(x*14.)));}
return h*uRipAmp;}
vec3 skyCol(vec3 d){float h=d.y;vec3 zen=vec3(0.16,0.42,0.85),hor=vec3(0.78,0.89,0.97);
 vec3 c=mix(hor,zen,pow(max(h,0.),0.55));if(h<0.)c=mix(hor,vec3(0.62,0.66,0.66),min(-h*5.,1.));
 float s=max(dot(d,uSunDir),0.);return c+vec3(1.,.95,.82)*(pow(s,900.)*9.+pow(s,10.)*.22);}
float underDist(vec3 wp){float d=length(wp-cameraPosition);
 if(cameraPosition.y<0.){if(wp.y<=0.)return d;return d*clamp(-cameraPosition.y/max(wp.y-cameraPosition.y,1e-4),0.,1.);}
 if(wp.y>=0.)return 0.;return d*clamp(-wp.y/max(cameraPosition.y-wp.y,1e-4),0.,1.);}
vec3 fogW(vec3 c,vec3 wp){return mix(c,WATER*0.9,1.-exp(-underDist(wp)*uFog));}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
vec4 lin(vec3 c,float a){return vec4(pow(max(c,vec3(0.)),vec3(2.2)),a);}
`;
let S, U, rips = [], ripIdx = 0, time = 0, acc = 0;
const jsBase = (x, z, t) => { let h = 0; for (const v of WAVES) { const th = (x * v.dx + z * v.dz) * v.k - t * v.w + v.ph; h += (v.c ? U.uChop.value : S.swell) * v.amp * (v.c ? (Math.sin(th) * 0.4 + (1 - 2 * Math.abs(Math.sin(th * .5))) * 0.6) : Math.sin(th)); } return h; };
const jsRip = (x, z, t) => { let h = 0; for (const r of rips) { const age = t - r.z; if (age < 0 || age > 7) continue; const d = Math.hypot(x - r.x, z - r.y), xx = d - 0.9 * age - 0.05, xe = xx < 0 ? xx * 0.35 : xx; h += Math.exp(-age * 0.7) * r.w * Math.exp(-xe * xe * 6) * Math.cos(xx * 14) * 0.05 / (1 + d * 1.2); } return h * S.rip; };
const waterH = (x, z, t) => (Math.abs(x) < 12.5 && Math.abs(z) < 7.5) ? jsBase(x, z, t) + jsRip(x, z, t) : 0;
const _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
function floatOn(o, x, z, t, lift, yaw, flat) {   // sit on the water, tilted with its slope
  const h = waterH(x, z, t), e = 0.15;
  _n.set(-(waterH(x + e, z, t) - waterH(x - e, z, t)) / (2 * e), 1, -(waterH(x, z + e, t) - waterH(x, z - e, t)) / (2 * e)).normalize();
  o.p.set(x, h + lift, z); o.q.setFromUnitVectors(UP, _n).multiply(_q2.setFromAxisAngle(UP, yaw)); if (flat) o.q.multiply(flat);
}
let spray, pPos, pVel, pLife, pNext = 0, pg, pMat;
function emit(x, z, s) { if (!S.spray) return; const n = Math.round(30 * s); for (let j = 0; j < n; j++) { const i = pNext; pNext = (pNext + 1) % 900; const a = Math.random() * 6.283, rr = Math.random() * .15 * s, sp = (.3 + Math.random() * .9) * s; pPos.set([x + Math.cos(a) * rr, .02, z + Math.sin(a) * rr], i * 3); pVel.set([Math.cos(a) * sp, 1.2 + Math.random() * 2.2 * Math.sqrt(s), Math.sin(a) * sp], i * 3); pLife[i] = 1; } }
function drop(x, z, s) { if (Math.abs(x) > 12.4 || Math.abs(z) > 7.4) return; rips[ripIdx].set(x, z, time, s); ripIdx = (ripIdx + 1) % NR; emit(x, z, s); }

export default {
  id: 'pool', title: 'pool', radius: 14, height: 6, minY: -1.9,
  cams: {
    'Above, looking down': { camX: 0, camY: 2.6, camZ: 1.25, tilt: 180, yaw: 0, fov: 180 },
    'Underwater, looking up': { camX: 0, camY: -1.6, camZ: 1.25, tilt: 0, yaw: 0, fov: 180 },
    'Poolside': { camX: -14.5, camY: 1.7, camZ: 0, tilt: 70, yaw: 90, fov: 200 },
    'Waterline': { camX: -6, camY: 0.16, camZ: 1.25, tilt: 90, yaw: 90, fov: 200 },
    'High dive': { camX: 0, camY: 9, camZ: 0, tilt: 180, yaw: 0, fov: 200 },
  },
  defaults: { bg: '#0a1a22', tone: false, exposure: 1, shadows: false, env: 0.5, transition: 2.6, orbitRadius: 8,
    swell: 0.6, chop: 1.3, rip: 1, rate: 1.5, caus: 1, murk: 0.09, foam: 1, spray: true, sky: true, deck: true,
    beatSplash: 1, levelChop: 1, react_rings: 'Bass', react_balls: 'Beat', react_flags: 'Treble' },
  looks: {
    'Swim practice': { mode_water: 'Home', mode_basin: 'Home', mode_ropes: 'Home', mode_flags: 'Home', mode_boards: 'Home', mode_rings: 'Home', mode_noodles: 'Home', mode_balls: 'Home' },
    'Water everywhere': { mode_water: 'Dome', mode_basin: 'Home', mode_ropes: 'Float', mode_flags: 'Home', mode_boards: 'Float', mode_rings: 'Orbit', mode_noodles: 'Float', mode_balls: 'Galaxy' },
    'Lifted pool': { mode_water: 'Wave', mode_basin: 'Explode', mode_ropes: 'Wave', mode_flags: 'Ring', mode_boards: 'Ceiling', mode_rings: 'Ring', mode_noodles: 'Rain', mode_balls: 'Fountain' },
    'Whirlpool': { mode_water: 'Vortex', mode_basin: 'Home', mode_ropes: 'Vortex', mode_flags: 'Helix', mode_boards: 'Vortex', mode_rings: 'Vortex', mode_noodles: 'Vortex', mode_balls: 'Swarm' },
    'Flag day': { mode_water: 'Home', mode_basin: 'Home', mode_ropes: 'Home', mode_flags: 'Dome', mode_boards: 'Tower', mode_rings: 'Helix', mode_noodles: 'Ring', mode_balls: 'Orbit' },
  },
  soundControls: [{ k: 'beatSplash', label: 'Beats splash the water', min: 0, max: 3, step: 0.01 }, { k: 'levelChop', label: 'Level roughens the water', min: 0, max: 3, step: 0.01 }],
  controls: [
    { group: 'Water', items: [
      { k: 'swell', label: 'Swell (big rolling waves)', min: 0, max: 2, step: 0.01 }, { k: 'chop', label: 'Chop (small splashy waves)', min: 0, max: 3, step: 0.01 },
      { k: 'rip', label: 'Ripple strength', min: 0, max: 2, step: 0.01 }, { k: 'rate', label: 'Random splashes / s', min: 0, max: 8, step: 0.1 },
      { k: 'foam', label: 'Foam', min: 0, max: 2, step: 0.01 }, { k: 'caus', label: 'Caustics', min: 0, max: 2, step: 0.01 }, { k: 'murk', label: 'Murkiness', min: 0.01, max: 0.4, step: 0.005 },
      { k: 'spray', label: 'Splash spray' }, { k: 'sky', label: 'Sky' }, { k: 'deck', label: 'Deck' },
      { k: 'cannonball', type: 'button', label: 'Cannonball!', fn: c => { const x = (Math.random() - .5) * 18, z = (Math.random() - .5) * 10; drop(x, z, 2.6); setTimeout(() => { drop(x + .4, z - .3, 1.2); drop(x - .5, z + .2, 1); }, 180); } },
      { k: 'calmWater', type: 'button', label: 'Calm water', fn: c => { c.set('swell', 0.15); c.set('chop', 0.2); c.set('rate', 0); } }] },
  ],
  setup(ctx) {
    const { P, world } = ctx; S = P;
    for (let i = 0; i < NR; i++) rips.push(new THREE.Vector4(0, 0, -1e4, 0));
    const sunDir = new THREE.Vector3(0.35, 0.85, 0.25).normalize();
    U = { uTime: { value: 0 }, uSwell: { value: 0 }, uChop: { value: 0 }, uRipAmp: { value: 0 }, uFog: { value: 0 }, uCaus: { value: 0 }, uFoam: { value: 0 }, uRip: { value: rips }, uSunDir: { value: sunDir } };
    const smat = (vs, fs, o = {}) => new THREE.ShaderMaterial(Object.assign({ uniforms: U, vertexShader: GL_COMMON + vs, fragmentShader: GL_COMMON + fs }, o));
    const VS_W = `varying vec3 vW;varying vec3 vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
    /* sky + deck */
    ctx.sky = new THREE.Mesh(G.sph(400, 32, 16), smat(VS_W, `varying vec3 vW;varying vec3 vN;void main(){gl_FragColor=lin(skyCol(normalize(vW-cameraPosition)),1.);}`, { side: THREE.BackSide, depthWrite: false }));
    ctx.sky.renderOrder = -1; ctx.scene.add(ctx.sky);
    const deckG = G.plane(160, 160); deckG.rotateX(-Math.PI / 2);
    ctx.deck = new THREE.Mesh(deckG, smat(VS_W, `varying vec3 vW;varying vec3 vN;void main(){vec3 p=vW;
      if(abs(p.x)<12.5&&abs(p.z)<7.5)discard;
      vec3 col;bool cop=abs(p.x)<13.&&abs(p.z)<8.;
      if(cop){col=vec3(.93,.94,.92)*(.9+.1*smoothstep(0.,.15,min(abs(p.x)-12.5,abs(p.z)-7.5)+.5));vec2 g=fract(p.xz/.5);col*=1.-.15*(1.-smoothstep(.0,.04,min(min(g.x,1.-g.x),min(g.y,1.-g.y))));}
      else{vec2 g=fract(p.xz);float gr=1.-smoothstep(.01,.03,min(min(g.x,1.-g.x),min(g.y,1.-g.y)));col=vec3(.80,.76,.70)*(.9+.12*vnoise(p.xz*3.)+.05*hash(floor(p.xz)))*(1.-gr*.25);}
      col*=.75+.35*uSunDir.y;float d=length(p.xz);col=mix(col,skyCol(vec3(0.,.02,1.)),smoothstep(25.,75.,d));gl_FragColor=lin(col,1.);}`));
    ctx.deck.position.y = 0.3; world.add(ctx.deck);

    /* water: 10 × 6 tiles of 2.5 m that keep their own waves wherever they go */
    const wg = G.plane(2.5, 2.5, 28, 28); wg.rotateX(-Math.PI / 2);
    const waterMat = smat(`attribute vec2 aHome;varying vec3 vW;varying vec3 vN;varying float vFoam;
      void main(){vec3 p=position;vec2 hp=p.xz+aHome;float fo,f2;float hb=baseH(hp);float h=hb+ripH(hp,fo);float e=.04;
       float hx=baseH(hp+vec2(e,0.))+ripH(hp+vec2(e,0.),f2);float hz=baseH(hp+vec2(0.,e))+ripH(hp+vec2(0.,e),f2);
       vec3 n=normalize(vec3(-(hx-h)/e,1.,-(hz-h)/e));p.y+=h;mat4 M=modelMatrix*instanceMatrix;vec4 w=M*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(M)*n);
       vFoam=uFoam*(fo+smoothstep(.08,.16,hb)*.4*min(uChop,2.)*.5);gl_Position=projectionMatrix*viewMatrix*w;}`,
      `varying vec3 vW;varying vec3 vN;varying float vFoam;
      void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec2 g=vec2(0.);
       for(int i=0;i<5;i++){float fi=float(i);vec2 dir=vec2(cos(fi*2.4+1.),sin(fi*2.4+1.));float k=9.+fi*8.;float ph=dot(dir,vW.xz)*k+uTime*sqrt(9.81*k)*.7+fi*1.7;g+=dir*cos(ph)/(1.+fi*.6);}
       n=normalize(n-vec3(g.x,0.,g.y)*.035*(.25+uChop));
       vec3 V=normalize(cameraPosition-vW);vec3 col;float a;
       if(dot(V,n)>0.){float cv=max(dot(n,V),0.);float F=.02+.98*pow(1.-cv,5.);vec3 R=reflect(-V,n);R.y=abs(R.y);col=mix(WATER*1.15,skyCol(R),F);a=mix(.26,1.,F);
        float sp=pow(max(dot(R,uSunDir),0.),280.)*3.;col+=sp;a=min(1.,a+sp);}
       else{n=-n;float cv=max(dot(n,V),0.);float sv=sqrt(1.-cv*cv);float win=1.-smoothstep(.70,.77,sv);vec3 T=refract(-V,n,1.33);vec3 sk=skyCol(T.y>.001?normalize(T):vec3(0.,1.,0.));
        col=mix(WATER*.75,sk*1.05,win);a=mix(.97,.5,win);col=fogW(col,vW);}
       float fn=vnoise(vW.xz*14.+uTime*.8)*.6+vnoise(vW.xz*37.-uTime)*.4;float fm=smoothstep(.35,.95,clamp(vFoam,0.,1.6)*fn*1.2)*.85;
       col=mix(col,vec3(.93,.98,1.),fm);a=max(a,fm*.9);gl_FragColor=lin(col,a);}`, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const tiles = []; for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) tiles.push([-11.25 + i * 2.5, -6.25 + j * 2.5]);
    const water = new THREE.InstancedMesh(wg, waterMat, tiles.length);
    water.geometry.setAttribute('aHome', new THREE.InstancedBufferAttribute(new Float32Array(tiles.flat()), 2));
    water.renderOrder = 2;
    ctx.layer({ id: 'water', name: 'Water', mesh: water, size: 2.5, shadow: false, receive: false, home: (i, t, o) => o.p.set(tiles[i][0], 0, tiles[i][1]) });

    /* basin: floor + walls as panels; each keeps its tile pattern from where it came from */
    const panels = [];
    const add = (c, ax, ay, w, h) => panels.push({ c, ax, ay, w, h });
    for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) add(new THREE.Vector3(-11.25 + i * 2.5, -2, -6.25 + j * 2.5), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), 2.5, 2.5);
    for (let i = 0; i < 10; i++) { add(new THREE.Vector3(-11.25 + i * 2.5, -0.85, -7.5), new THREE.Vector3(1, 0, 0), UP.clone(), 2.5, 2.3); add(new THREE.Vector3(-11.25 + i * 2.5, -0.85, 7.5), new THREE.Vector3(-1, 0, 0), UP.clone(), 2.5, 2.3); }
    for (let j = 0; j < 6; j++) { add(new THREE.Vector3(-12.5, -0.85, -6.25 + j * 2.5), new THREE.Vector3(0, 0, -1), UP.clone(), 2.5, 2.3); add(new THREE.Vector3(12.5, -0.85, -6.25 + j * 2.5), new THREE.Vector3(0, 0, 1), UP.clone(), 2.5, 2.3); }
    const basin = new THREE.InstancedMesh(G.plane(1, 1), smat(`attribute vec3 aC,aAx,aAy;varying vec3 vW;varying vec3 vN;varying vec3 vH;varying vec3 vHN;
      void main(){vH=aC+aAx*position.x+aAy*position.y;vHN=normalize(cross(aAx,aAy));mat4 M=modelMatrix*instanceMatrix;vec4 w=M*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(M)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
      `varying vec3 vW;varying vec3 vN;varying vec3 vH;varying vec3 vHN;
      float caustic(vec2 uv,float t){vec2 p=mod(uv*6.28318,6.28318)-250.;vec2 i=p;float c=1.,inten=.005;
       for(int n=0;n<5;n++){float tt=t*(1.-(3.5/float(n+1)));i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));c+=1./length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten)));}
       c/=5.;c=1.17-pow(c,1.4);return pow(abs(c),8.);}
      void main(){vec3 p=vH,hn=vHN,n=normalize(vN);if(!gl_FrontFacing)n=-n;float t=uTime;
       vec2 uv;bool fl=hn.y>.5,endW=abs(hn.x)>.5;
       if(fl)uv=p.xz;else if(endW)uv=vec2(p.z,p.y);else uv=vec2(p.x,p.y);
       float above=step(0.,cameraPosition.y);float wobA=(uSwell+uChop*0.6)*0.03*above*min(-vW.y,2.)*step(vW.y,0.);
       vec2 wob=wobA*vec2(sin(vW.x*1.3+vW.z*.4+t*1.7)+sin(vW.z*2.1-t*1.3),cos(vW.z*1.7-vW.x*.5+t*1.4)+sin(vW.x*.9+t*2.));uv+=wob;
       vec2 g=uv/0.25,fr=fract(g),id=floor(g);float e=min(min(fr.x,1.-fr.x),min(fr.y,1.-fr.y));float grout=1.-smoothstep(.03,.07,e);
       vec3 col=vec3(.80,.93,.95)-hash(id)*.07;float mark=0.;
       if(fl){float lc=(floor((uv.y+7.5)/2.5)+.5)*2.5-7.5;float dz=abs(uv.y-lc),ax=abs(uv.x);if(dz<.125&&ax<10.5)mark=1.;if(dz<.5&&abs(ax-10.375)<.125)mark=1.;}
       else if(endW){float lc=(floor((uv.x+7.5)/2.5)+.5)*2.5-7.5;float dz=abs(uv.x-lc);if(dz<.125&&uv.y>-1.7&&uv.y<-.3)mark=1.;if(dz<.25&&abs(uv.y+.42)<.125)mark=1.;}
       col=mix(col,vec3(.04,.10,.30),mark);
       if(!fl&&p.y>-.3)col=mix(vec3(.05,.33,.62),vec3(.9,.95,.95),step(.12,p.y))-hash(id)*.05;
       col*=1.-grout*.35;
       float ao;if(fl)ao=min(12.5-abs(p.x),7.5-abs(p.z));else ao=p.y+2.;ao=.72+.28*smoothstep(0.,.6,ao);
       float light=(.55+.45*max(n.y,0.))*ao;
       if(vW.y<0.){vec2 cu=vW.xz+wob*2.;float c=.5*(caustic(cu*.42,t*.55)+caustic(vec2(cu.x*.7-cu.y*.7,cu.x*.7+cu.y*.7)*.3+3.1,t*.45));
        light+=c*uCaus*(n.y>.5?1.1:.55)*exp(vW.y*.35)*(.6+.25*(uSwell+uChop));light*=.92;}
       else light+=.25*max(dot(n,uSunDir),0.);
       gl_FragColor=lin(fogW(col*light,vW),1.);}`, { side: THREE.DoubleSide }), panels.length);
    const fl3 = k => new THREE.InstancedBufferAttribute(new Float32Array(panels.flatMap(p => p[k].toArray())), 3);
    basin.geometry = basin.geometry.clone();
    basin.geometry.setAttribute('aC', fl3('c'));
    basin.geometry.setAttribute('aAx', new THREE.InstancedBufferAttribute(new Float32Array(panels.flatMap(p => p.ax.clone().multiplyScalar(p.w).toArray())), 3));
    basin.geometry.setAttribute('aAy', new THREE.InstancedBufferAttribute(new Float32Array(panels.flatMap(p => p.ay.clone().multiplyScalar(p.h).toArray())), 3));
    const pq = panels.map(p => { const z = new THREE.Vector3().crossVectors(p.ax, p.ay).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(p.ax, p.ay, z)); });
    ctx.layer({ id: 'basin', name: 'Pool tiles', mesh: basin, size: 2.5, shadow: false, dims: panels.map(p => new THREE.Vector3(p.w, p.h, 1)),
      home: (i, t, o) => { o.p.copy(panels[i].c); o.q.copy(pq[i]); } });

    /* lane ropes: floats strung across, riding the waves */
    const ROPES = [-5, -2.5, 0, 2.5, 5], SP = 0.2, PER = Math.floor(24.8 / SP);
    const fg = G.cyl(0.06, 0.06, 0.17, 14); fg.rotateZ(Math.PI / 2);
    const floats = new THREE.InstancedMesh(fg, mat('#ffffff', { roughness: 0.4 }), ROPES.length * PER);
    const rp = []; { const c = new THREE.Color(); let i = 0; for (const z of ROPES) for (let k = 0; k < PER; k++) { const x = -12.4 + k * SP; rp.push([x, z]); floats.setColorAt(i++, c.set(Math.abs(x) > 7.5 ? 0xe0352a : (k % 2 ? 0xf2f2f2 : 0x1d55c8))); } }
    ctx.layer({ id: 'ropes', name: 'Lane ropes', mesh: floats, size: 0.2, react: 'Off',
      home: (i, t, o) => { const [x, z] = rp[i], h = waterH(x, z, t); o.p.set(x, h + 0.01, z); o.q.setFromAxisAngle(Z, (waterH(x + .1, z, t) - h) * 6); } });

    /* backstroke flags, 5 m from each end */
    const pen = new THREE.BufferGeometry(); pen.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.13, 0, 0, 0.13, 0, -0.32, 0], 3)); pen.computeVertexNormals();
    const FL = []; for (const x of [-7.5, 7.5]) for (let k = 0; k < 34; k++) FL.push([x, -8.25 + k * 0.5, k]);
    const flagCols = ['#d7261e', '#ffffff', '#1d4fc4'];
    const flags = new THREE.InstancedMesh(pen, mat('#ffffff', { side: THREE.DoubleSide, roughness: 0.7 }), FL.length);
    FL.forEach((fl, i) => flags.setColorAt(i, new THREE.Color(flagCols[fl[2] % 3])));
    ctx.layer({ id: 'flags', name: 'Backstroke flags', mesh: flags, size: 0.35, shadow: false,
      home: (i, t, o) => { const [x, z, k] = FL[i]; o.p.set(x, 1.8 - Math.abs(Math.sin((z + 8.5) / 17 * Math.PI)) * 0.08, z); o.q.setFromAxisAngle(Z, 0.35 * Math.sin(t * 2.3 + k * 0.6 + x) + 0.15 * Math.sin(t * 5.1 + k)); } });
    const poleG = build([{ g: G.cyl(0.04, 0.05, 2.0), p: [0, 1.0, -8.7], c: '#c9ced6' }, { g: G.cyl(0.04, 0.05, 2.0), p: [0, 1.0, 8.7], c: '#c9ced6' },
      { g: G.cyl(0.008, 0.008, 17.4), p: [0, 1.8, 0], r: [Math.PI / 2, 0, 0], c: '#f4f4f4' }, { g: G.cyl(0.2, 0.25, 0.08), p: [0, 0.04, -8.7], c: '#5b6270' }, { g: G.cyl(0.2, 0.25, 0.08), p: [0, 0.04, 8.7], c: '#5b6270' }]);
    const poles = [-7.5, 7.5].map(() => new THREE.Mesh(poleG, mat('#ffffff', { vertexColors: true, metalness: 0.6, roughness: 0.3 })));
    ctx.layer({ id: 'flagpoles', name: 'Flag poles', objects: poles, size: 2, base: true, home: (i, t, o) => o.p.set(i ? 7.5 : -7.5, 0.3, 0) });

    /* ladders at the four corners */
    const rail = side => { const cv = new THREE.CatmullRomCurve3([[0.6, 0.3], [0.6, 0.9], [0.3, 1.05], [0.02, 0.8], [-0.12, 0.1], [-0.12, -1.3]].map(([z, y]) => new THREE.Vector3(side, y, z))); return new THREE.TubeGeometry(cv, 40, 0.025, 8, false); };
    const ladG = build([{ g: rail(-0.25), c: '#e7ebf0' }, { g: rail(0.25), c: '#e7ebf0' }, ...[-0.2, -0.55, -0.9].map(y => ({ g: G.box(0.5, 0.03, 0.12), p: [0, y, -0.2], c: '#dfe3e8' }))]);
    const ladders = [[-10.5, -7.5, Math.PI], [10.5, -7.5, Math.PI], [-10.5, 7.5, 0], [10.5, 7.5, 0]];
    const ladMat = mat('#ffffff', { vertexColors: true, metalness: 0.9, roughness: 0.2 });
    ctx.layer({ id: 'ladders', name: 'Ladders', objects: ladders.map(() => new THREE.Mesh(ladG, ladMat)), size: 1.5,
      home: (i, t, o) => { const [x, z, ry] = ladders[i]; o.q.setFromAxisAngle(UP, ry); o.p.set(x, 0, z); } });

    /* kickboards */
    const ks = new THREE.Shape(), L = .23, Wd = .16, r1 = .05, r2 = .13;
    ks.moveTo(-L + r1, -Wd); ks.lineTo(L - r2, -Wd); ks.quadraticCurveTo(L, -Wd, L, -Wd + r2); ks.lineTo(L, Wd - r2); ks.quadraticCurveTo(L, Wd, L - r2, Wd);
    ks.lineTo(-L + r1, Wd); ks.quadraticCurveTo(-L, Wd, -L, Wd - r1); ks.lineTo(-L, -Wd + r1); ks.quadraticCurveTo(-L, -Wd, -L + r1, -Wd);
    const kg = new THREE.ExtrudeGeometry(ks, { depth: .03, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 2, curveSegments: 8 });
    { const uv = kg.attributes.uv, pos = kg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + L) / (2 * L), (pos.getY(i) + Wd) / (2 * Wd)); }
    kg.translate(0, 0, -.015); kg.rotateX(-Math.PI / 2);
    const SCH = [['#1f5fd1', '#ffd23a'], ['#e5332a', '#f4f4f4', '#1f5fd1'], ['#ff5ea8', '#ffe14d'], ['#22b36b', '#f4f4f4'], ['#ff7a1a', '#1c2c6b'], ['#7a4cff', '#39d4d0'], ['#ffd23a', '#1f5fd1', '#e5332a'], ['#1f5fd1', '#f4f4f4']];
    const kAt = atlas(4, 2, 128, 128, (g, i, w, h) => { const s = SCH[i], n = 6 + (i % 3) * 2; for (let k = 0; k < n; k++) { g.fillStyle = s[k % s.length]; if (i % 3 === 1) { g.save(); g.translate(w / 2, h / 2); g.rotate(0.6); g.fillRect(-w + k * 2 * w / n, -h, 2 * w / n, 2 * h); g.restore(); } else g.fillRect(k * w / n, 0, w / n + 1, h); } });
    const boards = new THREE.InstancedMesh(kg, atlasMat({ map: kAt.tex, roughness: 0.6 }), 40); setAtlas(boards, i => kAt.uv(i));
    const br = rng(17), KB = Array.from({ length: 40 }, () => [(br() - .5) * 21, (br() - .5) * 13, br() * 6, br() * 6.28, br() < .5 ? 1 : -1]);
    ctx.layer({ id: 'boards', name: 'Kickboards', mesh: boards, size: 0.5, count: 8,
      home: (i, t, o) => { const [x0, z0, ph, yaw, dir] = KB[i]; floatOn(o, x0 + Math.sin(t * .07 + ph) * 1.2, z0 + Math.sin(t * .11 + ph) * .3, t, 0.006, yaw + Math.sin(t * .05 + ph) * .6 + t * .02 * dir); } });

    /* swim rings */
    const rAt = atlas(3, 2, 256, 64, (g, i, w, h) => { const c = ['#ff3b30', '#ff9f0a', '#30b0c7', '#ff2d92', '#34c759', '#5856d6'][i]; for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#ffffff' : c; g.fillRect(k * w / 8, 0, w / 8 + 1, h); } });
    const ringG = G.tor(0.32, 0.11, 14, 36); ringG.rotateX(Math.PI / 2);
    const rings = new THREE.InstancedMesh(ringG, atlasMat({ map: rAt.tex, roughness: 0.35 }), 24); setAtlas(rings, i => rAt.uv(i));
    const RG = Array.from({ length: 24 }, () => [(br() - .5) * 20, (br() - .5) * 12, br() * 6, br() * 6.28]);
    ctx.layer({ id: 'rings', name: 'Swim rings', mesh: rings, size: 0.9, count: 8,
      home: (i, t, o) => { const [x0, z0, ph, yaw] = RG[i]; floatOn(o, x0 + Math.sin(t * .05 + ph) * 1.5, z0 + Math.cos(t * .06 + ph) * .8, t, 0.04, yaw + t * 0.05); } });

    /* pool noodles */
    const ng = G.cyl(0.04, 0.04, 1.6, 12); ng.rotateZ(Math.PI / 2);
    const noodles = new THREE.InstancedMesh(ng, mat('#ffffff', { roughness: 0.8 }), 30);
    const NC = ['#ff2d92', '#ffd60a', '#32d74b', '#0a84ff', '#ff9f0a', '#bf5af2'];
    for (let i = 0; i < 30; i++) noodles.setColorAt(i, new THREE.Color(NC[i % NC.length]));
    const ND = Array.from({ length: 30 }, () => [(br() - .5) * 20, (br() - .5) * 12, br() * 6, br() * 6.28]);
    ctx.layer({ id: 'noodles', name: 'Noodles', mesh: noodles, size: 1.6, count: 10,
      home: (i, t, o) => { const [x0, z0, ph, yaw] = ND[i]; floatOn(o, x0 + Math.sin(t * .06 + ph) * 1.3, z0 + Math.sin(t * .04 + ph) * .7, t, 0.02, yaw + Math.sin(t * .1 + ph) * .5); } });

    /* beach balls */
    const bAt = atlas(1, 1, 512, 256, (g, i, w, h) => { const c = ['#ff3b30', '#ffffff', '#0a84ff', '#ffd60a', '#ffffff', '#34c759']; for (let k = 0; k < 6; k++) { g.fillStyle = c[k]; g.fillRect(k * w / 6, 0, w / 6 + 1, h); } g.fillStyle = '#fff'; g.fillRect(0, 0, w, h * .08); g.fillRect(0, h * .92, w, h * .08); });
    const balls = new THREE.InstancedMesh(G.sph(0.25, 32, 16), mat('#ffffff', { map: bAt.tex, roughness: 0.3 }), 20);
    const BB = Array.from({ length: 20 }, () => [(br() - .5) * 20, (br() - .5) * 12, br() * 6]);
    ctx.layer({ id: 'balls', name: 'Beach balls', mesh: balls, size: 0.5, count: 6,
      home: (i, t, o) => { const [x0, z0, ph] = BB[i], x = x0 + Math.sin(t * .08 + ph) * 2, z = z0 + Math.cos(t * .07 + ph) * 1.2; o.p.set(x, waterH(x, z, t) + 0.2, z); o.q.setFromEuler(_e.set(t * .3 + ph, ph, t * .2)); } });

    /* spray */
    pPos = new Float32Array(900 * 3).fill(-999); pVel = new Float32Array(900 * 3); pLife = new Float32Array(900);
    pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 64; { const x = dot.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(220,250,255,.8)'); gr.addColorStop(1, 'rgba(200,240,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); }
    pMat = new THREE.PointsMaterial({ size: .05, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, color: 0xeefcff });
    spray = new THREE.Points(pg, pMat); spray.frustumCulled = false; world.add(spray);
  },
  onClick(ray) { if (Math.abs(ray.dir.y) < 1e-4) return; const t = -ray.origin.y / ray.dir.y; if (t <= 0) return; drop(ray.origin.x + ray.dir.x * t, ray.origin.z + ray.dir.z * t, 1.1); },
  shuffleColors() { },
  compose(ctx) { if (Math.random() < 0.4) { ctx.P.swell = Math.random() * 1.4; ctx.P.chop = Math.random() * 2.2; } },
  update(ctx, t, dt, A) {
    const P = ctx.P; time = t;
    U.uTime.value = t; U.uSwell.value = P.swell; U.uChop.value = P.chop + (A.on ? P.levelChop * A.level * 1.5 : 0); U.uRipAmp.value = P.rip; U.uFog.value = P.murk; U.uCaus.value = P.caus; U.uFoam.value = P.foam;
    ctx.sky.visible = P.sky; ctx.deck.visible = P.deck;
    acc += dt * P.rate * P.speed * (P.paused ? 0 : 1); while (acc >= 1) { acc -= 1; drop((Math.random() * 2 - 1) * 12, (Math.random() * 2 - 1) * 7, .5 + Math.random() * .9); }
    if (A.on && A.hit && P.beatSplash > 0) drop((Math.random() * 2 - 1) * 11, (Math.random() * 2 - 1) * 6.5, P.beatSplash * (0.6 + A.bass));
    spray.visible = P.spray; pMat.size = 0.035 * P.faceSize / 1024 * 1.4;
    if (P.spray) { const d = dt * P.speed; for (let i = 0; i < 900; i++) { if (pLife[i] <= 0) continue; const k = i * 3; pVel[k + 1] -= 9.8 * d; pPos[k] += pVel[k] * d; pPos[k + 1] += pVel[k + 1] * d; pPos[k + 2] += pVel[k + 2] * d; if (pPos[k + 1] < -.02 && pVel[k + 1] < 0) { pLife[i] = 0; pPos[k + 1] = -999; } } pg.attributes.position.needsUpdate = true; }
  },
};
