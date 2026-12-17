/* sound.js — no music: a bowed string and a low tone, made at the start. Every track has a gain for
   every speaker; that is the whole spatialisation. Channel n is speaker n, as in SpatGRIS and floorplan,
   so a number no speaker has is a silent channel. */
'use strict';
const NCH=Math.max(1,...SPEAKERS.map(s=>s.n)),MOST=32;                     // MOST: the widest stream a browser will mix
const BLOCK=NCH<=MOST?NCH:16;                                            // a WAV of more than 32 is cut into files of 16
const limiterCurve=()=>{const N=4096,c=new Float32Array(N);for(let i=0;i<N;i++){const x=i/(N-1)*2-1,a=Math.abs(x);c[i]=a<.7?x:Math.sign(x)*(.7+.3*Math.tanh((a-.7)/.3));}return c;};

let BANK=null;const bump=(f,c,w)=>Math.exp(-((Math.log2(f/c)/w)**2));
function makeBank(sr){
  const bank={sr,b:new Map()},rnd=mulberry32(41),TAU=2*Math.PI,f0=p=>440*Math.pow(2,(p-69)/12),blank=s=>new AudioBuffer({length:Math.floor(s*sr),numberOfChannels:1,sampleRate:sr});
  const I={
    // one stroke of a bow: five strings a little apart, and the hair of the bow
    bow:p=>{const b=blank(1.5),o=b.getChannelData(0),f=f0(p),T=4096;for(let j=0;j<5;j++){const tab=new Float32Array(T+1);for(let k=1;k*f<9000;k++){const h=k*f,a=Math.pow(k,-1)*(.35+.9*bump(h,300,.6)+.8*bump(h,560,.6)+.6*bump(h,1250,.8)+.5*bump(h,2700,.7))/(1+Math.pow(h/5200,3)),q=rnd()*TAU;for(let i=0;i<=T;i++)tab[i]+=a*Math.sin(TAU*k*i/T+q);}
        let x=rnd()*T;const c=(j-2)*3.5,vr=4.7+rnd(),vp=rnd()*TAU;for(let i=0;i<o.length;i++){const q=x|0;o[i]+=tab[q]+(tab[q+1]-tab[q])*(x-q);x+=f*Math.pow(2,(c+5*Math.sin(TAU*vr*i/sr+vp))/1200)*T/sr;if(x>=T)x-=T;}}
      let e=0,l=0,m=0;for(const v of o)e+=v*v;e=Math.sqrt(e/o.length);for(let i=0;i<o.length;i++){const w=rnd()*2-1;l+=.45*(w-l);m+=.06*(l-m);o[i]=(.3*o[i]/e+.09*(l-m))*bowEnv(i/sr);}return b;},
    low:p=>{const b=blank(1.5),o=b.getChannelData(0),f=f0(p);for(let i=0;i<o.length;i++)o[i]=.8*Math.sin(TAU*f*i/sr)*bowEnv(i/sr);return b;},
  };
  for(const e of AE){if(e.ins==='v')continue;const k=e.ins+e.p;if(!bank.b.has(k))bank.b.set(k,I[e.ins](e.p));}
  for(const la of['fr','en'])for(const[id,v]of Object.entries(VOICE[la])){const u=Uint8Array.from(atob(v.pcm),c=>c.charCodeAt(0)),s=new Int16Array(u.buffer),b=new AudioBuffer({length:s.length,numberOfChannels:1,sampleRate:v.sr}),o=b.getChannelData(0);for(let i=0;i<s.length;i++)o[i]=s[i]/32768;bank.b.set('v'+[la,id],b);}
  return bank;
}

/* An engine is the score played into one set of outputs. A row says how much of each speaker an
   output carries: one speaker each for the room, all of them panned for a pair of headphones. */
