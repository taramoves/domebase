/* draw.js — what the dome shows. draw(t) depends only on film time and the dome.

   Everything lies on the dome: a place is a direction, the picture an equidistant fisheye, zenith in
   the middle and front at the bottom. It is floorplan's drawing seen from inside: black hairlines on
   white, orange for speakers and sound, blue for projectors and picture. Where there are three tracks the
   second is green and the bass purple. */
'use strict';
const PAPER='#fff',INK='#000',ORG='#ff8a3d',BLU='#2f6fed',LIT='#dbe6fd',GRN='#2fa56b',PUR='#8b5fd6',LITO='#ffe3d0',GRID='#c9c9c9',FLOOR='#efefef',GREY='#8a8a8a';
const PI=Math.PI,HP=PI/2,TAU=2*PI;
const canvas=document.getElementById('dome_'),g=canvas.getContext('2d',{alpha:false});
let S2=1024,cam={x:0,y:0,z:0,yaw:0,pitch:0};let cyaw=1,syaw=0,cpit=1,spit=0;
function setCam(o={}){cam={x:0,y:0,z:0,yaw:0,pitch:0,...o};cyaw=Math.cos(cam.yaw);syaw=Math.sin(cam.yaw);cpit=Math.cos(cam.pitch);spit=Math.sin(cam.pitch);}
const dir=(az,el)=>[Math.sin(az)*Math.cos(el),Math.cos(az)*Math.cos(el),Math.sin(el)];
/* world point → [x,y,theta,distance]; theta 1 = horizon */
function pr(p){
  let x=p[0]-cam.x,y=p[1]-cam.y,z=p[2]-cam.z;
  if(cam.yaw){const a=x*cyaw-y*syaw;y=x*syaw+y*cyaw;x=a;}
  if(cam.pitch){const a=y*cpit-z*spit;z=y*spit+z*cpit;y=a;}
  const h=Math.hypot(x,y),r=Math.atan2(h,z)/HP,k=h<1e-9?0:r/h;
  return[S2+x*k*S2,S2+y*k*S2,r,Math.hypot(h,z)];
}
/* a flat sheet standing at (azimuth, elevation) and facing us; u runs right, v up */
function F(az,el,rot=0,s=1,d=1){const c=dir(az,el),X=[Math.cos(az),-Math.sin(az),0],Y=[-Math.sin(az)*Math.sin(el),-Math.cos(az)*Math.sin(el),Math.cos(el)],a=Math.cos(rot)*s,b=Math.sin(rot)*s;
  return(u,v)=>{const p=u*a-v*b,q=u*b+v*a;return[c[0]*d+p*X[0]+q*Y[0],c[1]*d+p*X[1]+q*Y[1],c[2]*d+p*X[2]+q*Y[2]];};}
const azel=p=>{const d=Math.hypot(p[0],p[1],p[2])||1;return[Math.atan2(p[0],p[1]),Math.asin(clamp(p[2]/d,-1,1)),d];};
const mix3=(a,b,u)=>[lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u)];
const px=w=>w*S2/HP;                              // radians → pixels
function trace(P,close){g.beginPath();for(let i=0;i<P.length;i++){const q=pr(P[i]);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);}if(close)g.closePath();}
/* subdivide the outline so that straight edges bow correctly on the dome */
function outline(f,pts,n=8,close=true){const P=[],L=pts.length;for(let i=0;i<L-(close?0:1);i++){const a=pts[i],b=pts[(i+1)%L];for(let j=0;j<n;j++)P.push(f(lerp(a[0],b[0],j/n),lerp(a[1],b[1],j/n)));}if(!close)P.push(f(pts[L-1][0],pts[L-1][1]));return P;}
function fillP(P,col,o={}){
  trace(P,1);if(o.a!==undefined)g.globalAlpha=o.a;g.fillStyle=col;g.fill(o.eo?'evenodd':'nonzero');g.globalAlpha=1;
}
/* a round point at a world place, r in radians; an ellipse is what a circle is on the fisheye */
function dot(p,r,col=INK){const q=pr(p);if(q[2]>1.12)return;const R=r/Math.max(.15,q[3]),th=q[2]*HP,k=th<.01?1:th/Math.sin(th);g.beginPath();g.ellipse(q[0],q[1],px(R),px(R)*k,Math.atan2(q[1]-S2,q[0]-S2),0,TAU);g.fillStyle=col;g.fill();}
const hash=i=>{let t=Math.imul(i+1,0x9E3779B1);t^=t>>>15;t=Math.imul(t,0x85EBCA6B);t^=t>>>13;t=Math.imul(t,0xC2B2AE35);return((t^t>>>16)>>>0)/4294967296;};
const out3=u=>1-Math.pow(1-clamp(u),3);

/* =====================================================================
   LINE — everything is a line in space, in metres around the eye: x right,
   y front, z up. M places the model; with M at rest we stand in its centre
   and the drawn dome lies on the real one. Near lines are thick.
   ===================================================================== */
const D=DEG,R=4,SANS='Arial,Helvetica,"Liberation Sans",sans-serif',HAIR=.010,FINE=.016,LINE_=.026,BOLD=.055;
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub3=(a,b)=>add(a,b,-1),mul=(a,k)=>a.map(v=>v*k),dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=v=>mul(v,1/(Math.hypot(...v)||1));
let M={p:[0,0,0],a:0,y:0,s:1};
const turn=v=>{const c=Math.cos(M.y),s=Math.sin(M.y),x=v[0]*c-v[1]*s,y=v[0]*s+v[1]*c,C=Math.cos(M.a),S=Math.sin(M.a);return[x,y*C-v[2]*S,y*S+v[2]*C];};
const W=v=>add(M.p,turn(v),M.s);
/* k = 1: the model stands in front of us, turned by yaw and seen from phi above; k = 0: we are in it */
function pose(k,o={}){const el=o.el??70*D;M={p:mul(add(mul(dir(0,el),o.dist||6.7),[o.x||0,0,0]),k),a:(el+(o.phi??28*D))*k,y:(o.yaw||0)*k,s:lerp(1,o.s||1,k)};}
const flat=()=>{M={p:[0,0,0],a:0,y:0,s:1};};

/* ---------- lines ---------- */
const s3=(a,b,n=14)=>Array.from({length:n+1},(_,i)=>mix3(a,b,i/n));
function lnW(P,w,col){                                                  // world points, width in metres
  let run=[],wd=[];const out=()=>{                                // even pieces as strokes (quick to draw), each a little thicker or thinner than the last
    let i=0;while(i<run.length-1){let lo=wd[i],hi=lo,j=i+1;for(;j<run.length;j++){const a=Math.min(lo,wd[j]),b=Math.max(hi,wd[j]);if(b>a*1.16&&j>i+1)break;lo=a;hi=b;}
      const e=Math.min(j,run.length-1);g.beginPath();for(let k=i;k<=e;k++){const q=pr(run[k]);k>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);}g.lineWidth=Math.max(.7,px((lo+hi)/2));g.strokeStyle=col;g.lineCap='butt';g.lineJoin='miter';g.miterLimit=3;g.stroke();i=e;}
    run=[];wd=[];};
  for(const p of P){const h=Math.hypot(p[0],p[1]),d=Math.hypot(h,p[2]);if(d<.05||Math.atan2(h,p[2])/HP>1.3){out();continue;}run.push(p);wd.push(clamp(w/d,.0019,.036));}
  out();}
