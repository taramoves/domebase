/* page.js — the pane beside the dome, the keys, the files, and the frame loop. */
'use strict';
const $=id=>document.getElementById(id),over=$('over'),og=over.getContext('2d'),scrub=$('scrub');
let showFront=true,showMeters=false;
function setResolution(v){canvas.width=canvas.height=v;over.width=over.height=Math.min(v,2048);S2=v/2;}
function render(t=filmT(),live=true){
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.fillStyle='#000';g.fillRect(0,0,S2*2,S2*2);
  g.save();g.beginPath();g.arc(S2,S2,S2,0,TAU);g.clip();g.fillStyle=PAPER;g.fillRect(0,0,S2*2,S2*2);draw(t);g.restore();
  if(!live)return;
  const W=over.width,H=W/2,at=(a,r)=>[H+Math.sin(a)*r*H,H+Math.cos(a)*r*H];og.clearRect(0,0,W,W);og.textAlign='center';og.textBaseline='middle';
  if(showMeters){const lv=levels(t),q=W/(NS>40?90:60);SPEAKERS.forEach((s,i)=>{const[x,y]=at(SPK[i],Math.max(.06,Math.min(.97,(90-s.el)/90*.97))),k=q*(1+.8*clamp(lv[i]));og.fillStyle=isSub(i)?'#000':lv[i]>.01?ORG:'#fff';og.strokeStyle='#000';og.lineWidth=W/1400;og.fillRect(x-k/2,y-k/2,k,k);og.strokeRect(x-k/2,y-k/2,k,k);og.fillStyle=isSub(i)?'#fff':'#000';og.font=`${q*.55}px Arial,Helvetica,sans-serif`;og.fillText(String(s.n),x,y);});}
  if(showFront&&!document.fullscreenElement){og.fillStyle='#000';og.font=`${W/70}px Arial,Helvetica,sans-serif`;og.fillText('front',H,W-W/70);}
}

/* ---------- the dome ---------- */
const dnote=t=>{$('dnote').textContent=t;};
VENUE.menu($('dome'));
let sure=false;$('drop').hidden=!VENUE.mine;
$('drop').onclick=()=>{if(sure)return VENUE.remove();sure=true;dnote('press again to remove this template · it cannot be undone');};
$('dopen').onclick=()=>$('dfile').click();
const readDome=f=>{if(f)f.text().then(t=>{const bad=VENUE.take(f.name,t);if(bad)dnote(bad);},()=>dnote('could not read '+f.name));};
$('dfile').onchange=()=>{const f=$('dfile').files[0];$('dfile').value='';readDome(f);};
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();readDome(e.dataTransfer&&e.dataTransfer.files[0]);});
const many=(n,w)=>n+' '+w+(n===1?'':'s');
dnote([many(MAINS.length,'speaker'),SUBS.length&&many(SUBS.length,'subwoofer'),many(VENUE.projectors.length,'projector')].filter(Boolean).join(' · '));

/* ---------- transport ---------- */
let starting=null;
const start=()=>starting??=initAudio($('sink').value);                 // a browser lets sound begin only on a click
async function togglePlay(){if(!ctx){$('play').textContent='starting…';await start();}else if(ctx.state==='running')await ctx.suspend();else{if(filmT()>=FILM_END)seek(0);await ctx.resume();}}
const toggleFs=()=>document.fullscreenElement?document.exitFullscreen():$('film').requestFullscreen();
scrub.max=FILM_END.toFixed(1);
SCENES.forEach(([,name,t])=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>seek(Math.max(0,t));$('scenes').append(b);});
const sceneNow=t=>SCENES.reduce((a,s,k)=>t>=s[2]-.01?k:a,0);
function sceneJump(d){const t=filmT(),k=sceneNow(t);if(d>0)seek(k+1<SCENES.length?SCENES[k+1][2]:FILM_END);else seek(SCENES[t-SCENES[k][2]>2?k:Math.max(0,k-1)][2]);}
$('play').onclick=togglePlay;$('restart').onclick=()=>seek(0);$('fs').onclick=toggleFs;scrub.oninput=()=>seek(+scrub.value);$('loop').onchange=e=>{CONFIG.loop=e.target.checked;};

