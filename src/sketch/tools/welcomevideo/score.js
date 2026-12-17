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

/* One test sound a speaker, in the order of their numbers; for a dome with more than ten, one a ring, from the bottom. */
const TESTS=(()=>{
  if(NS<=10)return ALL.map(i=>[i]);
  return[...ringsOf(SPEAKERS,0).reverse(),...(SUBS.length?[SUBS]:[])];})();
const TEST0=1.4,TESTD=TESTS.length<=8?2.05:Math.max(.9,16/TESTS.length),GROUP=[];TESTS.forEach((l,k)=>l.forEach(i=>GROUP[i]=k));

/* =====================================================================
   THE SCRIPT — change the words here. [name, French, English, seconds]
   draw.js and the sounds go by the names, so a line can move or go.
   ===================================================================== */
const QUAD=(()=>{const q=[PA,PB];if(POOL.length>=4)for(const a of[-110,110])q.push(closest(POOL.filter(i=>!q.includes(i)),a));return q.filter(i=>i!==undefined);})();  // where channels 1 to 4 go directly
const BASS=SUBS.length?SUBS.slice(0,2):QUAD.slice(0,2);                    // and the bass
const SCRIPT=(()=>{
  const V=VENUE.venue,P=VENUE.projectors.length,M=MAINS.length,B=SUBS.length;
  const FR=['','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix'],EN=['','one','two','three','four','five','six','seven','eight','nine','ten'];
  const fr=n=>FR[n]||n,en=n=>EN[n]||n,s=n=>n>1?'s':'',up=t=>t.charAt(0).toUpperCase()+t.slice(1),and=(l,w)=>l.length<2?''+l:l.slice(0,-1).join(', ')+` ${w} `+l[l.length-1];
  const count=[[M,'haut-parleur','speaker',''],[B,'caisson','subwoofer',' de basses']].filter(q=>q[0]);
  const listFr=count.map(q=>`${fr(q[0])} ${q[1]}${s(q[0])}${q[3]}`).join(' et '),listEn=count.map(q=>`${en(q[0])} ${q[2]}${s(q[0])}`).join(' and ');
  const L=[],say=(ok,...l)=>{if(ok)L.push(l);},part=t=>L.push(['# '+t]);
  part('Le dôme / The dome');
  say(1,'welcome','Bienvenue au dôme.','Welcome to the dome.',5);
  say(P,'projectors',up(`${fr(P)} projecteur${s(P)}.`),up(`${en(P)} projector${s(P)}.`),6);
  say(P,'share',P===3?'Chaque projecteur couvre un tiers du dôme.':P===1?'Il couvre tout le dôme.':'Ensemble, ils couvrent tout le dôme.',
                P===3?'Each projector covers one third of the dome.':P===1?'It covers the whole dome.':'Together, they cover the whole dome.',clamp(P*1.3,10.5,24));
  say(NS,'speakers',IS51?`Son 5.1 : ${listFr}.`:up(listFr)+'.',IS51?`5.1 sound: ${listEn}.`:up(listEn)+'.',Math.max(6,TEST0+TESTS.length*TESTD+.3));
  say(V.computer!=null,'computer','Ordinateur du dôme.','Dome computer.',4);
  say(1,'map',V.map?`Le logiciel ${V.map} envoie l’image et le son vers le dôme.`:'L’ordinateur du dôme envoie l’image et le son vers le dôme.',
              V.map?`${V.map} software routes image and sound to the dome.`:'The dome computer sends image and sound to the dome.',7.5);
  say(V.map&&P>1,'divide',`${V.map} divise l’image entre les projecteurs.`,`${V.map} divides the image between the projectors.`,6);
  say(V.play,'player',`${V.play} lit les fichiers vidéo et envoie leur son vers le dôme.`,`${V.play} plays video files and sends their sound to the dome.`,7);
  say(V.map&&(V.play||V.link),'receive',`${V.map} reçoit ${[V.play&&'l’image de '+V.play,V.link&&'l’image et le son par '+V.link].filter(Boolean).join(', ou ')}.`,
              `${V.map} receives ${[V.play&&'the image from '+V.play,V.link&&'image and sound via '+V.link].filter(Boolean).join(', or ')}.`,8);
  if(M){
    const num=l=>l.map(i=>SPEAKERS[i].n),to=num(QUAD),chs=QUAD.map((_,i)=>i+1),b=num(BASS);
    part('Son spatial / Spatial sound');
    say(1,'track','Chaque piste est envoyée à un canal.','Each track is routed to a channel.',5.5);
    if(M>1){
      say(1,'stereo','Par défaut, ce sont souvent les canaux 1 et 2, en stéréo.','By default, that is often channels 1 and 2, in stereo.',6);
      say(1,'pair','Ces deux canaux sont envoyés à deux haut-parleurs.','Those two channels are routed to two speakers.',7);
      say(1,'more','En son spatial, il peut y avoir plus de deux canaux.','In spatial audio, there can be more than two channels.',6);
      say(1,'three1','La piste 1 peut aller aux canaux 1 et 2,','Track 1 can go to channels 1 and 2,',4);
      say(1,'three2','la piste 2 aux canaux 3 et 4,','track 2 to channels 3 and 4,',4);
      say(1,'three3','et la piste 3, la basse, aux canaux 5 et 6.','and track 3, the bass, to channels 5 and 6.',4.5);
      say(1,'direct','Les canaux peuvent être envoyés directement aux haut-parleurs.','Channels can be routed directly to speakers.',5.5);
      say(1,'quad',`Les canaux ${and(chs,'et')} vont aux haut-parleurs ${and(to,'et')}.`,`Channels ${and(chs,'and')} go to speakers ${and(to,'and')}.`,.6+QUAD.length*1.3+2.6);
      say(1,'low',B?`La basse va au${b.length>1?'x':''} caisson${s(b.length)}.`:`La basse va aux haut-parleurs ${and(b,'et')}.`,
                  B?`The bass goes to the subwoofer${s(b.length)}.`:`The bass goes to speakers ${and(b,'and')}.`,6.5);
      if(RING.length){
        part('Algorithmes / Algorithms');
        say(1,'algo','Ou un algorithme peut répartir les canaux, avec le Spatialisateur (Spat) ou d’autres méthodes.','Or an algorithm can route the channels, with Spat (Spatialisateur) or other methods.',8);
        say(1,'place','Chaque canal est placé dans un espace virtuel.','Each channel is placed in a virtual space.',8);
        say(1,'amount','Sa position détermine combien de son va à chaque haut-parleur.','Its position sets how much of the sound goes to each speaker.',9);
        say(1,'kinds','Il existe plusieurs algorithmes.','There are different algorithms.',4.5);
        say(1,'vbap','Le VBAP utilise les haut-parleurs les plus proches de la direction du son.','VBAP uses the speakers closest to the direction of the sound.',10);
        say(1,'mbap','Le MBAP utilise aussi la distance.','MBAP also uses the distance.',10);
        say(1,'ambi','L’ambisonie utilise tous les haut-parleurs ensemble.','Ambisonics uses all the speakers together.',10);
        part('Pratiques / Practices');
        say(1,'sides','On situe mieux un son sur les côtés que devant ou derrière,','People locate a sound better to the sides than in front or behind,',7.5);
        say(1,'above','et mieux devant ou derrière qu’au-dessus ou en dessous.','and better in front or behind than above or below.',7.5);
        say(1,'bass','On situe mal les basses. Les sons aigus sont plus faciles à situer.','Bass is hard to locate. Higher sounds are easier.',8);
        say(1,'move','Un son qui bouge attire l’attention. Déplacez les éléments importants.','A moving sound gets attention. Move the key elements.',8);
        say(1,'still','Gardez d’autres éléments en place.','Keep other elements in place.',6);
        say(1,'seat','Le son change selon la place. Écoutez depuis plusieurs sièges.','The sound changes with the seat. Listen from different seats.',8.5);
        say(1,'yours','À vous de décider ce qui convient à votre pratique.','It’s up to you to decide what fits your practice.',7.5);
      }
    }
    part('Logiciels / Software');
    say(1,'daw','Créez vos pistes dans un logiciel audio.','Make your tracks in a DAW.',7);
    say(1,'device','Comme sortie, choisissez un périphérique audio virtuel au lieu des haut-parleurs de l’ordinateur.','As the output device, choose a virtual audio device instead of the computer speakers.',9.5);
    say(1,'spat','Un logiciel de son spatial reçoit les canaux et les envoie aux haut-parleurs.','Spatial audio software receives the channels and routes them to the speakers.',9.5);
  }
  part('Image spatiale / Spatial image');
  say(1,'format','Le format du dôme, ou domemaster, est un cercle dans un carré 1:1, idéalement 4096 × 4096.','The dome format, or domemaster, is a circle in a 1:1 square, ideally 4096 × 4096.',9);
  say(1,'centre','Le centre du cercle est le haut du dôme. Le bas du cercle est l’avant.','The centre of the circle is the top of the dome. The bottom of the circle is the front.',8);
  say(1,'draw','Créez une image directement dans le cercle.','Create an image directly in the circle.',7);
  say(1,'cube','Ou placez une caméra 360 dans une scène 3D : six caméras dans six directions.','Or place a 360 camera in a 3D scene: six cameras facing six directions.',9);
  say(1,'fisheye','Convertissez la cubemap en fisheye.','Convert the cubemap to fisheye.',8);
  say(1,'camera','Certaines caméras 3D font le fisheye directement.','Some 3D cameras make the fisheye directly.',7.5);
  part('Envoi / Send');
  const toFr=V.map||'l’ordinateur du dôme',toEn=V.map||'the dome computer';
  say(V.map||V.link,'connect','Connectez l’ordinateur de travail à l’ordinateur du dôme par Ethernet.','Connect the working computer to the dome computer via Ethernet.',7);
  say(1,'send',`Envoyez l’image et le son à ${toFr}${V.link?` dans un seul flux ${V.link}`:''}.`,`Send image and sound ${V.link?`in one ${V.link} stream `:''}to ${toEn}.`,7.5);
  say(V.play,'file',`Ou copiez un fichier vidéo sur l’ordinateur du dôme et ouvrez-le dans ${V.play}.`,`Or copy a video file to the dome computer and open it in ${V.play}.`,8);
  say(1,'end','Nous sommes là pour vous aider. Bonne chance.','We are here to help. Good luck.',6);
  return L;})();