function ln(P,w,col=INK,p=1){if(p<=0)return;const Q=P.map(W);if(p>=1)return lnW(Q,w,col);const x=p*(Q.length-1),i=Math.floor(x);lnW([...Q.slice(0,i+1),mix3(Q[i],Q[Math.min(i+1,Q.length-1)],x-i)],w,col);}
const sg=(a,b,w,col,p,n)=>ln(s3(a,b,n),w,col,p);
/* a line that carries sound shivers */
function string(a,b,w,col,amp,t){const t0=unit(sub3(b,a)),e=unit(cross(t0,Math.abs(t0[2])>.9?[1,0,0]:[0,0,1])),n=40;ln(Array.from({length:n+1},(_,i)=>add(mix3(a,b,i/n),e,Math.sin(i/n*PI)*Math.sin(i/n*PI*9+t*47)*amp*.022)),w,col);}
/* something travelling along a line */
function travel(a,b,w,col,t,o={}){const L=Math.hypot(...sub3(b,a)),v=o.v||3.2,gap=o.gap||1.7,len=o.len||.5;for(let x=((t*v)%gap)-gap;x<L;x+=gap){const q0=Math.max(0,x)/L,q1=Math.min(L,x+len)/L;if(q1>q0)ln(s3(mix3(a,b,q0),mix3(a,b,q1),6),w,col);}}
const face=(P,col,o)=>fillP(P.map(W),col,o);
/* a thin arrow with a sharp head */
function arrow(a,b,p=1,w=.045,col=INK){if(p<=.03)return;const e=mix3(a,b,p),A=W(a),E=W(e),t=unit(sub3(E,A)),s=unit(cross(t,E)),h=Math.min(.42*(w/.045),Math.hypot(...sub3(E,A))*.7);lnW(s3(A,add(E,t,-h*.9)),w,col);fillP([E,add(add(E,t,-h),s,h*.2),add(add(E,t,-h),s,-h*.2)],col);}
/* a box: white with black edges, the hidden sides left out. ax is its right, its inward side and its up */
const stand=az=>[[Math.cos(az),-Math.sin(az),0],[Math.sin(az),Math.cos(az),0],[0,0,1]];
function box3(c,size,ax,o={}){
  const at=(...r)=>add(add(add(c,ax[0],r[0]*size[0]),ax[1],r[1]*size[1]),ax[2],r[2]*size[2]),N=o.n||6;
  for(let k=0;k<3;k++)for(const s of[1,-1]){const q=(u,v)=>{const r=[0,0,0];r[k]=s*.5;r[(k+1)%3]=u*.5;r[(k+2)%3]=v*.5;return at(...r);},m=W(q(0,0));if(dot3(m,sub3(m,W(c)))>=0)continue;
    const P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>q(u,v)),E=P.flatMap((p,i)=>s3(p,P[(i+1)%4],N).slice(0,N));face(E,o.fill||PAPER);ln([...E,E[0]],o.w||LINE_,INK);}
}
const circle3=(c,e1,e2,r,n=40)=>Array.from({length:n+1},(_,i)=>add(add(c,e1,r*Math.cos(i/n*TAU)),e2,r*Math.sin(i/n*TAU)));

/* ---------- lettering: straight rows on a sheet, letter by letter ---------- */
const ADV=new Map();
const fnt=it=>`${it?'':'bold '}100px ${SANS}`;
function advances(s,it){const k=(it?'i':'r')+s;let a=ADV.get(k);if(!a){g.save();g.setTransform(1,0,0,1,0,0);g.font=fnt(it);a=[0];for(let i=1;i<=s.length;i++)a.push(g.measureText(s.slice(0,i)).width);g.restore();ADV.set(k,a);}return a;}
function words(f,s,x0,y0,em,col=INK,o={}){
  const A=advances(s,o.it),k=em/100,w=A[A.length-1],off=o.al==='l'?0:o.al==='r'?-w:-w/2,e=.002;if(o.a<=0)return;
  g.save();g.font=fnt(o.it);g.textAlign='center';g.textBaseline='alphabetic';g.fillStyle=col;if(o.a!==undefined)g.globalAlpha=o.a;
  for(let i=0;i<s.length;i++){if(s[i]===' ')continue;const x=x0+(off+(A[i]+A[i+1])/2)*k,p=pr(f(x,y0)),q=pr(f(x+e,y0)),r=pr(f(x,y0+e)),n=k/e;
    g.setTransform((q[0]-p[0])*n,(q[1]-p[1])*n,-(r[0]-p[0])*n,-(r[1]-p[1])*n,p[0],p[1]);g.fillText(s[i],0,0);}
  g.restore();}
const wide=(s,it,em)=>advances(s,it)[s.length]*em/100;
/* a name beside a thing: French and English, or one word for both; du, dv in radians as seen */
function name(p,fr,en,du=0,dv=0,em=.06,o={}){const c=unit(W(p)),[az,el]=azel(c),X=unit(add([1,0,0],c,-c[0])),Y=cross(X,c),f=M.a>.1?(x,y)=>add(add(c,X,x),Y,y):F(az,el),a=o.a??1;       // outside: level for someone facing the front
  if(a<=0)return;
  const wd=Math.max(wide(fr,0,em),en?wide(en,1,em):0),x=o.al==='l'?du+wd/2:o.al==='r'?du-wd/2:du;
  if(o.ground!==0)fillP(outline(f,[[x-wd/2-.02,dv-(en?em*1.5:em*.35)],[x+wd/2+.02,dv-(en?em*1.5:em*.35)],[x+wd/2+.02,dv+em*.85],[x-wd/2-.02,dv+em*.85]],5),PAPER,{a});
  words(f,fr,du,dv,em,INK,{a,al:o.al});if(en)words(f,en,du,dv-em*1.12,em,INK,{it:1,a,al:o.al});}

/* ---------- the two languages, at the front, on empty paper ---------- */
function wrap(s,it){const n=40;if(s.length<=n)return[s];const w=s.split(' ');let best=null;for(let i=1;i<w.length;i++){const a=w.slice(0,i).join(' '),b=w.slice(i).join(' '),c=Math.max(a.length,b.length)-(/[.:,]$/.test(a)?4:0)+(/^([:;!?%×]|4096)/.test(b)?50:0);if(!best||c<best[0])best=[c,a,b];}return best.slice(1);}
function caption(l,t){
  const u=t-l.t;if(u<0||u>l.d)return;const a=clamp(u/.25)*clamp((l.d-u)/.15),em=.073,lh=.09,f=F(0,22*D),A=l.F??=wrap(l.fr),B=l.E??=wrap(l.en,1),rows=[...A.map(s=>[s,0]),...B.map(s=>[s,1])],h=rows.length*lh+.03;let y=h/2-em*.75;
  const R_=rows.map(([s,it],i)=>{if(i===A.length)y-=.03;const q=[s,it,y];y-=lh;return q;});
  for(const[s,it,y]of R_){const w=wide(s,it,em)/2+.03;fillP(outline(f,[[-w,y-.04],[w,y-.04],[w,y+.072],[-w,y+.072]],6),PAPER);}
  for(const[s,it,y]of R_)words(f,s,0,y,em,INK,{a,it});}

