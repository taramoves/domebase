/* score.js — what the film says, when, and how much of each sound every speaker gets.
   Picture and sound both read it, and all of it comes out of the dome: a line about something the
   dome does not have, or that its file does not say, is left out. */
'use strict';
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;};
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

const VOICE={fr:{},en:{}};              // recordings, by line: {l1:{pcm,sr,d}}. A line lasts at least as long as they do
const CONFIG={
  resolution:2048,masterVolume:.9,latencyHint:'interactive',sampleRate:48000,stereoWidth:.9,
  ndi:{url:'ws://127.0.0.1:9870',block:1024,video:false,videoSize:1024,videoFps:30,monitor:true},
  loop:false,
};

/* =====================================================================
   THE DOME — its speakers by number, and the ones the film points at.
   ===================================================================== */
const DEG=Math.PI/180,SPEAKERS=VENUE.speakers,NS=SPEAKERS.length,ALL=SPEAKERS.map((_,i)=>i);
const turnOf=a=>((a+180)%360+360)%360-180;                               // −180 to 180, + = right of the front
const SPK=SPEAKERS.map(s=>turnOf(s.az)*DEG),isSub=i=>!!SPEAKERS[i].sub;
const MAINS=ALL.filter(i=>!isSub(i)),SUBS=ALL.filter(isSub),byTurn=l=>l.slice().sort((a,b)=>SPK[a]-SPK[b]);
const some=(l,n)=>l.length<=n?l:Array.from({length:n},(_,k)=>l[Math.floor(k*l.length/n)]);   // n of them, evenly
const IS51=NS===6&&[-30,30,0,null,-110,110].every((a,i)=>SPEAKERS[i].n===i+1&&(a===null?isSub(i):!isSub(i)&&Math.abs(turnOf(SPEAKERS[i].az-a))<25));
/* The circle the sound is sent round: the lowest ring with no gap a sound could not cross, or eight
   of it when it has more, which is as many as can be told apart in the drawing. */
const widest=l=>Math.max(...l.map((i,k)=>{const d=(SPK[l[(k+1)%l.length]]-SPK[i])/DEG;return d>0?d:d+360;}));
const RING=(()=>{const rs=ringsOf(SPEAKERS,0).reverse();for(const r of rs){const l=byTurn(r);if(l.length<3)continue;const q=some(l,8);if(widest(q)<175)return q;}return[];})();
const POOL=RING.length?RING:some(byTurn(MAINS),8),closest=(l,a)=>l.slice().sort((x,y)=>Math.abs(turnOf(SPK[x]/DEG-a))-Math.abs(turnOf(SPK[y]/DEG-a)))[0];
const PA=closest(POOL,-30),PB=closest(POOL.filter(i=>i!==PA),30);          // the first two, left and right of the front

/* One test sound a speaker, going round; for a dome with more than ten, one a ring, from the bottom. */
const TESTS=(()=>{
  if(NS<=10){const a=i=>(SPK[i]+Math.PI*2+.01)%(Math.PI*2);return ALL.slice().sort((i,j)=>a(i)-a(j)).map(i=>[i]);}
  return[...ringsOf(SPEAKERS,0).reverse(),...(SUBS.length?[SUBS]:[])];})();
const TEST0=1.4,TESTD=TESTS.length<=8?2.05:Math.max(.9,16/TESTS.length),GROUP=[];TESTS.forEach((l,k)=>l.forEach(i=>GROUP[i]=k));

/* =====================================================================
   THE SCRIPT — change the words here. [name, French, English, seconds]
   ===================================================================== */
