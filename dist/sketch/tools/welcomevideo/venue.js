/* venue.js — which dome the film is about: a template of its own (templates.js), or one kept in this
   browser, put there by floorplan's "save as template" or by opening a dome file here. ?dome= names it,
   a template's key or `my:` and a name; nothing said is the first template. The film needs nothing of
   floorplan's but the file it writes: { app, name, speakers, projectors, venue }.

   A bearing is clockwise from the front seen from above, which is also how far to the right it is for
   someone facing the front. The film never says a dome's name. */
'use strict';
const VENUE=(()=>{
  const BOX='welcomeTemplates1',APP='domebase-dome',fin=v=>typeof v==='number'&&isFinite(v),list=v=>Array.isArray(v)?v:[],norm=a=>((a%360)+360)%360;
  const mine=()=>{try{return JSON.parse(localStorage.getItem(BOX))||{};}catch(e){return{};}};
  const keep=o=>{try{localStorage.setItem(BOX,JSON.stringify(o));return true;}catch(e){return false;}};
  /* a dome from a file, held to what the film can draw; null when it is not one */
  function dome(j){
    if(!j||j.app!==APP)return null;
    const speakers=list(j.speakers).filter(s=>s&&fin(s.az)&&fin(s.el)).slice(0,256).map(s=>({n:Math.round(clampN(s.n,0,256)),az:norm(s.az),el:clampN(s.el,-90,90),d:fin(s.d)?clampN(s.d,0,20):1,sub:s.sub?1:0}));
    const projectors=list(j.projectors).filter(q=>q&&fin(q.az)&&fin(q.el)).slice(0,64).map(q=>({az:norm(q.az),el:clampN(q.el,-90,90)}));
    const v=j.venue||{},venue={};if(fin(v.computer))venue.computer=norm(v.computer);for(const k of['map','play','link'])if(typeof v[k]==='string'&&v[k].trim())venue[k]=v[k].trim().slice(0,40);
    return{name:String(j.name||'dome').slice(0,80),speakers:speakers.sort((a,b)=>a.n-b.n),projectors,venue};}
  function clampN(v,a,b){return Math.min(b,Math.max(a,+v||0));}
  const built=t=>dome({app:APP,name:t.name,speakers:t.speakers.map(([n,az,el,sub,d])=>({n,az,el,sub,d})),projectors:t.projectors.map(([az,el])=>({az,el})),venue:t.venue});

  let at=new URLSearchParams(location.search).get('dome')||'',o=null;
  if(at.startsWith('my:'))o=dome(mine()[at.slice(3)]);
  else{const t=TEMPLATES.find(t=>t.key===at);if(t)o=built(t);}
  if(!o){at=TEMPLATES[0].key;o=built(TEMPLATES[0]);}

  const go=k=>{if(k===TEMPLATES[0].key)location.assign(location.pathname);else location.search='?dome='+encodeURIComponent(k);};
  /* a dome file becomes a template here; says what is wrong, or nothing when it is on its way */
  function take(name,text){
    if(/^\uFEFF?\s*</.test(text))return name+' is a speaker setup: open it in floorplan and save it as a template there';
    let j=null;try{j=JSON.parse(text.replace(/^\uFEFF/,''));}catch(e){}const d=dome(j);if(!d)return name+' is not a dome file from floorplan';
    const all=mine();let n=d.name,k=2;while(all[n]&&JSON.stringify(all[n])!==JSON.stringify(j))n=d.name+' '+k++;
    all[n]=j;if(!keep(all))return'the browser would not keep it';go('my:'+n);return'';}
  function remove(){const all=mine();delete all[at.slice(3)];keep(all);go(TEMPLATES[0].key);}
  /* fill a menu with every dome there is */
  function menu(sel){
    const group=(label,items)=>{if(!items.length)return;const b=document.createElement('optgroup');b.label=label;for(const[v,t]of items){const e=document.createElement('option');e.value=v;e.textContent=t;b.append(e);}sel.append(b);};
    group('templates',TEMPLATES.map(t=>[t.key,t.name]));group('my templates',Object.keys(mine()).sort((a,b)=>a.localeCompare(b)).map(n=>['my:'+n,n]));
    sel.value=at;sel.onchange=()=>go(sel.value);}
  return{...o,mine:at.startsWith('my:'),take,remove,menu};
})();

/* The rings, highest first, as indexes: speakers within 3 degrees of the ring's top one. */
function ringsOf(l,subs){const out=[];let top=0;l.map((_,i)=>i).filter(i=>!!l[i].sub===!!subs).sort((a,b)=>l[b].el-l[a].el||a-b).forEach(i=>{if(!out.length||top-l[i].el>3){out.push([]);top=l[i].el;}out[out.length-1].push(i);});return out;}
/* 1, 2, 3, 7 as "1–3, 7" */
function runs(a){const out=[];for(let i=0,j;i<a.length;i=j+1){j=i;while(a[j+1]===a[j]+1)j++;out.push(j>i?a[i]+'–'+a[j]:''+a[i]);}return out.join(', ');}
