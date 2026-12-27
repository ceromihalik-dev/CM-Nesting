/* Shop preparation only. No machine commands or cutter compensation. */
function machineStart(i){
  const s=sheetInfo(i);
  return work.machine?machineZero(work.machine.origin,s.w,s.h):[0,s.h];
}
function machining(i){
  const paths=[];
  for(const a of result.sheets[i]){
    const add=(points,layer,closed,rank)=>{
      const ring=points.map(([x,y])=>[a.x+x,a.y+y]),tabs=[];
      if(layer==='AUSSEN'&&ring.length>=3){
        const segments=ring.map((p,j)=>{
          const q=ring[(j+1)%ring.length];return {length:Math.sqrt(G.sq(p,q)),point:[(p[0]+q[0])/2,(p[1]+q[1])/2]};
        }).filter(s=>s.length>2*work.tab+toolDiameter()).sort((p,q)=>q.length-p.length);
        for(const z of segments){
          if(tabs.every(t=>G.sq(t,z.point)>(2*work.tab+toolDiameter())**2))tabs.push(z.point);
          if(tabs.length===4)break;
        }
      }
      paths.push({sourceIndex:paths.length,id:a.id,copy:a.copy,...(a.filler?{filler:true}:{}),ring,layer,closed,tabs,rank});
    };
    for(let o of a.s.operations||[])add(o.points,o.operation==='engrave'?'GRAVUR':'TASCHE',o.closed,-2);
    a.s.rings.forEach((r,j)=>{const drill=a.s.drills?.includes(j);add(r,drill?'BOHRUNG':j?'INNEN':'AUSSEN',true,drill?-1:Math.abs(G.signed(r)));});
  }
  // Every ring must be completed before its direct host. Choose the
  // nearest currently available start, in the same frame as the solver.
  const list=result.sheets[i],ordered=paths.filter(o=>o.rank===-2);
  const links=new Map(),nodes=[],ready=new Set();
  let idx=0;
  for(const a of list){
    idx+=a.s.operations.length;
    const rings=a.s.rings.map(()=>({path:paths[idx++],parent:null,children:0}));
    for(let k=1;k<rings.length;k++){rings[k].parent=rings[0];rings[0].children++;}
    links.set(a,rings);nodes.push(...rings);
  }
  for(const a of list){
    const host=G.host(a,list);if(!host)continue;
    const parent=links.get(host.part)[host.index+1];
    links.get(a)[0].parent=parent;parent.children++;
  }
  for(const n of nodes)if(!n.children)ready.add(n);
  const last=ordered.at(-1);
  let point=last?last.ring[last.closed?0:last.ring.length-1]:machineStart(i);
  while(ready.size){
    let best=null,dist=Infinity,seen=0;
    for(const n of ready){
      const d=G.sq(point,n.path.ring[0]);
      if(d<dist){best=n;dist=d;}
      if(++seen>=1024)break;
    }
    ordered.push(best.path);point=best.path.ring[0];ready.delete(best);
    if(best.parent&&!--best.parent.children)ready.add(best.parent);
  }
  if(ordered.length!==paths.length)throw Error('Uneindeutige Konturzuordnung.');
  return ordered;
}
function jobEstimate(){
  const tool=work.tools[work.tool];
  const sheets=result.sheets.map((L,i)=>{
    const info=sheetInfo(i);let cut=0,travel=0,feedLength=0,last=machineStart(i);
    for(const o of machining(i)){
      const r=o.ring;
      travel+=Math.sqrt(G.sq(last,r[0]));
      let n=o.closed?Math.sqrt(G.sq(r.at(-1),r[0])):0;
      for(let j=1;j<r.length;j++)n+=Math.sqrt(G.sq(r[j-1],r[j]));
      last=o.closed?r[0]:r.at(-1);cut+=n;
      feedLength+=n*(['GRAVUR','TASCHE'].includes(o.layer)?1:Math.ceil(info.thickness/tool.pass));
    }
    return {cut,travel,minutes:feedLength/tool.feed+travel/work.rapid,price:info.price};
  });
  const minutes=sheets.reduce((n,s)=>n+s.minutes,0),materialCost=sheets.reduce((n,s)=>n+s.price,0),machineCost=minutes*work.hourly/60;
  return {sheets,minutes,materialCost,machineCost,total:machineCost+materialCost};
}
function inspectTool(p,d){
    const corners=[],small=[];
    for(let [j,r] of p.rings.entries()){
      const b=G.box(r),dir=Math.sign(G.signed(r))*(j?1:-1);
      if(j&&Math.min(b.w,b.h)<d-1e-5){small.push(r);continue;}
      for(let k=0;k<r.length;k++){
        const a=r[(k+r.length-1)%r.length],b=r[k],c=r[(k+1)%r.length];
        const z=dir*((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]));
        if(z<=1e-8)continue;
        const rad=Math.sqrt(G.sq(a,b)*G.sq(b,c)*G.sq(c,a))/(2*z);
        const turn=z/Math.sqrt(G.sq(a,b)*G.sq(b,c));
        if(turn>.45||rad<d*.5-1e-3)corners.push(b);
      }
    }
    return {corners,small};
}
function toolWarnings(){
  const d=toolDiameter(),notices=machineIssues();
  if(cfg.gap<d)notices.push('Der Teileabstand ist kleiner als der Fräserdurchmesser.');
  if(cfg.margin<d)notices.push('Rand kleiner als der Fräserdurchmesser. Freiraum und Aufspannung prüfen.');
  for(let p of parts.filter(p=>active(p)||result?.sheets.some(L=>L.some(a=>a.id===p.id&&a.filler)))){
    const name=code(p.id)+' · '+p.name;
    if(p.depth&&Math.abs(materialFor(p).thickness-p.depth)>.05)notices.push(name+' · STEP-Tiefe weicht von der zugewiesenen Stärke ab.');
    const {corners,small}=inspectTool(p,d);
    if(corners.length)notices.push(name+' · '+corners.length+' mögliche enge Innenecken oder kleine Radien. Freistellung im 2D-Editor prüfen.');
    if(small.length)notices.push(name+' · '+small.length+' Öffnungen kleiner als das Werkzeug.');
  }
  return notices;
}
function cncDialog(){
  const t=work.tools[work.tool],warnings=toolWarnings(),cost=result?.sheets?.length?jobEstimate():null;
  const m=work.machine;
  dialog('CNC-Vorbereitung',`<button id="cncMachines" class="lineItem">${icon('target')}<span>${m?esc(m.name):'Maschinenprofile'}<small>${m?machineSizes(m)+' · Werkstücknullpunkt '+machineOrigins[m.origin]+' · Z '+machineZOrigins[m.zOrigin]:'Arbeitsraum, Nullpunkte, Fräser und Aufspannung'}</small></span><b>${m?'Wechseln':'Einrichten'}</b></button>
  <p>Aktives Werkzeug · <b>${esc(t.name)} · Ø ${fmt(t.d)} mm</b></p>
  ${work.tools.map((v,i)=>`<button class="lineItem" data-toolindex="${i}"><span>${esc(v.name)}<small>Ø ${fmt(v.d)} mm · ${fmt(v.feed)} mm/min · Zustellung ${fmt(v.pass)} mm</small></span><b>${work.tool===i?'Aktiv':'Wählen'}</b>${icon('edit')}</button>`).join('')}
  <div class="grid2">${field('tabWidth','Stegbreite in mm',work.tab)}${field('fastFeed','Eilgang in mm/min',work.rapid)}${field('hourly','Maschinenstunde in €',work.hourly)}</div>
  ${flag('gapGuard','Mindestens Werkzeug-Ø als Teileabstand',work.protect)}
  ${flag('showTabs','Stegvorschläge einblenden',work.showTabs)}
  ${cost?`<h3>Schätzung · alle Platten</h3><p>${fmt(cost.minutes)} min · Material ${fmt(cost.materialCost)} € · Maschine ${fmt(cost.machineCost)} € · Gesamt ${fmt(cost.total)} €</p>`:''}
  <p class="muted">Beispielwerte anpassen. Konturlänge × Zustellungen, Leerfahrten zwischen Startpunkten. Gravuren und Taschen als ein Umlauf. Rüstzeit, Ausräumen und Einstechen fehlen.</p>
  <details><summary>${warnings.length} Prüfhinweise</summary>${warnings.map(t=>'<p>'+esc(t)+'</p>').join('')}</details>
  <p class="muted">Die Prüfung ist geometrisch und unvollständig. Stege, Spannmittel, Werkzeugbahnen und Reihenfolge im CAM kontrollieren. Der Export enthält Nennkonturen ohne Fräserkorrektur.</p>`,
  [['Neues Werkzeug',()=>editTool(-1)],...(cost?[['Schnittfolge',orderDialog]]:[]),['Schließen'],['Anwenden',()=>{
    changeWork(w=>{w.tab=readNum('tabWidth');w.hourly=readNum('hourly');w.rapid=readNum('fastFeed');w.protect=$('gapGuard').checked;w.showTabs=$('showTabs').checked;},false);
  },'primary']]);
  $('cncMachines').onclick=()=>openMachines();
  document.querySelectorAll('[data-toolindex]').forEach(b=>b.onclick=()=>editTool(+b.dataset.toolindex));
}
function editTool(i){
  const t=work.tools[i]||{name:'Neuer Fräser',d:4,feed:1500,pass:2};
  dialog('Fräswerkzeug',field('tName','Name',t.name,'text')+field('tD','Durchmesser in mm',t.d)+field('tFeed','Vorschub in mm/min',t.feed)+field('tPass','Zustellung pro Durchgang in mm',t.pass),
  [['Zurück',cncDialog],...(i>=0&&i!==work.tool?[['Entfernen',()=>{work.tools.splice(i,1);if(work.tool>i)work.tool--;changed=true;cncDialog();}]]:[]),['Speichern und wählen',()=>{
    if(changeWork(w=>{w.tool=i===-1?w.tools.length:i;w.tools[w.tool]={name:$('tName').value.trim(),d:readNum('tD'),feed:readNum('tFeed'),pass:readNum('tPass')};},false))cncDialog();
  },'primary']]);
}
function orderDialog(){
  const ops=machining(sheet);
  dialog('Schnittfolge · Platte '+code(sheet),'<p>Vorschlag mit inneren Konturen vor den umschließenden Konturen. Die Haltestege sind Vorschläge für gerade Kanten.</p>'+ops.map((o,i)=>`<div class="lineItem"><b>${i+1}</b><span>${o.layer} · ${o.filler?'F':''}${code(o.id)}.${code(o.copy)} · ${esc(parts[o.id].name)}<small>${o.tabs.length?o.tabs.length+' Stege · '+fmt(work.tab)+' mm':o.layer==='AUSSEN'?'Haltepunkte manuell planen':''}</small></span></div>`).join(''),[['Zurück',cncDialog],['Schließen']]);
}