const LEAD=2.5,LINES=[],SCENES=[],LN={};let FILM_END=0;
{let t=LEAD;
 for(const s of SCRIPT){
  if(s.length===1){SCENES.push(['s'+SCENES.length,s[0].slice(2),SCENES.length?t:0]);continue;}
  const[id,fr,en,sec]=s,vf=VOICE.fr[id]?.d||0,ve=VOICE.en[id]?.d||0,d=Math.max(sec,vf+ve?vf+ve+1.2:0);
  const l={id,fr,en,t,d,vf,ve,i:LINES.length};LINES.push(l);LN[id]=l;t+=d;}
 FILM_END=t+1.5;}
const lineAt=t=>{let r=-1;for(const l of LINES)if(t>=l.t)r=l.i;return r;};

/* =====================================================================
   LEVELS — a gain for every speaker, by its place in SPEAKERS.
   ===================================================================== */
const NONE=ALL.map(()=>0),gains=f=>{const g=NONE.slice();f(g);return g;},TURN=Math.PI*2,HALF=Math.SQRT1_2;
const pw=(g,k=1)=>{const s=Math.sqrt(g.reduce((a,x)=>a+x*x,0))||1;return g.map(x=>x/s*k);};
const only=(...a)=>pw(gains(g=>a.forEach(i=>{g[i]=1;})));
function vbap(az){                                                    // vector base amplitude panning: the two neighbours share the direction
  for(let k=0;k<RING.length;k++){const i=RING[k],j=RING[(k+1)%RING.length],a=SPK[i],b=SPK[j],d=Math.sin(b-a),gi=Math.sin(b-az)/d,gj=Math.sin(az-a)/d;
    if(d>0&&gi>=-1e-6&&gj>=-1e-6)return pw(gains(g=>{g[i]=Math.max(0,gi);g[j]=Math.max(0,gj);}));}
  return only(closest(RING,az/DEG));}