const roomRows=(from,n)=>Array.from({length:n},(_,c)=>SPEAKERS.map(s=>s.n===from+c+1?1:0));
const stereoRows=()=>{const a=SPK.map(q=>(clamp(Math.sin(q)*CONFIG.stereoWidth,-1,1)+1)*Math.PI/4);return[a.map(q=>.55*Math.cos(q)),a.map(q=>.55*Math.sin(q))];};
const MOVES=new Set([...MAINS,...BASS]);
const mix=(row,g)=>{let v=0;for(let i=0;i<NS;i++)if(g[i])v+=row[i]*g[i];return v;};
function buildEngine(ac,rows){
  const n=rows.length,mg=ac.createChannelMerger(n),sh=ac.createWaveShaper(),ms=ac.createGain(),bus={};
  sh.curve=limiterCurve();ms.gain.value=CONFIG.masterVolume;
  for(const nd of[sh,ms]){nd.channelCountMode='explicit';nd.channelCount=n;nd.channelInterpretation='discrete';}
  for(const k of[...Object.keys(TRK),...MOVE]){const moves=MOVE.includes(k);const q=ac.createGain();q.out=rows.map((row,i)=>{const v=moves?0:mix(row,TRK[k]),on=moves?row.some((x,j)=>x&&MOVES.has(j)):v>0;if(!on)return null;const o=ac.createGain();o.gain.value=v;q.connect(o);o.connect(mg,0,i);return o;});bus[k]=q;}
  mg.connect(sh);sh.connect(ms);
  return{master:ms,bus,rows,moves:MOVE.map(k=>({out:bus[k].out,prev:null,held:rows.map(()=>0)}))};
}
/* the gains of the tracks that move, handed over in steps of 25 ms */
const GS=.025;
function moveDemo(E,t0,t1,off){for(let n=Math.ceil(t0/GS);n*GS<t1;n++){const t=n*GS,b=demo(t)?.b;E.moves.forEach((q,m)=>{const o=q.out,g=E.rows.map((r,i)=>o[i]&&b?mix(r,b[m]):0),p=q.prev;
  for(let i=0;i<g.length;i++){if(!o[i])continue;if(!p){o[i].gain.setValueAtTime(g[i],Math.max(0,off+t));continue;}if(g[i]===p[i]){q.held[i]=1;continue;}
    if(q.held[i]){o[i].gain.linearRampToValueAtTime(p[i],Math.max(0,off+t-GS));q.held[i]=0;}          // hold the old value until now, or the ramp would begin long ago
    o[i].gain.linearRampToValueAtTime(g[i],Math.max(0,off+t));}
  q.prev=g;});}}
function playNote(ac,Es,e,T0,late=0){
  const src=ac.createBufferSource(),a=ac.createGain(),t=Math.max(T0,0),b=BANK.b.get(e.ins+e.p);src.buffer=b;a.gain.value=e.g;
  if(late){a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(e.g,t+.02);}
  src.connect(a);for(const E of Es)a.connect(E.bus[e.trk]);src.start(t,late);src.onended=()=>{a.disconnect();src.disconnect();};
  return{e,src,a,endT:t+b.duration-late};
}
const squeeze=ac=>{const c=ac.createDynamicsCompressor();c.threshold.value=-8;c.ratio.value=8;c.attack.value=.005;c.release.value=.2;return c;};

/* =====================================================================
   PLAYING — film time is the audio clock's.
   ===================================================================== */
let ctx=null,ENGS=[],ends=[],startAt=0,peek=0,autoT=0,sounding=[],idx=0;const LOOK=.35,route={mode:'stereo'};
const filmT=()=>ctx?Math.max(0,ctx.currentTime-startAt):peek;
async function initAudio(sink){
  try{ctx=new AudioContext({sampleRate:CONFIG.sampleRate,latencyHint:CONFIG.latencyHint});}catch(e){ctx=new AudioContext({latencyHint:CONFIG.latencyHint});}
  BANK??=makeBank(ctx.sampleRate);startAt=ctx.currentTime-peek;
  if(sink)await setSink(sink);else await setMode(route.mode);
  setInterval(tick,25);
}
function seek(t){
  t=clamp(t,0,FILM_END);if(!ctx){peek=t;return;}
  const now=ctx.currentTime;for(const s of sounding){s.a.gain.cancelScheduledValues(now);s.a.gain.setTargetAtTime(0,now,.02);try{s.src.stop(now+.15);}catch(e){}}sounding=[];
  startAt=now-t;idx=0;for(const E of ENGS)for(const q of E.moves){for(const o of q.out){if(!o)continue;o.gain.cancelScheduledValues(now);o.gain.setValueAtTime(0,now);}q.prev=null;q.held.fill(0);}
  autoT=t;while(idx<AE.length&&AE[idx].t<t){const e=AE[idx++];if(e.t+BANK.b.get(e.ins+e.p).duration>t+.1)sounding.push(playNote(ctx,ENGS,e,now,t-e.t));}
}
function tick(){
  if(!ctx||ctx.state!=='running')return;const now=ctx.currentTime,t=filmT();
  while(idx<AE.length&&AE[idx].t<t+LOOK){const e=AE[idx++];sounding.push(playNote(ctx,ENGS,e,startAt+e.t));}
  sounding=sounding.filter(s=>s.endT>now);
  if(autoT<t+LOOK){for(const E of ENGS)moveDemo(E,autoT,t+LOOK,startAt);autoT=t+LOOK;}
  if(CONFIG.loop&&t>=FILM_END)seek(0);
}
async function setSink(id){if(!ctx)return;if(!ctx.setSinkId){status('This browser cannot choose an output device; set it in the OS.',true);return setMode(route.mode);}
  try{await ctx.setSinkId(id||'');}catch(e){status('Could not open that device: '+e.message,true);}await setMode(route.mode);}