/* =====================================================================
   DRAWINGS — one model, seen from outside or from its centre.
   draw(t) depends only on film time.
   ===================================================================== */
const U=(id,t)=>t-LN[id].t,mv=(u,a,b)=>ease((u-a)/(b-a)),ang=a=>a*D;
const sph=(az,el,r=R)=>mul(dir(az,el),r),onFloor=(az,r,z=0)=>[Math.sin(az)*r,Math.cos(az)*r,z];
/* the dome: ribs and rings, drawn up to p; at(az, el) says where a place of the dome is now. Seen
   from outside it stands on its floor, floorplan's grey with a grid of metres */
function shell(p=1,w=FINE,o={}){if(p<=0)return;const at=o.at||sph,N=16,out=o.at?0:clamp(M.a/(70*D))*clamp(p*2);
  if(out>.3){g.save();g.globalAlpha=clamp((out-.3)/.5);const a=g.globalAlpha;face(Array.from({length:65},(_,i)=>onFloor(i/64*TAU,R)),FLOOR,{a});g.globalAlpha=a;for(let k=-3;k<=3;k++){const h=Math.sqrt(R*R-k*k);sg([k,-h,0],[k,h,0],HAIR,GRID);sg([-h,k,0],[h,k,0],HAIR,GRID);}g.restore();}
  for(let k=0;k<N;k++)ln(Array.from({length:17},(_,i)=>at((k+.5)/N*TAU,Math.min(HP-.0005,i/16*HP))),w,o.col||INK,clamp(p*2.2-k/N*1.2));
  [0,22.5,45,67.5].forEach((e,k)=>ln(Array.from({length:81},(_,i)=>at(i/80*TAU,e*D)),k?w:w*1.8,o.col||INK,clamp(p*2-.5-k*.12)));}

/* ---------- the things in the room ---------- */
/* A thing low on the wall stands on the floor; the rest hang where they are and face the centre. */
const LOWEST=.42,hang=(s,low)=>{const p=sph(s.az*D,s.el*D,R*(s.d||1));if(p[2]<low)p[2]=low;return p;};
const axes=p=>{const az=Math.atan2(p[0],p[1]),n=unit(p);if(p[2]<1.2)return stand(az);const X=[Math.cos(az),-Math.sin(az),0];return[X,n,cross(X,n)];};
const PJ=VENUE.projectors.map((q,i)=>{const p=hang(q,.62+.33*(i===0&&VENUE.projectors.length===3));return{az:q.az*D,p,ax:axes(p),low:p[2]<1.2};});
const SP=SPEAKERS.map((s,i)=>hang(s,isSub(i)?.36:LOWEST)),SAX=SP.map(axes);
/* speakers get smaller as there are more of them: the size that leaves the closest two apart */
const SIZE=(()=>{let m=9;for(let i=0;i<NS;i++)for(let j=0;j<i;j++)m=Math.min(m,Math.hypot(...sub3(SP[i],SP[j])));return NS<=10?clamp(m/1.2,.35,1):clamp(m/.75,.35,.8);})(),SPLIT=NS<=12?6:2;
const PCA=(VENUE.venue.computer??140)*D,PC=onFloor(PCA,R+.15,.34),ONFLOOR=p=>[p[0],p[1],p[2]<1.2?.2:p[2]];
const PN=PJ.length>6?.65:1;
function projector(i){const q=PJ[i],a=mul(q.ax[1],-1);if(q.low)sg([q.p[0],q.p[1],q.p[2]-.2],[q.p[0],q.p[1],0],LINE_);box3(q.p,[.8*PN,.62*PN,.36*PN],q.ax,{fill:LIT});
  const c=add(q.p,a,.32*PN);if(dot3(W(c),sub3(W(c),W(q.p)))<0){const[r,,u]=q.ax;face(circle3(c,r,u,.13*PN),BLU);ln(circle3(c,r,u,.13*PN),LINE_);}}
/* floorplan's mark for a speaker, standing up: its box and its number. A speaker at rest is pale, and full orange is as loud as it gets */
const tint=(a,b,k)=>'#'+[1,3,5].map(i=>Math.round(lerp(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),k)).toString(16).padStart(2,'0')).join('');
const inside=i=>{const[r,n,u]=SAX[i],c=add(SP[i],n,-(isSub(i)?.3:.21)*SIZE-.004);return(x,y)=>W(add(add(c,r,x),u,y));};
function speaker(i,lv=0,c_=ORG){const low=isSub(i),sz=mul(low?[.62,.6,.62]:[.5,.42,.5],SIZE*(1+.18*lv)),m=W(SP[i]);box3(SP[i],sz,SAX[i],{n:SPLIT,w:NS>12?FINE:LINE_,fill:low?tint('#2a2a2a',c_,lv):tint('#ffe3d0',c_,lv)});
  const c=W(add(SP[i],SAX[i][1],-1));if(dot3(m,sub3(c,m))<0)words(inside(i),String(SPEAKERS[i].n),0,-.09*SIZE,.26*SIZE,low&&lv<.4?PAPER:INK,{it:1});}
/* far to near, so the near ones cover the far ones when the dome is seen from outside */
function speakers(t){const l=levels(t),far=ALL.map(i=>[i,Math.hypot(...W(SP[i]))]);if(M.a)far.sort((a,b)=>b[1]-a[1]);for(const[i]of far)speaker(i,l[i],TINT[levM[i]]);}
const computer=()=>{box3(PC,[.5,.8,.68],stand(PCA));};
const devices=t=>{PJ.forEach((_,i)=>projector(i));speakers(t);computer();};
/* sound leaving a speaker: rings that grow along its axis and pass around us */
function wave(i,u,n=7){if(u<0)return;const s=SP[i],low=isSub(i),e=unit(sub3([0,0,1.1],s)),e1=unit(cross(e,Math.abs(e[2])>.95?[1,0,0]:[0,0,1])),e2=cross(e1,e),v=low?3:4.2,N=low?Math.min(4,n):n;
  for(let k=0;k<N;k++){const r=(u-k*(low?.3:.16))*v;if(r<.3||r>4.6)continue;ln(circle3(add(s,e,r),e1,e2,r*(low?.75:.5),64),(low?.1:.05)*(1-.5*r/4.6)*(n<7?.6:1),ORG);}}