const SCRIPT=(()=>{
  const V=VENUE.venue,P=VENUE.projectors.length,M=MAINS.length,B=SUBS.length;
  const FR=['','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix'],EN=['','one','two','three','four','five','six','seven','eight','nine','ten'];
  const fr=n=>FR[n]||n,en=n=>EN[n]||n,s=n=>n>1?'s':'',up=t=>t.charAt(0).toUpperCase()+t.slice(1);
  const count=[[M,'haut-parleur','speaker',''],[B,'caisson','subwoofer',' de basses']].filter(q=>q[0]);
  const listFr=count.map(q=>`${fr(q[0])} ${q[1]}${s(q[0])}${q[3]}`).join(' et '),listEn=count.map(q=>`${en(q[0])} ${q[2]}${s(q[0])}`).join(' and ');
  const L=[['# Bienvenue / Welcome'],['l1','Bienvenue au dôme.','Welcome to the dome.',5]],say=(ok,...l)=>{if(ok)L.push(l);};
  say(P,'l2',up(`${fr(P)} projecteur${s(P)}.`),up(`${en(P)} projector${s(P)}.`),6);
  say(P,'l3',P===3?'Chaque projecteur couvre un tiers du dôme.':P===1?'Il couvre tout le dôme.':'Ensemble, ils couvrent tout le dôme.',
             P===3?'Each projector covers one third of the dome.':P===1?'It covers the whole dome.':'Together, they cover the whole dome.',clamp(P*1.3,10.5,24));
  say(NS,'l4',IS51?`Son 5.1 : ${listFr}.`:up(listFr)+'.',IS51?`5.1 sound: ${listEn}.`:up(listEn)+'.',Math.max(6,TEST0+TESTS.length*TESTD+.3));
  L.push(['# Connexion / Connection']);
  say(V.computer!=null,'l5','Ordinateur du dôme.','Dome computer.',4);
  say(1,'l6',V.map?`Le logiciel ${V.map} envoie l’image et le son vers le dôme.`:'L’ordinateur du dôme envoie l’image et le son vers le dôme.',
             V.map?`${V.map} software routes image and sound to the dome.`:'The dome computer sends image and sound to the dome.',7.5);
  say(V.map&&(V.play||V.link),'l7',`${V.map} reçoit l’image et le son ${[V.play&&'de '+V.play,V.link&&'par '+V.link].filter(Boolean).join(' ou ')}.`,
             `${V.map} receives image and sound ${[V.play&&'from '+V.play,V.link&&'via '+V.link].filter(Boolean).join(' or ')}.`,8);
  say(V.map||V.link,'l8','Connectez l’ordinateur de travail à l’ordinateur du dôme par Ethernet.','Connect the working computer to the dome computer via Ethernet.',7);
  if(M){
    L.push(['# Son spatial / Spatial sound']);
    L.push(['l9','Une piste contient un son.','A track is one sound.',4.5]);
    L.push(['l10','Chaque piste est envoyée à un canal.','Each track is sent to a channel.',4]);
    L.push(['l11','Chaque canal est envoyé à un haut-parleur.','Each channel is sent to a speaker.',5]);
    say(M>1,'l12','Une piste peut être envoyée à deux haut-parleurs.','One track can be sent to two speakers.',5);
    say(M>1,'l13','Le niveau de chaque haut-parleur détermine la position du son.','The level of each speaker sets the position of the sound.',8);
    if(RING.length){
      L.push(['l14',`Avec ${fr(RING.length)} haut-parleurs, le son peut être placé tout autour du dôme.`,`With ${en(RING.length)} speakers, the sound can be placed all around the dome.`,8]);
      L.push(['l15','Un logiciel de son spatial calcule le niveau de chaque haut-parleur.','Spatial audio software calculates the level of each speaker.',7]);
      L.push(['l16','Le VBAP utilise la direction du son.','VBAP uses the direction of the sound.',8]);
      L.push(['l17','Le MBAP utilise la direction et la distance.','MBAP uses the direction and the distance.',8]);
      L.push(['l18','SpatGRIS est un logiciel gratuit qui fait les deux.','SpatGRIS is free software that does both.',5.5]);
    }
  }
  L.push(['# Image spatiale / Spatial image']);
  L.push(['l19','Le format du dôme, ou domemaster, est un cercle dans un carré 1:1, idéalement 4096 × 4096.','The dome format, or domemaster, is a circle in a 1:1 square, ideally 4096 × 4096.',9]);
  L.push(['l20','Créez une image directement dans le cercle.','Create an image directly in the circle.',7]);
  L.push(['l21','Ou placez une caméra 360 dans une scène 3D : six caméras dans six directions.','Or place a 360 camera in a 3D scene: six cameras facing six directions.',9]);
  L.push(['l22','Convertissez la cubemap en fisheye.','Convert the cubemap to fisheye.',8]);
  L.push(['# Envoi / Send']);
  const toFr=V.map||'l’ordinateur du dôme',toEn=V.map||'the dome computer';
  L.push(['l23',`Envoyez l’image et le son à ${toFr}${V.link?` dans un seul flux ${V.link}`:''}.`,`Send image and sound ${V.link?`in one ${V.link} stream `:''}to ${toEn}.`,8]);
  L.push(['l24','Nous sommes là pour vous aider. Bonne chance.','We are here to help. Good luck.',6]);
  return L;})();

const LEAD=2.5,LINES=[],SCENES=[],LN={};let FILM_END=0;
{let t=LEAD;
 for(const s of SCRIPT){
  if(s.length===1){SCENES.push(['s'+SCENES.length,s[0].slice(2),SCENES.length?t:0]);continue;}
  const[id,fr,en,sec]=s,vf=VOICE.fr[id]?.d||0,ve=VOICE.en[id]?.d||0,d=Math.max(sec,vf+ve?vf+ve+1.2:0);
  const l={id,fr,en,t,d,vf,ve,i:LINES.length,n:+id.slice(1)};LINES.push(l);LN[id]=l;t+=d;}
 FILM_END=t+1.5;}
const lineAt=t=>{let r=-1;for(const l of LINES)if(t>=l.t)r=l.i;return r;};

/* =====================================================================
   LEVELS — a gain for every speaker, by its place in SPEAKERS.
   ===================================================================== */