/* Where the sound goes: the speakers, a stereo pair, or NDI with or without the pair. */
async function setMode(mode){
  route.mode=mode;if(!ctx){status();return;}
  const at=filmT(),d=ctx.destination,wide=Math.min(NCH,MOST);
  for(const n of ends)n.disconnect();ends=[];ENGS=[];
  const pair=()=>{const E=buildEngine(ctx,stereoRows()),c=squeeze(ctx);E.master.connect(c);c.connect(d);ENGS.push(E);ends.push(E.master,c);};
  d.channelCount=mode==='multi'?Math.min(wide,d.maxChannelCount):Math.min(2,d.maxChannelCount);d.channelCountMode='explicit';d.channelInterpretation=mode==='multi'?'discrete':'speakers';
  if(mode==='multi'){const E=buildEngine(ctx,roomRows(0,d.channelCount));E.master.connect(d);ENGS.push(E);ends.push(E.master);}
  if(mode==='stereo'||(mode==='ndi'&&CONFIG.ndi.monitor))pair();
  if(mode==='ndi'){const E=buildEngine(ctx,roomRows(0,wide));tap??=await makeTap(wide);E.master.connect(tap);ENGS.push(E);ends.push(E.master);ndiConnect();}else ndiClose();
  seek(at);status();
}

/* ---------- NDI link: binary frames over WebSocket to ndi_bridge.py ----------
   header 16 bytes LE: u8 type(1 audio,2 video) u8 version(1) u16 channels | u32 sampleRate|width | u32 frames|height | u32 0
   audio payload: float32 planar [ch][frames]; video payload: RGBA bytes */
let ws=null,wsTimer=null,tap=null;
async function makeTap(ch){
  const B=CONFIG.ndi.block,silent=ctx.createGain();silent.gain.value=0;silent.connect(ctx.destination);let node;
  try{
    const code=`class Tap extends AudioWorkletProcessor{constructor(o){super();const p=o.processorOptions;this.ch=p.channels;this.block=p.block;this.buf=new Float32Array(this.ch*this.block);this.pos=0;}
process(inputs){const inp=inputs[0]||[];for(let c=0;c<this.ch;c++){const s=inp[c],off=c*this.block+this.pos;if(s)this.buf.set(s,off);else this.buf.fill(0,off,off+128);}
this.pos+=128;if(this.pos>=this.block){this.port.postMessage(this.buf,[this.buf.buffer]);this.buf=new Float32Array(this.ch*this.block);this.pos=0;}return true;}}
registerProcessor('ndi-tap',Tap);`;
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code],{type:'application/javascript'})));
    node=new AudioWorkletNode(ctx,'ndi-tap',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:ch,channelCountMode:'explicit',channelInterpretation:'discrete',processorOptions:{channels:ch,block:B}});
    node.port.onmessage=ev=>ndiSendAudio(ev.data,ch);
  }catch(err){
    console.warn('AudioWorklet failed, using ScriptProcessor',err);
    node=ctx.createScriptProcessor(B,ch,1);node.channelCountMode='explicit';node.channelInterpretation='discrete';
    node.onaudioprocess=ev=>{const ib=ev.inputBuffer,out=new Float32Array(ch*B);for(let c=0;c<ch;c++)out.set(ib.getChannelData(c),c*B);ndiSendAudio(out,ch);};
  }
  node.connect(silent);return node;
}
function ndiConnect(){
  if(ws&&(ws.readyState===0||ws.readyState===1))return;
  clearTimeout(wsTimer);
  try{ws=new WebSocket(CONFIG.ndi.url);}catch(e){wsTimer=setTimeout(ndiConnect,2000);return status();}
  ws.binaryType='arraybuffer';
  ws.onopen=()=>status();ws.onclose=()=>{status();if(route.mode==='ndi')wsTimer=setTimeout(ndiConnect,2000);};ws.onerror=()=>{};
}
function ndiClose(){clearTimeout(wsTimer);if(ws){ws.onclose=null;ws.close();ws=null;}}
function ndiSendAudio(planar,ch){
  if(!ws||ws.readyState!==1||ws.bufferedAmount>16e6)return;   // audio always has priority
  const buf=new ArrayBuffer(16+planar.byteLength),dv=new DataView(buf);
  dv.setUint8(0,1);dv.setUint8(1,1);dv.setUint16(2,ch,true);dv.setUint32(4,ctx.sampleRate,true);dv.setUint32(8,planar.length/ch,true);
  new Float32Array(buf,16).set(planar);ws.send(buf);
}
const vcan=document.createElement('canvas'),vctx=vcan.getContext('2d',{willReadFrequently:true});let lastVid=0;
function ndiSendVideo(){
  if(route.mode!=='ndi'||!CONFIG.ndi.video||!ws||ws.readyState!==1||ws.bufferedAmount>1e6)return;   // skip a video frame rather than delay audio
  const now=performance.now();if(now-lastVid<1000/CONFIG.ndi.videoFps)return;lastVid=now;
  const s=CONFIG.ndi.videoSize;if(vcan.width!==s){vcan.width=vcan.height=s;}
  vctx.drawImage(canvas,0,0,s,s);const px=vctx.getImageData(0,0,s,s).data;
  const buf=new ArrayBuffer(16+px.byteLength),dv=new DataView(buf);
  dv.setUint8(0,2);dv.setUint8(1,1);dv.setUint32(4,s,true);dv.setUint32(8,s,true);
  new Uint8Array(buf,16).set(px);ws.send(buf);
}