/* ---------- light: every thread runs from the lens to the place it lights ---------- */
const NP=PJ.length,SHARE=(()=>{const o=PJ.map((q,i)=>[((q.az+PI)%TAU+TAU)%TAU,i]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),w=TAU/Math.max(1,NP);let x=0,y=0;o.forEach(([a],k)=>{x+=Math.cos(a-k*w);y+=Math.sin(a-k*w);});const at=Math.atan2(y,x);return o.map(([,i],k)=>({i,at:at+k*w,half:w/2}));})();
function lit(s,w,c=LIT){const P=[],a=s.at-s.half,b=a+2*s.half*w,N=Math.max(8,Math.round(40*s.half/(60*D)));for(let k=0;k<=N;k++)P.push(sph(lerp(a,b,k/N),0));for(let k=1;k<=12;k++)P.push(sph(b,k/12*(HP-.001)));for(let k=12;k>=0;k--)P.push(sph(a,k/12*(HP-.001)));face(P,c);ln(P.slice(0,N+1),LINE_);if(NP>1){ln(P.slice(N,N+13),FINE);ln(P.slice(N+13),FINE);}}
function light(s,p){const q=PJ[s.i],L=add(q.p,q.ax[1],-.36*PN),n=Math.max(4,Math.min(19,Math.round(13*s.half/(60*D)))),E=[9,22,36,50,64,78];
  if(p>.12)lit(s,clamp((p-.12)/.8));
  for(let a=0;a<n;a++)for(const e of E)sg(L,sph(s.at+s.half*.95*(2*a/(n-1)-1),e*D),.015,BLU,clamp((p-a/(n-1)*.8)/.16),16);}

/* ---------- the room ---------- */
const lerp3=mix3,SNAME={2:['Centre','Centre'],0:['Gauche','Left'],1:['Droite','Right'],5:['Arrière droite','Back right'],4:['Arrière gauche','Back left'],3:['Caisson de basses','Subwoofer']};
const called=l=>{if(IS51)return SNAME[l[0]];const n=l.map(i=>SPEAKERS[i].n).sort((a,b)=>a-b),s=l.length>1?'s':'',r=runs(n),k=r.includes(',')?'':' '+r,c=k?'':l.length+' ';return isSub(l[0])?[`${c?c+'c':'C'}aisson${s}${k}`,`${c?c+'s':'S'}ubwoofer${s}${k}`]:[`${c?c+'h':'H'}aut-parleur${s}${k}`,`${c?c+'s':'S'}peaker${s}${k}`];};
/* a name in the air with an arrow to its thing, above what is low and below what is high */
function pointer(p,words_,x){const[az,el]=azel(p),front=Math.abs(az)<40*D,d=sph(az,el>55*D?el-30*D:el>14*D?el+24*D:(front?50:44)*D,3.2);arrow(d,lerp3(d,mul(unit(p),3.2),el>14*D?.55:front?.45:.8),out3(x),.05);name(d,words_[0],words_[1],0,el>55*D?-.09:.09,.085);}
function sRoom(t,id,u){
  if(id==='welcome'){const k=1-mv(u,.4,LN.welcome.d);pose(k,{yaw:lerp(-.5,0,1-k),phi:20*D});shell(clamp((u+LEAD)/(LEAD+.8)),FINE);return;}
  flat();
  if(id==='projectors'){const step=Math.min(1.3,4/NP);shell(1,HAIR,{col:GREY});PJ.forEach((q,i)=>{if(u>.2+i*step*.25)projector(i);});
    if(NP<=4)PJ.forEach((q,i)=>{const x=(u-.8-i*step)/.5;if(x>0)pointer(q.p,['Projecteur','Projector'],x);});else if(u>1.6)pointer(PJ[0].p,['Projecteurs','Projectors'],(u-1.6)/.5);return;}
  if(id==='share'){const d=LN.share.d/NP,i=Math.min(NP-1,Math.floor(u/d)),v=u-i*d;shell(1,HAIR,{col:GREY});SHARE.slice(0,i).forEach(s=>lit(s,1));light(SHARE[i],clamp(v/(d*.62)));SHARE.slice(0,i+1).forEach(s=>projector(s.i));return;}
  if(id==='speakers'){shell(1,HAIR,{col:GREY});const v=u-TEST0,k=Math.floor(v/TESTD),T=TESTS.length;
    if(v>=0&&k<T){const l=some(TESTS[k],8);l.forEach(i=>wave(i,v-k*TESTD,l.length>2?3:7));}speakers(t);
    if(v>=-.25&&k<T){const q=Math.max(0,k),l=TESTS[q];pointer(SP[l.length>1?closest(l,170):l[0]],called(l),(v-q*TESTD+.25)/.4);}
    return;}
  shell(1,HAIR,{col:GREY});devices(t);const d=sph(PCA,42*D,3.2);arrow(d,lerp3(d,PC,.78),out3((u-.2)/.6),.06);name(d,'Ordinateur du dôme','Dome computer',0,.09,.085);
}

/* ---------- what is connected to what ---------- */
const V_=VENUE.venue,PLAY=[3.6,-8.2,.34],WORK=[-3.2,-8.8,.34],OUTP={yaw:80*D,x:-2.7,phi:40*D,dist:6.7,el:77*D};
const FED=some(ALL,24);
function routes(p,t,from=PC){PJ.forEach((q,i)=>{const b=ONFLOOR(q.p);sg(PC,b,NP>6?FINE:LINE_,BLU,clamp(p*3-i*.9/NP),20);if(p>=1)travel(PC,b,.09,BLU,t);});FED.forEach((i,k)=>{const b=ONFLOOR(SP[i]);sg(from,b,NS>12?FINE:LINE_,ORG,clamp(p*3-1-k/FED.length),20);if(p>=1)travel(from,b,NS>12?.05:.09,ORG,t+k*.13,{len:.3});});}
/* what travels: the picture, a circle in a square, and the sound, a few strokes, unless it goes another way */
function parcels(a,b,t,o={}){const L=Math.hypot(...sub3(b,a)),d=unit(sub3(b,a)),s=unit(cross(d,[0,0,1])),z=[0,0,1],gap=1.9;for(let x=((t*1.5)%gap);x<L-.5;x+=gap){if(x<.55)continue;const c=add(add(a,d,x),z,0),h=.46,P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>add(add(c,s,u*h),z,v*h));
    face(P,PAPER);ln([...P.flatMap((p,i)=>s3(p,P[(i+1)%4],4).slice(0,4)),P[0]],LINE_);face(circle3(c,s,z,h*.94),LIT);ln(circle3(c,s,z,h*.94),LINE_);
    if(!o.silent)for(let k=0;k<5;k++){const m=add(c,d,.3+k*.11),q=.1+.2*hash(k*3+Math.floor((t*1.5-x)/gap+99));sg(add(m,z,-q),add(m,z,q),.05,ORG,1,2);}}}