function mbap(x,y){const r=Math.hypot(x,y);return pw(gains(g=>{for(const i of RING){const dx=x-Math.sin(SPK[i]),dy=y-Math.cos(SPK[i]);g[i]=1/(dx*dx+dy*dy+.07);}}),1/(1+1.6*Math.max(0,r-1)));}
/* first order, decoded in phase: every speaker has some of it, the ones that face the sound the most */
function ambi(az){const el=RING.length?SPEAKERS[RING[0]].el*DEG:0;return pw(gains(g=>{for(const i of MAINS){const e=SPEAKERS[i].el*DEG;g[i]=1+Math.cos(e)*Math.cos(el)*Math.cos(SPK[i]-az)+Math.sin(e)*Math.sin(el);}}));}

/* Six channels, two for each of three tracks, as a DAW sends them. Where each one is in the virtual
   space: x to the right, y to the front, 1 = the circle of the speakers. */
const MOVE=['m1','m2','m3'],trackOf=n=>Math.ceil(n/2),at_=(az,r)=>({x:Math.sin(az)*r,y:Math.cos(az)*r,az}),HOME=[[-40,.78],[40,.78],[-128,.8],[128,.8],[-90,.42],[90,.42]].map(([a,r])=>[a*DEG,r]);
/* the path the three algorithms share: once round, in close and out again, and back where it began */
const PATH=k=>at_(-40*DEG+TURN*k,.64+.34*Math.cos(k*TURN*2));
const ROAM=u=>at_(-40*DEG+.9*u+.8*Math.sin(u*.9),.72+.2*Math.cos(u*1.3));
const QUAD0=.6,QUADD=1.3;                                         // channels one by one
/* what is sounding: each channel, where it is and its gains; and b, the gains of each track */
function demoAt(t){
  const i=lineAt(t);if(i<0||!MAINS.length)return null;const l=LINES[i],u=t-l.t,k=clamp(u/l.d);
  const ch=(n,p,g)=>({n,m:trackOf(n)-1,...p,g:g.map(v=>v*HALF)}),one=(n,p,g)=>({n,m:trackOf(n)-1,...p,g}),home=(n,p=at_(...HOME[n-1]))=>ch(n,p,mbap(p.x,p.y));
  const out=(...c)=>({ch:c,b:MOVE.map((_,m)=>{const l=c.filter(q=>q.m===m);return l.length?NONE.map((_,i)=>l.reduce((a,q)=>a+q.g[i],0)):NONE;})});
  const straight=(...n)=>out(...n.filter(n=>n<=QUAD.length||n>4).map(n=>ch(n,{},n>4?only(BASS[(n-5)%BASS.length]):only(QUAD[n-1]))));
  switch(l.id){
    case'pair':return u<1.4?null:straight(1,2);
    case'quad':{const q=Math.floor((u-QUAD0)/QUADD);return q<0?null:q<QUAD.length?straight(q+1):straight(1,2,3,4);}
    case'low':return u<3?straight(5,6):straight(1,2,3,4,5,6);
    case'place':return u<2.4?null:out(...[1,2,3,4,5,6].map(n=>home(n)));
    case'amount':{const a=-40*DEG+TURN*smooth(.1,1,k);return out(one(1,at_(a,.98),vbap(a)));}
    case'kinds':{const p=PATH(0);return out(one(1,p,vbap(p.az)));}
    case'vbap':{const p=PATH(smooth(0,1,k));return out(one(1,p,vbap(p.az)));}
    case'mbap':{const p=PATH(smooth(0,1,k));return out(one(1,p,mbap(p.x,p.y)));}
    case'ambi':{const p=PATH(smooth(0,1,k));return out(one(1,p,ambi(p.az)));}
    /* how surely each place is heard, as a blur: none to the sides, some in front and behind, most above and below */
    case'sides':case'above':{const q=Math.min(2,Math.floor(k*3)),p=l.id==='sides'?[{...at_(Math.PI/2,.9),blur:0},{...at_(0,.9),blur:1},{...at_(Math.PI,.9),blur:1}][q]:[{...at_(0,.9),blur:1},{x:0,y:0,az:0,up:1,blur:2},{x:0,y:0,az:0,up:-1,blur:2}][q];
      return out(one(1,p,p.up?only(...RING):vbap(p.az)));}
    case'bass':{const p=at_(60*DEG,.9);return k<.5?out(one(5,{x:0,y:0,az:0},only(...(SUBS.length?BASS:RING)))):out(one(3,p,vbap(p.az)));}
    case'move':{const p=ROAM(u);return out(one(1,p,mbap(p.x,p.y)),home(3),home(4));}
    case'seat':return out(home(1),home(2),home(3),home(4));
    case'still':return out(home(3),home(4),home(5),home(6));
    case'yours':case'spat':{const v=l.id==='yours'?u:u+LN.yours?.d;if(!RING.length)return QUAD.length>1&&u>2?straight(1,2,3,4,5,6):null;if(l.id==='spat'&&u<2)return null;
      const w=.5*v*v/(1+v);return out(...HOME.map(([a,r],i)=>home(i+1,at_(a+(i%2?-1:1)*(.5+.13*i)*w,r+.14*Math.sin(w*(.8+i*.1))))));}
  }
  return null;}