/* ---------- sound ---------- */
$('mode').options[1].textContent=IS51?'5.1: L R C LFE Ls Rs':many(NCH,'channel');
$('ndiUrl').value=CONFIG.ndi.url;$('ndiMon').checked=CONFIG.ndi.monitor;$('ndiVid').checked=CONFIG.ndi.video;
$('mode').onchange=e=>{$('ndi').hidden=e.target.value!=='ndi';setMode(e.target.value);};
$('ndiUrl').onchange=e=>{CONFIG.ndi.url=e.target.value;ndiClose();if(route.mode==='ndi'&&ctx)ndiConnect();};
$('ndiMon').onchange=e=>{CONFIG.ndi.monitor=e.target.checked;setMode(route.mode);};
$('ndiVid').onchange=e=>{CONFIG.ndi.video=e.target.checked;};
$('vol').oninput=e=>{CONFIG.masterVolume=+e.target.value;for(const E of ENGS)E.master.gain.setTargetAtTime(CONFIG.masterVolume,ctx.currentTime,.05);};
async function listSinks(){
  if(!navigator.mediaDevices?.enumerateDevices)return;
  const s=$('sink'),cur=s.value,devs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput'&&d.deviceId!=='default');s.innerHTML='<option value="">default output</option>';
  devs.forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||`output ${i+1}`;s.append(o);});s.value=cur;
}
$('sink').onchange=()=>setSink($('sink').value);
$('names').onclick=async()=>{try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());}catch(e){}listSinks();};
let said='',warned=false;
function status(msg,warn){
  if(msg!==undefined){said=msg;warned=!!warn;}let s='',bad=warned;
  if(!ctx)s='sound starts on play';
  else if(route.mode==='multi'){const ch=ctx.destination.channelCount;s=`sending ${many(ch,'channel')}`;if(ch<NCH){bad=true;s+=` · ${ch+1} to ${NCH} are not heard: ${ch<MOST?'the device has only '+ch:'a browser sends '+MOST+' at most'}`;}}
  else if(route.mode==='stereo')s=`${many(NS,'speaker')} folded to stereo`;
  else{const on=ws&&ws.readyState===1;bad=bad||!on||NCH>MOST;s=`bridge ${on?'connected':'not connected: run ndi_bridge.py'}`;if(NCH>MOST)s+=` · channels past ${MOST} are not sent`;}
  $('status').textContent=s+(said?' · '+said:'');$('status').classList.toggle('bad',bad);
}

/* ---------- picture and files ---------- */
$('res').onchange=e=>setResolution(+e.target.value);
$('front').onchange=e=>{showFront=e.target.checked;};$('meters').onchange=e=>{showMeters=e.target.checked;};
const rStatus=m=>{$('rStatus').textContent=m;};
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);}
let rendering=false,cancelRender=false,busy=false;
async function renderFrames(){
  if(rendering){cancelRender=true;return;}
  if(!window.showDirectoryPicker){rStatus('frames need Chrome or Edge: they are written into a folder you choose');return;}
  let dir;try{dir=await showDirectoryPicker({mode:'readwrite'});}catch(e){return;}
  const fps=+$('fps').value,N=Math.ceil(FILM_END*fps);if(ctx&&ctx.state==='running')await ctx.suspend();
  rendering=true;cancelRender=false;$('rFrames').textContent='stop';const t0=performance.now();
  try{
    for(let f=0;f<N&&!cancelRender;f++){
      render(f/fps,false);
      const blob=await new Promise(r=>canvas.toBlob(r,'image/png')),fh=await dir.getFileHandle(`frame_${String(f).padStart(6,'0')}.png`,{create:true}),w=await fh.createWritable();await w.write(blob);await w.close();
      if(f%5===0)rStatus(`frame ${f+1} of ${N} · ${Math.round((performance.now()-t0)/1000/(f+1)*(N-f-1))} s left`);
    }
    rStatus(cancelRender?'stopped':`done: ${N} frames at ${fps} a second, ${canvas.width} px`);
  }catch(e){rStatus('the frames failed: '+e.message);}
  finally{rendering=false;$('rFrames').textContent='PNG frames';}
}
async function wav(job){if(busy)return;busy=true;try{await job();}catch(e){rStatus('the sound failed: '+e.message);}finally{busy=false;}}
$('rFrames').onclick=renderFrames;
$('rStereo').onclick=()=>wav(async()=>download(await renderAudio(null),'welcome-video_stereo.wav'));
$('rAudio').textContent=IS51?'5.1 WAV':NCH<=BLOCK?`${NCH}-channel WAV`:`${Math.ceil(NCH/BLOCK)} WAVs of ${BLOCK}`;
$('rAudio').onclick=()=>wav(async()=>{for(let c=0;c<NCH;c+=BLOCK){const p=n=>String(n).padStart(3,'0');download(await renderAudio(c),NCH<=BLOCK?`welcome-video_${IS51?'5-1':NCH+'ch'}.wav`:`welcome-video_ch${p(c+1)}-${p(Math.min(NCH,c+BLOCK))}.wav`);}});

/* ---------- keys and the loop ---------- */
addEventListener('keydown',e=>{
  if(e.target.matches('input:not([type=checkbox]):not([type=range]),select')||e.metaKey||e.ctrlKey||e.altKey)return;
  const k={Space:togglePlay,Enter:toggleFs,ArrowRight:()=>sceneJump(1),ArrowLeft:()=>sceneJump(-1),Home:()=>seek(0)}[e.code];if(!k)return;
  if(e.code==='Enter'&&e.target.matches('button'))return;
  e.preventDefault();document.activeElement?.blur();k();
});
const fmt=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
let lastUi=0;
function frame(){
  requestAnimationFrame(frame);if(window.__film.hold)return;
  if(!rendering){render(ctx||peek?filmT():LEAD+.4);ndiSendVideo();}
  const now=performance.now();if(now-lastUi<100)return;lastUi=now;const t=filmT(),i=sceneNow(t);
  $('tc').textContent=fmt(Math.min(t,FILM_END))+' / '+fmt(FILM_END);if(!starting||ctx)$('play').textContent=ctx&&ctx.state==='running'&&t<FILM_END?'pause':'play';
  if(document.activeElement!==scrub)scrub.value=t;[...$('scenes').children].forEach((b,k)=>b.classList.toggle('on',k===i));
  if(route.mode==='ndi')status();
}
window.__film={hold:false,render,seek,time:filmT,renderAudio,LINES,SCENES,FILM_END,canvas};   // for tests
setResolution(CONFIG.resolution);listSinks();status();requestAnimationFrame(frame);