const PLAYS=['player','receive','file'],WORKS=['connect','send','file'];
/* a file, with a corner folded over */
function film(c){const s=[1,0,0],z=[0,0,1],q=(x,y)=>add(add(c,s,x),z,y),P=[q(-.34,-.45),q(.34,-.45),q(.34,.22),q(.11,.45),q(-.34,.45)];face(P,PAPER);ln([...P,P[0]],LINE_);ln([q(.34,.22),q(.11,.22),q(.11,.45)],FINE);face(circle3(q(0,-.08),s,z,.22),LIT);ln(circle3(q(0,-.08),s,z,.22),FINE);}
/* the picture in its circle, cut into one part for each projector, and each part on the dome */
const PARTS=['#eef3fe','#c9d9fb','#a9c1f7'];
function sDivide(t,id,u){
  flat();shell(1,HAIR,{col:GREY});const step=Math.min(1.1,3.6/NP),on=i=>(u-.9-i*step)/.8;
  SHARE.forEach((s,i)=>{if(on(i)>0){lit(s,clamp(on(i)),PARTS[i%3]);for(let a=0;a<5;a++)sg(add(PJ[s.i].p,PJ[s.i].ax[1],-.36*PN),sph(s.at+s.half*.9*(a/2-1),30*D),.015,BLU,clamp(on(i)),12);}});
  PJ.forEach((_,i)=>projector(i));rect(QS,0,0,QR*2,QR*2);
  SHARE.forEach((s,i)=>{const a=s.at-s.half,b=s.at+s.half,P=[disc(0,HP),...Array.from({length:33},(_,k)=>disc(lerp(a,b,k/32),0)),disc(0,HP)];face(P,PARTS[i%3]);ln(P,NP>1&&u>.3?LINE_:HAIR);});
}
function sNet(t,id,u){
  const back=id===(LN.connect?'connect':'send'),k=id==='map'?mv(u,0,2.4):back?mv(u,0,1.6):1;pose(k,{...OUTP,yaw:OUTP.yaw+.05*Math.sin(t*.35)});
  const IN=add(PC,[0,-.45,0]),fromPlay=add(PLAY,[0,.5,0]),fromWork=add(WORK,[0,.5,0]),plays=V_.play&&PLAYS.includes(id),works=WORKS.includes(id);
  shell(1,HAIR,{col:GREY});
  routes(id==='map'?clamp((u-1.8)/2.6):1,t,plays&&(id==='player'||(id==='file'&&u>2.8))?PLAY:PC);   // a file's sound leaves from its player
  if(plays&&id!=='player'){const p=id==='receive'?mv(u,.2,1.2):mv(u,2.8,3.8);sg(IN,fromPlay,LINE_,INK,p,20);if(p>=1)parcels(fromPlay,IN,t,{silent:1});}
  if(id==='receive'&&V_.link){const p=mv(u,2.4,3.6);sg(IN,fromWork,.05,INK,p,20);if(p>=1)parcels(fromWork,IN,t+.7);}
  if(works)sg(fromWork,IN,id==='connect'?.085:.05,INK,back?mv(u,1,2):1,20);
  if(id==='connect'&&u>2)travel(fromWork,IN,.15,BLU,t,{gap:2.4,len:.5});if(id==='send'&&u>1.2)parcels(fromWork,IN,t);
  devices(t);
  if(k>.95){const a=clamp((k-.95)*20);V_.map?name(PC,V_.map,0,0,.13,.085,{a}):name(PC,'Ordinateur du dôme','Dome computer',0,.16,.07,{a});
    if(plays){box3(PLAY,[1.1,.8,.68],stand(0));name(PLAY,V_.play,0,0,.12,.085);if(id==='player'&&u>1&&V_.play==='NEST Play'){name(PLAY,'MP4: H.264, HEVC',0,.13,-.0,.052,{al:'l'});name(PLAY,'HAP',0,.13,-.065,.052,{al:'l'});}}
    if(id==='receive'&&u>2.8&&V_.link)name(WORK,V_.link,0,0,-.03,.095);
    if(works){box3(WORK,[1.1,.8,.68],stand(0));name(WORK,'Ordinateur de travail','Working computer',0,-.18,.062);const on=id==='connect'?'Ethernet':id==='send'?V_.link:0;if(on)name(lerp3(WORK,IN,.5),on,0,0,-.13,.085);}
    if(id==='file'){const p=mv(u,.5,2.6);if(p<1)film(add(lerp3(WORK,PLAY,p),[0,-.2,.9+.5*Math.sin(p*PI)]));}}
}

/* ---------- spatial sound ---------- */
/* SH is a sheet above the front; col(x) is a column of it, turned to face us so that its words keep their size */
const TINT=[ORG,GRN,PUR],SH=F(0,62*D,0,3.6,3),col=x=>{const c=unit(SH(x,0)),X=unit(add([1,0,0],c,-c[0])),Y=cross(X,c);return(u,v)=>add(add(mul(c,3),X,u*3.6),Y,v*3.6);},CW=.15,TY=.235,CY=-.03,BOXY=-.29;
const rect=(f,x,y,w,h,fill=PAPER,lw=LINE_)=>{const P=outline(f,[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]],5);face(P,fill);ln([...P,P[0]],lw);};
const seen=id=>LN[id]?lineNow>=LN[id].i:false;let lineNow=-1;
const ground=(f,a,b,c,d)=>fillP(outline(f,[[a,b],[c,b],[c,d],[a,d]],4),PAPER);
/* a track: its waveform runs through the box */
function trackBox(f,m,t,p){const w=.38,h=.14;if(p<=0)return;rect(f,0,TY,w*p,h);const on=demo(t)?.b[m].some(v=>v>0),N=38;
  for(let i=0;i<N;i++){const x=(i+.5)/N-.5;if(Math.abs(x)>p/2)continue;const at=t+(x-.5)*2.4+1.2,k=Math.floor(at*(m===2?7:19)),e=on?env(MOVE[m],t-(.5-x)*2.2):.6*bowEnv((((t-(.5-x)*2.2+m*.4)/(m===2?2:1))%1+1)%1),q=.007+.05*e*(.35+.65*hash(k+500+m*99));ln([f(x*w*.94,TY-q),f(x*w*.94,TY+q)],.014,TINT[m]);}
  if(p>=1){ground(f,-.19,TY+h/2+.012,.19,TY+h/2+.07);words(f,'Piste '+(m+1),-.015,TY+h/2+.025,.05,INK,{al:'r'});words(f,'Track '+(m+1),.015,TY+h/2+.025,.05,INK,{it:1,al:'l'});}}