const NONE=ALL.map(()=>0),gains=f=>{const g=NONE.slice();f(g);return g;};
const pw=(g,k=1)=>{const s=Math.sqrt(g.reduce((a,x)=>a+x*x,0))||1;return g.map(x=>x/s*k);};
const only=(...a)=>pw(gains(g=>a.forEach(i=>{g[i]=1;})));
function vbap(az){                                                    // vector base amplitude panning: the two neighbours share the direction
  for(let k=0;k<RING.length;k++){const i=RING[k],j=RING[(k+1)%RING.length],a=SPK[i],b=SPK[j],d=Math.sin(b-a),gi=Math.sin(b-az)/d,gj=Math.sin(az-a)/d;
    if(d>0&&gi>=-1e-6&&gj>=-1e-6)return pw(gains(g=>{g[i]=Math.max(0,gi);g[j]=Math.max(0,gj);}));}
  return only(closest(RING,az/DEG));}
function mbap(x,y){const r=Math.hypot(x,y);return pw(gains(g=>{for(const i of RING){const dx=x-Math.sin(SPK[i]),dy=y-Math.cos(SPK[i]);g[i]=1/(dx*dx+dy*dy+.07);}}),1/(1+1.6*Math.max(0,r-1)));}
/* where the sound is: x to the right, y to the front, 1 = the circle of the speakers */
function demoAt(t){
  const i=lineAt(t);if(i<0)return null;const l=LINES[i],u=t-l.t,k=u/l.d,A=(az,r,g)=>({x:Math.sin(az)*r,y:Math.cos(az)*r,az,g}),TP=Math.PI*2;
  switch(l.n){
    case 11:return u<1.2?null:A(SPK[PA],1,only(PA));
    case 12:return u<1.2?A(SPK[PA],1,only(PA)):A((SPK[PA]+SPK[PB])/2,1,only(PA,PB));
    case 13:{const p=.5-.32*Math.sin(smooth(.14,1,k)*TP),a=p*Math.PI/2;return A(lerp(SPK[PA],SPK[PB],p),1,gains(g=>{g[PA]=Math.cos(a);g[PB]=Math.sin(a);}));}
    case 14:{const a=TP*smooth(.08,1,k);return A(a,1,vbap(a));}
    case 15:{const a=1.2*Math.PI*k*k;return A(a,1,vbap(a));}
    case 16:{const a=1.2*Math.PI+(TP*1.15)*smooth(0,1,k);return A(a,1,vbap(a));}
    case 17:case 18:{const q=(t-LN.l17.t)/(LN.l17.d+LN.l18.d),a0=2.35*TP+Math.PI,f=Math.cos(q*TP*1.5),s=.75*Math.sin(q*TP),a=2.35*Math.PI,x=Math.sin(a)*f+Math.cos(a)*s,y=Math.cos(a)*f-Math.sin(a)*s;return{x,y,az:Math.atan2(x,y),g:mbap(x,y)};}
  }
  return null;}
let demoT=null,demoV=null;const demo=t=>{if(t!==demoT){demoV=demoAt(t);demoT=t;}return demoV;};

/* ---------- the sounds: one bowed string, one low tone, nothing else ---------- */
const AE=(()=>{const L=[],put=(t,ins,p,g,trk)=>L.push({t,ins,p,g,trk});
  if(LN.l4)TESTS.forEach((l,k)=>{const low=isSub(l[0]);put(LN.l4.t+TEST0+k*TESTD,low?'low':'bow',low?28:57,low?.8:.5,'t'+k);});
  if(LN.l11)for(let t=LN.l11.t+1.2;t<LN.l19.t-.6;t+=1)put(t,'bow',57,.5,'demo');
  for(const l of LINES){if(l.vf)put(l.t+.2,'v',['fr',l.id],1,'voice');if(l.ve)put(l.t+.6+l.vf,'v',['en',l.id],1,'voice');}
  return L.sort((a,b)=>a.t-b.t);})();
const TRK={};TESTS.forEach((l,k)=>TRK['t'+k]=only(...l));
if(MAINS.length)TRK.voice=only(closest(POOL,0));
const bowEnv=u=>u<0||u>1.5?0:Math.min(1,u/.07)*(u<.85?1-.25*u:.79*Math.pow(1-(u-.85)/.65,2));
const env=(trk,t)=>{let v=0;for(const e of AE)if(e.trk===trk&&e.t<=t&&e.t>t-1.6)v=Math.max(v,bowEnv(t-e.t));return v;};
/* every speaker's level now, worked out once a frame */
let levT=null,levV=NONE;
const levels=t=>{if(t!==levT){const q=TESTS.map((_,k)=>env('t'+k,t)),d=demo(t)?.g,e=d?env('demo',t):0;levV=ALL.map(i=>Math.max(q[GROUP[i]],d?d[i]*e:0));levT=t;}return levV;};
const spkLevel=(i,t)=>levels(t)[i];