let demoT=null,demoV=null;const demo=t=>{if(t!==demoT){demoV=demoAt(t);demoT=t;}return demoV;};

/* ---------- the sounds: a bowed string, the same one high, and a low tone ---------- */
const AE=(()=>{const L=[],put=(t,ins,p,g,trk)=>L.push({t,ins,p,g,trk}),note=(t,m)=>put(t,m===2?'low':'bow',[57,76,33][m],[.5,.26,.7][m],MOVE[m]);
  /* a beat for every track from one line to the end of another; a track that is nowhere is not heard */
  const beat=(a,b,from=0)=>{if(!LN[a]||!LN[b])return;const end=LN[b].t+LN[b].d-1;for(let t=LN[a].t+from,k=0;t<end;t+=.5,k++){if(k%2===0)note(t,0);else note(t,1);if(k%4===0)note(t,2);}};
  if(LN.speakers)TESTS.forEach((l,k)=>{const low=isSub(l[0]);put(LN.speakers.t+TEST0+k*TESTD,low?'low':'bow',low?28:57,low?.8:.5,'t'+k);});
  if(LN.pair)for(let t=1.4;t<LN.pair.d-1;t+=1)note(LN.pair.t+t,0);
  if(LN.quad){QUAD.forEach((_,q)=>note(LN.quad.t+QUAD0+.03+q*QUADD,q>>1));for(const t of[0,1])for(const m of[0,1])note(LN.quad.t+QUAD0+QUAD.length*QUADD+.05+t+m*.5,m);}
  if(LN.low){note(LN.low.t+.3,2);note(LN.low.t+1.7,2);beat('low','low',3.2);}
  beat('place','yours',2.5);beat('spat','spat',2.1);
  for(const l of LINES){if(l.vf)put(l.t+.2,'v',['fr',l.id],1,'voice');if(l.ve)put(l.t+.6+l.vf,'v',['en',l.id],1,'voice');}
  return L.sort((a,b)=>a.t-b.t);})();
const TRK={},NOTES={};for(const e of AE)(NOTES[e.trk]??=[]).push(e.t);TESTS.forEach((l,k)=>TRK['t'+k]=only(...l));
if(MAINS.length)TRK.voice=only(closest(POOL,0));
const bowEnv=u=>u<0||u>1.5?0:Math.min(1,u/.07)*(u<.85?1-.25*u:.79*Math.pow(1-(u-.85)/.65,2));
const env=(trk,t)=>{let v=0;for(const s of NOTES[trk]||[]){if(s>t)break;if(s>t-1.6)v=Math.max(v,bowEnv(t-s));}return v;};
/* every speaker's level now and the track it has most of, worked out once a frame */
let levT=null,levV=NONE,levM=NONE;
const levels=t=>{if(t!==levT){const q=TESTS.map((_,k)=>env('t'+k,t)),b=demo(t)?.b,e=MOVE.map(m=>b?env(m,t):0);levM=NONE.slice();
  levV=ALL.map(i=>{let v=q[GROUP[i]];if(b)for(let m=0;m<3;m++){const x=Math.min(1,b[m][i]*e[m]);if(x>v){v=x;levM[i]=m;}}return v;});levT=t;}return levV;};
const spkLevel=(i,t)=>levels(t)[i];