/* a channel: its number, and how loud it is */
function channelBox(f,n,x,p,lv,hot){if(p<=0)return;const m=trackOf(n)-1,s=CW*p;rect(f,x,CY,s,s,hot?soft(m):PAPER);if(p<1)return;words(f,String(n),x-.018,CY-.03,.09);const y0=CY-.052,h=.104;ln([f(x+.052,y0),f(x+.052,y0+h)],HAIR);if(lv>.004)ln(s3(f(x+.052,y0),f(x+.052,y0+h*Math.min(1,lv)),3),.065,TINT[m]);}
const soft=m=>tint('#ffffff',TINT[m],.3),speakerEnd=i=>SP[i][2]<1.2?add(SP[i],[0,0,.3*SIZE]):add(SP[i],SAX[i][1],-.22*SIZE);
/* a line from a place to a speaker that shivers with what it carries */
const feed=(a,i,m,lv,t,p=1)=>{const b=speakerEnd(i);if(p<1)return sg(a,b,FINE,TINT[m],p);ln(s3(a,b),FINE,TINT[m]);if(lv>.02)string(a,b,.015+.07*lv,TINT[m],lv,t);};
/* tracks, the channels they go to, and the speakers those go to */
function sRoute(t,id,u){
  flat();shell(1,HAIR,{col:GRID});const L_=x=>LN[x]?t-LN[x].t:-9,sp=mv(L_('stereo'),.3,1.3),six=mv(L_('more'),.2,1.2),C=[0,1,2].map(m=>col(lerp(0,(m-1)*.52,six))),X=n=>n%2?-.125*sp:.125,at=(n,y)=>C[trackOf(n)-1](X(n),y);
  const d=demo(t),on=n=>d?.ch.find(c=>c.n===n),lv=n=>on(n)?env(MOVE[trackOf(n)-1],t):0,off=1-mv(L_('algo'),0,1);
  const birth=n=>n===1?mv(L_('track'),1.4,2.1):n===2?sp:mv(L_('more'),.9+n*.35,1.4+n*.35),tied=n=>n===1?mv(L_('track'),2.1,3):n===2?sp:n<5?mv(L_('three2'),.2,1):mv(L_('three3'),.2,1);
  const tracks=m=>m?mv(L_(m===1?'three2':'three3'),0,.5):mv(L_('track'),.2,1),hot=n=>(id==='three1'&&n<3)||(id==='three2'&&n>2&&n<5)||(id==='three3'&&n>4);
  speakers(t);
  const under=n=>at(n,CY-CW/2);
  if(six>0){for(let n=1;n<=6;n++){const i=n>4?BASS[(n-5)%BASS.length]:QUAD[n-1],start=n<3&&seen('pair')&&!seen('more')?0:1;if(i===undefined)continue;
      const p=seen('algo')?off:seen('low')||n<5?(seen('direct')?mv(L_('direct'),.2+n*.5,1.1+n*.5):0):mv(L_('direct'),2.6,3.8);if(p>0&&start)feed(under(n),i,trackOf(n)-1,lv(n),t,p);}
    if(!seen('direct')){const p=1-mv(L_('more'),0,.8);if(p>0)[1,2].forEach(n=>sg(under(n),speakerEnd(QUAD[n-1]),FINE,TINT[0],p));}}
  else if(seen('pair'))[1,2].forEach(n=>feed(under(n),QUAD[n-1],0,lv(n),t,mv(L_('pair'),.2,1.4)));
  if(id==='algo'){const p=mv(u,1.2,2.2),q=mv(u,2.6,4.6);if(q>0)POOL.forEach((i,k)=>sg(SH((k-(POOL.length-1)/2)*.07,BOXY-.06),speakerEnd(i),FINE,INK,q));
    if(p>0)for(let n=1;n<=6;n++)sg(under(n),SH((n-3.5)*.07,BOXY+.06),FINE,TINT[trackOf(n)-1],p);if(p>.3){rect(SH,0,BOXY,.56*p,.12);if(p>=1)words(SH,'Spat',0,BOXY-.025,.08);}}
  for(let n=1;n<=6;n++){const p=tied(n);if(p>0)sg(C[trackOf(n)-1]((six||sp)*(n%2?-.05:.05),TY-.07),at(n,CY+CW/2),LINE_,TINT[trackOf(n)-1],p);}
  for(let m=0;m<3;m++)trackBox(C[m],m,t,tracks(m));
  for(let n=1;n<=6;n++)channelBox(C[trackOf(n)-1],n,X(n),birth(n),lv(n),hot(n));
  const x=X(1)-CW/2-.03,a=mv(L_('track'),2,2.5);if(a>0)ground(C[0],x-.2,CY+.055,x+.01,CY-.07);words(C[0],'Canal',x,CY+.012,.05,INK,{al:'r',a});words(C[0],'Channel',x,CY-.05,.05,INK,{al:'r',it:1,a});
}
/* the virtual space, seen from outside: channels are dots, and where a dot is decides the levels */
const QZ=RING.length?RING.reduce((a,i)=>a+SP[i][2],0)/RING.length:.45,at3=p=>p.up?[0,0,p.up>0?R*.93:-R*.3]:[p.x*R,p.y*R,QZ];
const billboard=p=>{const c=unit(W(p)),X=unit(add([1,0,0],c,-c[0])),Y=cross(X,c);return(x,y)=>add(add(c,X,x),Y,y);};
function source(p,m,e,o={}){const r=.36+.07*e;dot(W(p),r+.035,INK);dot(W(p),r,o.pale?soft(m):TINT[m]);if(o.n)words(billboard(p),String(o.n),0,-.026,.075,INK);}
function haze(p,r,m,e){g.save();for(let k=1;k<=6;k++){const q=pr(W(p)),s=r*k/6;g.globalAlpha=.09+.05*e;g.beginPath();g.ellipse(q[0],q[1],px(s/q[3]),px(s/q[3]),0,0,TAU);g.fillStyle=TINT[m];g.fill();}g.restore();}
function listener(x,y){const c=[x,y,QZ],X=[1,0,0],Y=[0,1,0];face([add(c,X,-.14),add(c,X,.14),add(c,Y,.5)],INK);face(circle3(c,X,Y,.3),PAPER);ln(circle3(c,X,Y,.3),LINE_);}
/* speakers overhead would stand in front of everything, so a dome that has them is seen from further away */
const TALL=MAINS.some(i=>SPEAKERS[i].el>25);
const SINGLE=['amount','kinds','vbap','mbap','ambi'];
function sSpace(t,id,u){
  const out=id==='place'?mv(u,0,1.8):1;pose(out,{phi:46*D,yaw:.06*Math.sin(t*.3),el:TALL?80*D:88*D,s:TALL?1.1:1.45});shell(1,HAIR,{col:GRID});
  if(out<.6)return speakers(t);
  const d=demo(t),L_=x=>t-LN[x].t,e=m=>env(MOVE[m],t),one=SINGLE.includes(id),c=[0,0,QZ],ringed=RING.map(i=>SP[i]);
  if(RING.length&&!one)ln(Array.from({length:97},(_,i)=>[Math.sin(i/96*TAU)*R,Math.cos(i/96*TAU)*R,QZ]),HAIR);
  if(one){sg([-.25,0,QZ],[.25,0,QZ],LINE_);sg([0,-.25,QZ],[0,.25,QZ],LINE_);}
  if(id!=='amount'&&one)ln(Array.from({length:121},(_,i)=>at3(PATH(i/120))),FINE,INK,id==='kinds'?mv(u,.3,2.5):1);
  if(id==='move'||id==='still'){const end=id==='still'?LN.move.d:u;ln(Array.from({length:61},(_,i)=>at3(ROAM(lerp(Math.max(0,end-3.2),end,i/60)))),FINE,TINT[0]);}
  if(d&&one){const q=d.ch[0],p=at3(q);for(const i of id==='ambi'&&NS<=12?MAINS:RING)if(q.g[i]>.03)string(p,SP[i],.02+.17*q.g[i],ORG,e(0)*q.g[i]*1.4,t);
    if(id==='vbap'){arrow(c,lerp3(c,p,.92),1,.07);const far=[Math.sin(q.az)*R*.98,Math.cos(q.az)*R*.98,QZ];sg(p,far,HAIR,INK);}
    if(id==='mbap')for(const i of RING)sg(p,SP[i],HAIR);}
  else if(d&&d.ch[0].blur)haze(at3(d.ch[0]),d.ch[0].blur>1?1.9:.95,0,e(0));
  else if(d&&id==='bass'&&d.ch[0].n===5)haze(c,4.2,2,e(2));
  const seat=id==='seat'?mv(u,1.6,3.6):0,lx=-.56*R*seat,ly=-.2*R*seat;
  if(id==='seat'){const l=levels(t);for(const i of RING){const s=Math.hypot(SP[i][0]-lx,SP[i][1]-ly)/R,q=d.b.reduce((a,b,m)=>Math.hypot(a,b[i]),0);ln(s3([lx,ly,QZ],SP[i],20),clamp(.12*q/(s*s+.12),.012,.4),tint('#ffffff',TINT[d.b[1][i]>d.b[0][i]?1:0],.7));}}
  speakers(t);
  if(['sides','above','bass','move','still','seat','yours'].includes(id))listener(lx,ly);
  if(id==='place'){const p=mv(u,1.6,3.4);HOME.forEach(([a,r],k)=>source(mix3(c,at3(at_(a,r)),p),trackOf(k+1)-1,d?e(trackOf(k+1)-1):0,{n:p>.5?k+1:0}));}
  else if(id==='still'){source(at3(ROAM(LN.move.d)),0,0,{pale:1});d.ch.forEach(q=>source(at3(q),q.m,e(q.m)));}
  else if(d&&!(id==='bass'&&d.ch[0].n===5)&&!d.ch[0].blur)d.ch.forEach(q=>source(at3(q),q.m,e(q.m),{n:one||id==='yours'?q.n:0}));
  if(one&&d)for(const i of RING){const x=d.ch[0].g[i]**2;if(NS>12&&x<.005)continue;const a=SPK[i]/D,f=Math.abs(a)<12;name(SP[i],Math.round(x*100)+' %',0,f||Math.abs(a)>168?0:a<0?-.13:.13,f?-.17:Math.abs(a)>168?.12:-.02,.07,{ground:0,al:f||Math.abs(a)>168?undefined:a<0?'r':'l'});}
}
/* three boxes: the tracks are made in the first, the second carries the channels, the third places them.
   A row is a name; one in bold says what the ones under it run on */