/* =====================================================================
   FILES — the sound rendered faster than it plays.
   ===================================================================== */
function encodeWav(buf){            // WAVE_FORMAT_EXTENSIBLE, 24-bit PCM, any channel count
  const ch=buf.numberOfChannels,n=buf.length,sr=buf.sampleRate,data=n*ch*3,ab=new ArrayBuffer(68+data),dv=new DataView(ab),u8=new Uint8Array(ab);
  let o=0;const str=x=>{for(const c of x)u8[o++]=c.charCodeAt(0);},u32=v=>{dv.setUint32(o,v,true);o+=4;},u16=v=>{dv.setUint16(o,v,true);o+=2;};
  str('RIFF');u32(60+data);str('WAVE');str('fmt ');u32(40);u16(0xFFFE);u16(ch);u32(sr);u32(sr*ch*3);u16(ch*3);u16(24);u16(22);u16(24);u32(ch===6&&IS51?0x3F:0);
  [1,0,0,0,0,0,0x10,0,0x80,0,0,0xaa,0,0x38,0x9b,0x71].forEach(b=>u8[o++]=b);
  str('data');u32(data);
  const chans=[];for(let c=0;c<ch;c++)chans.push(buf.getChannelData(c));
  for(let i=0;i<n;i++)for(let c=0;c<ch;c++){let v=chans[c][i];v=v>1?1:v<-1?-1:v;v=Math.round(v*8388607);u8[o]=v&255;u8[o+1]=(v>>8)&255;u8[o+2]=(v>>16)&255;o+=3;}
  return new Blob([ab],{type:'audio/wav'});
}
/* Notes are handed over two seconds at a time, so the whole film renders in one go. `from` is null
   for stereo, or the first channel of a block. */
async function renderAudio(from,t0=0,t1=FILM_END){
  const sr=CONFIG.sampleRate,rows=from===null?stereoRows():roomRows(from,Math.min(BLOCK,NCH-from)),ch=rows.length,oc=new OfflineAudioContext({numberOfChannels:ch,length:Math.ceil((t1-t0)*sr),sampleRate:sr});
  const what=from===null?'stereo':ch===1?'channel 1':`channels ${from+1} to ${from+ch}`;rStatus(`${what}: starting`);await new Promise(r=>setTimeout(r,30));
  if(!BANK||BANK.sr!==sr)BANK=makeBank(sr);const E=buildEngine(oc,rows);
  if(from===null){const c=squeeze(oc);E.master.connect(c);c.connect(oc.destination);}
  else{oc.destination.channelCountMode='explicit';oc.destination.channelInterpretation='discrete';E.master.connect(oc.destination);}
  let j=0;while(j<AE.length&&AE[j].t<t0)j++;
  const give=x=>{while(j<AE.length&&AE[j].t<x+2.5&&AE[j].t<t1){const e=AE[j++];playNote(oc,[E],e,e.t-t0);}};give(t0);moveDemo(E,t0,t1,-t0);
  for(let x=2;x<t1-t0;x+=2)oc.suspend(x).then(()=>{try{give(t0+x);}finally{oc.resume();}rStatus(`${what}: ${Math.round(x)} of ${Math.round(t1-t0)} s`);});
  const buf=await oc.startRendering();renderAudio.last=buf;const blob=encodeWav(buf);
  rStatus(`${what}: done, ${(blob.size/1e6).toFixed(0)} MB`);return blob;
}