const CHAIN=[['daw','DAW','',['Reaper','Ableton Live','Logic Pro','Pro Tools','Nuendo']],['device','Périphérique virtuel','Virtual device',['*Mac','BlackHole','*Windows','JACK Router, ASIO','*Linux','JACK, PipeWire']],['spat','Son spatial','Spatial audio',['SpatGRIS','Spat Revolution','Spat for Max','Envelop for Live']]];
function sChain(t,id,u){
  flat();shell(1,HAIR,{col:GRID});const y=.2,w=.5,h=.16,X=[-.68,0,.68],C=X.map(col),d=demo(t);
  if(id==='spat'){const p=mv(u,1,2.2),b=d?.b;for(const i of POOL){const a=C[2](0,y-h/2);if(p<1)sg(a,speakerEnd(i),FINE,INK,p);else{ln(s3(a,speakerEnd(i)),HAIR,INK);if(b){const v=levels(t)[i];if(v>.02)string(a,speakerEnd(i),.015+.07*v,TINT[levM[i]],v,t);}}}}
  speakers(t);
  CHAIN.forEach(([k,fr,en,rows],i)=>{if(!seen(k))return;const q=t-LN[k].t,a=clamp((q-.2)/.4),now=k===id;
    if(i){const p=mv(q,0,.8);for(const[m,o]of[[0,.035],[1,0],[2,-.035]]){const s=C[i-1](w/2,y+o),z=C[i](-w/2,y+o);sg(s,z,FINE,TINT[m],p,8);if(p>=1)travel(s,z,.05,TINT[m],t*.35+m*.2,{gap:.4,len:.13});}}
    if(a<=0)return;rect(C[i],0,y,w*lerp(.6,1,a),h,now?LITO:PAPER);if(a<1)return;
    words(C[i],fr,0,y+(en?.012:-.02),.05);if(en)words(C[i],en,0,y-.048,.05,INK,{it:1});
    ground(C[i],-.24,y-h/2-.02,.24,y-h/2-.09-rows.length*.062);
    rows.forEach((r,j)=>{const v=clamp((q-.8-j*.35)/.3),os=r[0]==='*';words(C[i],os?r.slice(1):r,0,y-h/2-.075-j*.062,.05,os?GREY:INK,{a:v,it:1});});});
}

/* ---------- the picture ---------- */
const QR=.37,QS=F(0,61*D,0,3,3),disc=(az,el)=>{const r=QR*(1-el/HP);return QS(Math.sin(az)*r,-Math.cos(az)*r);};
const square=(p,w=LINE_)=>{const h=QR*1.0;[[[-h,-h],[h,-h]],[[h,-h],[h,h]],[[h,h],[-h,h]],[[-h,h],[-h,-h]]].forEach(([a,b],i)=>ln(s3(QS(...a),QS(...b),8),w,INK,clamp(p*4-i)));};
function dims(p){if(p<=0)return;const h=QR,o=h+.055;for(const v of[0,1]){const f=v?(a,b)=>QS(b,a):(a,b)=>QS(a,b);ln(s3(f(-h*p,o),f(h*p,o),8),FINE);for(const s of[-1,1])ln([f(s*h*p,o-.03),f(s*h*p,o+.03)],FINE);}
  words(QS,'4096',0,o+.03,.075,INK,{a:p});words(QS,'4096',o+.03,-.02,.075,INK,{al:'l',a:p});}
/* three things drawn in the circle: what is straight there is bent on the dome */
const inDisc=P=>P.map(([x,y])=>{const r=Math.min(.999,Math.hypot(x,y));return[Math.atan2(x,-y),(1-r)*HP];});
const s2=(a,b,n=24)=>Array.from({length:n+1},(_,i)=>[lerp(a[0],b[0],i/n),lerp(a[1],b[1],i/n)]);
const FIG=[[inDisc(s2([-.93,.3],[.86,.46],40)),INK,1],[inDisc(Array.from({length:61},(_,i)=>[-.5+.24*Math.cos(i/60*TAU),-.2+.24*Math.sin(i/60*TAU)])),ORG,1],[inDisc([...s2([.2,-.15],[.72,-.35]),...s2([.72,-.35],[.4,.2]),...s2([.4,.2],[.2,-.15])]),BLU,1],[inDisc(Array.from({length:81},(_,i)=>{const k=i/80;return[-.75+1.5*k,-.02+.3*Math.sin(k*11)*(1-k*.6)+.1];})),INK,.5]];
function sImage(t,id,u){
  if(id==='format'){const k=1-mv(u,0,1.5);pose(k,{phi:46*D,el:77*D});const w=mv(u,1.6,4.2);if(w<=0)return shell(1,FINE);flat();shell(1,lerp(FINE,HAIR*1.3,w),{at:(a,e)=>mix3(sph(a,e),disc(a,e),w)});if(w>=1){square(mv(u,4.3,5.6));dims(mv(u,5.7,6.5));}return;}
  flat();
  if(id==='centre'){shell(1,HAIR,{at:disc,col:INK});square(1);ln(Array.from({length:81},(_,i)=>disc(i/80*TAU,0)),LINE_);
    for(const[fr,en,el,at]of[['Haut','Top',HP,.4],['Avant','Front',0,LN.centre.d/2]]){const p=clamp((u-at)/.5);if(p<=0)continue;const a=disc(0,el),v=el?0:-QR;sg(a,QS(QR+.07,v),FINE,BLU,p);dot(a,.11*p,BLU);dot(sph(0,el?HP:3*D),.2*p,BLU);
      if(p>=1){words(QS,fr,QR+.1,v+.01,.08,INK,{al:'l'});words(QS,en,QR+.1,v-.075,.08,INK,{al:'l',it:1});if(el)name(sph(0,HP),fr,en,0,.19,.08);}}return;}
  if(id==='draw'){const each=1.35;FIG.forEach(([P,c,w],i)=>{const p=clamp((u-.3-i*each)/(each*.9));ln(P.map(([a,e])=>sph(a,e)),.13*w,c,p);});rect(QS,0,0,QR*2,QR*2);shell(1,HAIR,{at:disc,col:GRID});square(1);ln(Array.from({length:81},(_,i)=>disc(i/80*TAU,0)),LINE_);
    FIG.forEach(([P,c,w],i)=>{const p=clamp((u-.3-i*each)/(each*.9));ln(P.map(([a,e])=>disc(a,e)),.065*w+.01,c,p);});return;}
  sCube(t,id,u);
}
/* a scene of wire blocks around a camera at the origin */
const BLK3=[[-3.6,4,1.6,1.6,5],[4,3.2,1.8,1.8,3.4],[4.8,-.8,1.3,1.3,6.6],[3,-4,2,2,4.2],[-1,-4.6,1.5,1.5,7.2],[-4.6,-2.6,1.8,1.8,3.4],[-5,.9,1.2,1.2,6]],FL=-1.3;
const WIRE=(()=>{const L=[];for(const[x,y,a,b,h]of BLK3){const z0=FL,z1=FL+h,c=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[x+i*a/2,y+j*b/2]);for(let i=0;i<4;i++){const p=c[i],q=c[(i+1)%4];L.push([[...p,z0],[...q,z0]],[[...p,z1],[...q,z1]],[[...p,z0],[...p,z1]]);}}return L.map(([a,b])=>({P:s3(a,b,16),k:1}));})();
const GRIDL=[];for(let i=-3;i<=3;i++){GRIDL.push({P:s3([i*2,-6,FL],[i*2,6,FL],32),k:0},{P:s3([-6,i*2,FL],[6,i*2,FL],32),k:0});}
const CU=2.1,toCube=p=>mul(p,CU/Math.max(Math.abs(p[0]),Math.abs(p[1]),Math.abs(p[2]),.001)),toSph=p=>mul(unit(p),CU*1.2);
const FACES=[[0,1,0],[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]].map(n=>{const a=Math.abs(n[2])?[1,0,0]:[0,0,1];return{n,a,b:cross(n,a)};});
function faceLine(f,h,fn=x=>x){const c=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>add(add(mul(f.n,CU),f.a,i*h),f.b,j*h));return c.flatMap((p,i)=>s3(p,c[(i+1)%4],10).slice(0,10)).concat([c[0]]).map(fn);}
function sCube(t,id,u){
  const all=[...GRIDL,...WIRE],P={phi:24*D,yaw:.45+.1*(t-LN.cube.t),dist:8,el:76*D,s:id==='camera'?.9:lerp(.62,1.15,mv(U('cube',t),5.8,8))};
  if(id==='cube'){pose(1,P);const gone=mv(u,5.6,7.4),op=mv(u,2.2,4.4);
    for(const l of all)ln(l.P.map(p=>gone>0?mix3(p,toCube(p),gone):p),gone>=1?.016:l.k?.028:.014,l.k?INK:GREY,clamp(u/1.3));
    dot(W([0,0,0]),.07,INK);if(op>0)FACES.forEach((f,i)=>{const p=clamp(op*2-i*.18);if(p<=0)return;const h=CU*Math.min(1,p);const Q=faceLine(f,h);if(gone<1)for(const[i1,j1]of[[-1,-1],[1,-1],[1,1],[-1,1]])sg([0,0,0],add(add(mul(f.n,CU),f.a,i1*h),f.b,j1*h),.022,BLU,1,8);ln(Q,.045,BLU);});return;}
  // the cube swells to a ball, we go in, and its upper half, which is now the dome, is laid in the circle
  // a camera with a fisheye of its own goes there without the cube
  const cubed=id!=='camera',a=cubed?mv(u,.2,1.6):mv(u,.6,1.8),k=1-mv(u,1.5,3.3),w=mv(u,3.7,5.3),go=(Q,wd,c,fn)=>{let run=[];const end=()=>{if(run.length>1)lnW(run.map(fn),wd,c);run=[];};for(const p of Q){if(k<=0&&p[2]<0)end();else run.push(p);}end();};
  const pic=(fn,q)=>{for(const l of all)if(l.k||k>0)go(l.P.map(p=>{const c=cubed?toCube(p):p;return a<1?mix3(c,toSph(p),a):toSph(p);}),(k>0?.028:.035)*q,l.k?INK:GREY,fn);if(cubed)FACES.forEach(f=>go(faceLine(f,CU,p=>a<1?mix3(p,toSph(p),a):toSph(p)),.04*q,BLU,fn));};
  pose(k,{...P,s:cubed?1.15:lerp(.62,1.15,a)});pic(W,1);if(!cubed&&k>0)dot(W([0,0,0]),.07,BLU);if(w<=0)return;
  flat();const ds=p=>{const[az,el]=azel(p);return disc(az,Math.max(0,el));};if(w>=1)rect(QS,0,0,QR*2,QR*2);
  pic(p=>mix3(p,ds(p),w),lerp(1,.75,w));ln(Array.from({length:81},(_,i)=>mix3(sph(i/80*TAU,0),disc(i/80*TAU,0),w)),LINE_);if(w>=1)square(1);
}
function sEnd(t,u){const k=1-mv(u,0,2.6);pose(k,OUTP);shell(1-mv(u,3.2,LN.end.d+.8),FINE);if(k>.02)devices(t);}

const SCENE={};
for(const[f,ids]of[[sRoom,'welcome projectors share speakers computer'],[sDivide,'divide'],[sNet,'map player receive connect send file'],[sRoute,'track stereo pair more three1 three2 three3 direct quad low algo'],
  [sSpace,'place amount kinds vbap mbap ambi sides above bass move still seat yours'],[sChain,'daw device spat'],[sImage,'format centre draw cube fisheye camera']])for(const id of ids.split(' '))SCENE[id]=f;
function draw(t){
  const i=lineAt(t),l=LINES[Math.max(0,i)],u=t-l.t;lineNow=i;setCam();
  if(l.id==='end')sEnd(t,u);else SCENE[l.id](t,l.id,u);
  flat();if(i>=0)caption(l,t);
}
