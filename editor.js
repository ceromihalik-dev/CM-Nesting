/* CM Nesting · 2D editor. Geometry is expressed in millimetres, Y grows downward.
   Use immutable paths for history. Only committing writes to the project. */
function openEditor(fileIndex=-1,review=null){
  if(document.getElementById('cadEditor'))return;
  const source=fileIndex>=0?files[fileIndex]:null;
  if(fileIndex>=0&&!source)throw Error('Keine Zeichnung zum Bearbeiten ausgewählt.');
  const baseName=source?source.name.replace(/\.[^.]+$/,''):'Zeichnung '+(files.length+1);
  const geom=G, safe=esc;
  const n=(v,d=4)=>Number(v.toFixed(d));
  const f=(v,d=3)=>v.toLocaleString('de-DE',{maximumFractionDigits:d});
  const plural=(k,one,many)=>k+' '+(k===1?one:many);
  const operations={cut:'Kontur',drill:'Bohrung',pocket:'Tasche',engrave:'Gravur',guide:'Hilfslinie'};
  const shades={cut:'var(--blue)',drill:'var(--green)',pocket:'var(--edPink)',engrave:'var(--edLilac)',guide:'var(--soft)'};
  const titles={
    select:['Auswahl','V','Kurven anklicken oder ziehen. Umschalt ergänzt die Auswahl. Doppelklick wählt auch Innenkonturen.'],
    lasso:['Lasso','L','Auswahl umfahren. Umschalt fügt hinzu. Mit Strg+G gruppieren.'],
    pan:['Hand','H','Ansicht ziehen. Das Mausrad zoomt um den Mauszeiger.'],
    rect:['Rechteck','R','Von Ecke zu Ecke ziehen oder zwei Eckpunkte anklicken. Umschalt ergibt ein Quadrat.'],
    circle:['Kreis','C','Mittelpunkt und Randpunkt anklicken oder vom Mittelpunkt aus ziehen.'],
    drill:['Bohrung','B','Mittelpunkt im Werkstück anklicken. Der Durchmesser steht rechts.'],
    polygon:['Vieleck','P','Mittelpunkt und erste Ecke bestimmen. Rechts die Zahl der Ecken eingeben.'],
    line:['Linienzug','F','Punkte anklicken. Den Anfangspunkt zum Schließen wählen. Eingabe beendet den offenen Zug.'],
    node:['Knoten','K','Kurve auswählen. Punkt ziehen oder die Kante zum Einfügen anklicken. Entf löscht den gewählten Punkt.'],
    measure:['Messen','M','Zwei Punkte anklicken oder dazwischen ziehen. Die Bemaßung bleibt eine Ansichtshilfe.']
  };
  const art={
    rect:'M3 5h18v14H3z',circle:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M11 12h2',
    drill:'M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M12 2v20M2 12h20',
    polygon:'M12 2l9 5v10l-9 5-9-5V7z',line:'M5 17l5-10 8 7M1 17h4v4H1zM9 3h4v4H9zM18 13h4v4h-4z',
    node:'M3 4h5v5H3zM16 15h5v5h-5zM7 9l9 7M14 4h8m-4-4v8',
    measure:'M3 16L16 3l5 5L8 21zM8 11l2 2m1-5 3 3m0-6 2 2',
    redo:'M15 5l6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
    copy:'M3 3h12v4M3 3v12h4M8 8h13v13H8z',
    mirrorX:'M12 2v20M8 6L2 17h6zM16 6l6 11h-6z',
    mirrorY:'M2 12h20M6 8l11-6v6zM6 16l11 6v-6z',
    group:'M3 3h18v18H3zM6 6h7v7H6zM11 13v5h7v-7h-5',
    ungroup:'M2 2h8v8H2zM14 14h8v8h-8zM15 3h6v6m-18 6v6h6',
    split:'M3 4h7v5H3zM14 15h7v5h-7zM14 7l4-4m-8 14-4 4',
    check:'M4 13l5 5L21 5',grid:'M4 4h16v16H4zM4 12h16M12 4v16',
    cross:'M12 2v20M2 12h20M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
    curve:'M4 18V9q0-5 6-5h10M2 17h4v4H2zM18 2h4v4h-4z',
    ruler:'M2 5h20v14H2zM6 5v5m4-5v3m4-3v5m4-5v3'
  };
  const ic=k=>art[k]?`<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${art[k]}"/></svg>`:icon(k==='select'?'pointer':k);
  const btn=(id,label,pic='',flags='')=>`<button type="button" id="ed-${id}" ${flags}>${pic?ic(pic):''}${label}</button>`;
  const ib=(id,pic,title)=>btn(id,'',pic,`title="${title}" aria-label="${title}"`);
  const field=(id,label,val,min='',max='')=>`<label>${label}<input type="number" step="any" id="ed-${id}" value="${n(val,6)}" min="${min}" max="${max}"></label>`;
  const opts=(obj,val)=>Object.entries(obj).map(([v,name])=>`<option value="${safe(v)}" ${v===val?'selected':''}>${safe(name)}</option>`).join('');
  const dialog=document.createElement('dialog');
  dialog.id='cadEditor';
  dialog.setAttribute('aria-label','CAD-Editor');
  dialog.innerHTML=`
    <div class="edHead">
      <h2>${ic('curve')} CAD-Editor</h2><i></i><input id="ed-name" aria-label="Zeichnungsname" maxlength="70" ${source?'readonly':''} value="${safe(baseName)}">
      <span class="edGrow"></span>${ib('undo','undo','Rückgängig · Strg+Z')}${ib('redo','redo','Wiederholen · Strg+Y')}
      <i></i>${btn('cancel','Abbrechen')}${btn('commit','Übernehmen','check','class="primary"')}
    </div>
    <div class="edToolbar">${Object.entries(titles).map(([id,[label,key]])=>
      `${['rect','node'].includes(id)?'<i></i>':''}<button type="button" id="ed-tool-${id}" data-ed-tool="${id}" aria-label="${label}" title="${label} · ${key}">${ic(id)}<span>${label}</span></button>`).join('')}</div>
    <div class="edBody">
      <div class="edViewport">
        <svg id="ed-stage" xmlns="http://www.w3.org/2000/svg" aria-label="CAD-Zeichenfläche" tabindex="0">
          <g id="ed-gridBG"></g><g id="ed-paths"></g><g id="ed-over"></g>
        </svg>
        <div class="edGuide" id="ed-help"></div>
        <div class="edControls">${ib('minus','minus','Verkleinern')}<span id="ed-zoom"></span>${ib('plus','add','Vergrößern')}${ib('fit','fit','Einpassen · Pos1')}</div>
        <div id="ed-alert" role="status" hidden></div>
      </div>
      <div class="edSide">
        <div class="edTabs">${['Geometrie','Ebenen','Reparatur'].map((s,i)=>`<button type="button" id="ed-tab-${i}" data-ed-tab="${i}">${s}</button>`).join('')}</div>
        <div class="scroll" id="ed-form"></div>
        <div class="edSummary" id="ed-summary"></div>
      </div>
    </div>
    <div class="edFoot">
      <label title="Zeichenraster und Schrittweite der Pfeiltasten">${ic('grid')}<span>Raster</span><select id="ed-grid" aria-label="Raster im Editor">${opts({0:'Aus',.1:'0,1 mm',.5:'0,5 mm',1:'1 mm',2:'2 mm',5:'5 mm',10:'10 mm',25:'25 mm',50:'50 mm'},'5')}</select></label>
      <label title="Eckpunkte, Kantenmitten und Mittelpunkte fangen"><input type="checkbox" id="ed-snap" checked>Objektfang</label>
      <label><input type="checkbox" id="ed-dim" checked>Maße</label>
      <span class="edGrow"></span><span id="ed-pos">X → &nbsp; Y ↓ &nbsp; mm</span>
    </div>
    <dialog id="ed-question"><h3 id="ed-questionText"></h3><div id="ed-explain"></div>
    <div class="edRow">${btn('back','Zurück') }${btn('confirm','Fortfahren','','class="primary"')}</div></dialog>`;
  document.body.appendChild(dialog);
  const el=id=>dialog.querySelector('#ed-'+id);
  const stage=el('stage'),form=el('form'),ask=el('question');
  let serial=0,groupID=0,mode='select',tab=0,activeLayer='Kontur',op='cut',tol=source?.tol||.02;
  let unit=1,fitScale=1,ox=0,oy=0,viewReady=false,W=0,H=0;
  let action=null,hover=null,draft=[],measure=null,node=null,repaint=0,noticeTimer=null,space=false;
  const excluded=new Set(source?.excluded||[]);
  let selected=new Set(),shown=[],hidden=new Set(excluded),stack=[],future=[],historyPoint=0,pristine=0;
  const dataOf=p=>({points:p.points,closed:!!p.closed,layer:String(p.layer||'0'),
    operation:Object.hasOwn(operations,p.operation)?p.operation:'cut',
    ...(p.group?{group:String(p.group)}:{}),...(p.circle===true?{circle:true}:{}),
    ...(Array.isArray(p.arcSpans)?{arcSpans:p.arcSpans}:{})});
  const create=p=>({...dataOf(p),id:++serial});
  const fallback=()=>[
    ...source.items.flatMap(p=>p.rings.map(r=>({points:r.map(([x,y])=>[x+p.x,y+p.y]),closed:true,layer:p.layer||p.name}))),
    ...source.open.map(points=>({points,closed:false,layer:'Offen'}))
  ];
  let paths=(source?(source.drawingPaths||fallback()):[]).filter(p=>p.points?.length>1).map(p=>{
    const points=p.points.map(q=>[q[0],q[1]]);
    if(p.closed&&points.length>3&&geom.sq(points[0],points.at(-1))<1e-14)points.pop();
    return create({...p,points,arcSpans:globalThis.Exports?.curveTags?.(p.points)??p.arcSpans});
  });
  if(paths.length)activeLayer=paths.find(p=>!excluded.has(p.layer))?.layer||'Kontur';
  const geometryCache=new WeakMap();
  const sq=geom.sq;
  const makeD=(pts,closed=false)=>pts.length?'M'+pts.map(([x,y])=>n(x,6)+' '+n(y,6)).join('L')+(closed?'Z':''):'';
  function cached(p){
    let info=geometryCache.get(p);
    if(!info){
      info={b:geom.box(p.points),d:makeD(p.points,p.closed),area:p.closed?Math.abs(geom.signed(p.points)):0};
      geometryCache.set(p,info);
    }
    return info;
  }
  const visible=()=>paths.filter(p=>!hidden.has(p.layer));
  const picks=()=>paths.filter(p=>selected.has(p.id));
  const grid=()=>+el('grid').value;
  const bound=list=>{
    if(!list.length)return null;
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for(const p of list){const a=cached(p).b;l=Math.min(l,a.l);r=Math.max(r,a.r);t=Math.min(t,a.t);b=Math.max(b,a.b);}
    return {l,r,t,b,w:r-l,h:b-t,cx:(l+r)/2,cy:(t+b)/2};
  };
  const limits=(list)=>{
    if(list.length>50000)throw Error('Höchstens 50.000 Pfade pro Zeichnung.');
    let count=0;
    for(const p of list){
      count+=p.points.length;
      if(count>500000)throw Error('Mehr als 500.000 Punkte. Bitte die Zeichnung aufteilen.');
      if(p.points.length<(p.closed?3:2)||p.points.some(([x,y])=>!Number.isFinite(x+y)||Math.max(Math.abs(x),Math.abs(y))>1e8))
        throw Error('Zu wenige Punkte oder Koordinaten außerhalb des Arbeitsbereichs.');
    }
  };
  function notice(msg,error=false){
    clearTimeout(noticeTimer);const box=el('alert');
    box.classList.toggle('edError',error);box.hidden=false;box.textContent=msg;
    noticeTimer=setTimeout(()=>box.hidden=true,error?6500:3000);
  }
  function question(title,body,ok,go){
    el('questionText').textContent=title;el('explain').textContent=body;el('confirm').textContent=ok;
    el('confirm').onclick=()=>{ask.close();go();};el('back').onclick=()=>ask.close();
    ask.showModal();
  }
  const num=(id,lo=-1e8,hi=1e8)=>{
    const x=el(id),v=x?.valueAsNumber;
    if(!Number.isFinite(v)||v<lo||v>hi){x?.focus();throw Error(`Wert zwischen ${f(lo,6)} und ${f(hi,6)} eingeben.`);}
    return v;
  };
  const frame=()=>({paths,selected:new Set(selected),key:historyPoint});
  let rev=0;
  function change(newPaths,ids,msg=''){
    limits(newPaths);
    stack.push(frame());future=[];
    let vertices=0;
    for(let i=stack.length-1;i>=0;i--){
      vertices+=stack[i].paths.reduce((sum,p)=>sum+p.points.length,0);
      if((vertices>2000000||stack.length-i>90)&&i<stack.length-1){stack.splice(0,i+1);break;}
    }
    paths=newPaths;selected=new Set(ids);historyPoint=++rev;node=null;draft=[];measure=null;action=null;hover=null;
    refresh();if(msg)notice(msg);
  }
  function history(prev){
    const from=prev?stack:future,to=prev?future:stack;
    if(!from.length)return;
    const saved=from.pop();to.push(frame());paths=saved.paths;selected=saved.selected;
    historyPoint=saved.key;
    for(const p of picks())hidden.delete(p.layer);
    action=null;node=null;draft=[];measure=null;hover=null;refresh();
  }
  const uid=()=>{let id;do{id='Gruppe '+(++groupID);}while(paths.some(p=>p.group===id));return id;};
  const allGroups=ids=>{
    const groups=new Set(paths.filter(p=>ids.has(p.id)&&p.group).map(p=>p.group));
    return new Set(paths.filter(p=>ids.has(p.id)||groups.has(p.group)).map(p=>p.id));
  };
  function choose(ids,plus=false,toggle=false,individual=false){
    const targets=individual?new Set(ids):allGroups(new Set(ids));
    if(!plus)selected.clear();
    const remove=plus&&toggle&&[...targets].every(id=>selected.has(id));
    for(const id of targets)if(remove)selected.delete(id);else selected.add(id);
    for(const p of picks())hidden.delete(p.layer);
    node=null;tab=0;
  }
  function withPick(fn,msg=''){
    if(!selected.size)throw Error('Zuerst mindestens eine Kontur wählen.');
    change(paths.map(p=>selected.has(p.id)?fn(p):p),selected,msg);
  }
  function transform(map,msg=''){
    withPick(p=>({...p,points:p.points.map(map)}),msg);
  }
  const shift=(dx,dy)=>p=>[p[0]+dx,p[1]+dy];
  function rotate(deg){
    const b=bound(picks()),a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    transform(([x,y])=>[b.cx+(x-b.cx)*c-(y-b.cy)*s,b.cy+(x-b.cx)*s+(y-b.cy)*c]);
  }
  function duplicate(){
    const b=bound(picks());if(!b)return;
    const shiftBy=shift(b.w+Math.max(grid(),5),0),copies=[],groups=new Map();
    for(const p of picks()){
      if(p.group&&!groups.has(p.group))groups.set(p.group,uid());
      copies.push(create({...p,points:p.points.map(shiftBy),group:groups.get(p.group)}));
    }
    change(paths.concat(copies),copies.map(p=>p.id));fit();
  }
  function erase(){
    if(!selected.size)return;
    if(node){
      const p=paths.find(p=>p.id===node.id);
      if(p.points.length<=(p.closed?3:2))throw Error('Mindestens '+(p.closed?3:2)+' Punkte müssen erhalten bleiben.');
      replaceVertex(p,p.points.filter((q,i)=>i!==node.j),null);
    }else change(paths.filter(p=>!selected.has(p.id)),[]);
  }
  function replaceVertex(p,pts,j){
    if(pts.some((q,i)=> (i>0||p.closed)&&sq(q,pts[(i+pts.length-1)%pts.length])<1e-14))throw Error('Zwei benachbarte Punkte liegen übereinander.');
    const next={...p,points:pts};
    change(paths.map(a=>a===p?next:a),[p.id]);
    if(j!==null){node={id:p.id,j};refresh();}
  }
  function updateVertex(p,j,v){
    replaceVertex(p,p.points.map((q,i)=>i===j?v:q),j);
  }
  function splitNode(){
    const p=picks()[0],j=node?.j;
    if(j==null)return;
    const a=p.points;
    if(p.closed){
      const q={...p,points:[...a.slice(j),...a.slice(0,j)],closed:false};
      change(paths.map(t=>t===p?q:t),[p.id],'Die Kante vor dem Knoten wurde entfernt.');
    }else{
      if(j===0||j===a.length-1)throw Error('Wähle einen inneren Knoten zum Teilen.');
      const left={...p,points:a.slice(0,j+1)},right=create({...p,points:a.slice(j)});
      change(paths.flatMap(q=>q===p?[left,right]:[q]),[left.id,right.id]);
    }
  }
  function circle(x,y,r,number=0,angle=0){
    // Round up to a multiple of four to preserve the nominal diameters.
    const count=number||Math.max(32,4*Math.ceil(Math.PI/(4*Math.acos(Math.max(-1,1-.01/r)))));
    return Array.from({length:count},(_,i)=>[x+r*Math.cos(angle+2*Math.PI*i/count),y+r*Math.sin(angle+2*Math.PI*i/count)]);
  }
  function add(points,closed,byNumbers=false){
    if(points.length<(closed?3:2))throw Error('Bitte weitere Punkte angeben.');
    if(closed&&Math.abs(geom.signed(points))<1e-6)throw Error('Diese Kontur hat keine nutzbare Fläche.');
    if(!closed&&points.length===2&&sq(points[0],points[1])<1e-12)throw Error('Die Linie hat keine Länge.');
    const p=create({points,closed,operation:mode==='drill'?'drill':op,layer:activeLayer,circle:mode==='circle'||mode==='drill'});
    hidden.delete(activeLayer);
    change([...paths,p],[p.id]);
    if(byNumbers||paths.length===1){fit();}
  }
  function shapeByNumbers(){
    const x=num('x'),y=num('y');
    if(mode==='rect'){
      const w=num('w',.001,1e6),h=num('h',.001,1e6);add([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],true,true);
    }else if(mode==='line')add([[x,y],[num('x2'),num('y2')]],false,true);
    else if(mode==='polygon'){
      const q=num('sides',3,500);
      if(!Number.isInteger(q))throw Error('Die Anzahl der Ecken muss ganzzahlig sein.');
      add(circle(x,y,num('diam',.001,1e6)/2,q,num('angle')*Math.PI/180),true,true);
    }else add(circle(x,y,num('diam',.001,1e6)/2),true,true);
  }
  function finishLine(closed){
    let pts=draft.slice();
    if(pts.length>2&&sq(pts[0],pts.at(-1))<1e-12){closed=true;pts.pop();}
    add(pts,closed);
  }
  function setMode(next){
    draft=[];node=null;action=null;hover=null;measure=null;mode=next;tab=0;
    el('alert').hidden=true;
    if(!['select','lasso','pan','node'].includes(mode))selected.clear();
    if(mode==='node'&&selected.size>1)selected.clear();
    refresh();
  }

  const isCut=p=>p.operation==='cut'||p.operation==='drill';
  function repair(kind){
    let chosen=selected.size?picks():visible();
    if(!chosen.length)throw Error('Keine sichtbare Geometrie.');
    const ids=new Set(chosen.map(p=>p.id)),rest=paths.filter(p=>!ids.has(p.id));
    const key=p=>JSON.stringify([p.layer,p.operation,p.group]);
    let duplicates=0,joined=0;
    if(kind==='clean'||kind==='all'){
      const seen=new Set(),out=[];
      for(const p of chosen){
        const pts=p.points.filter((q,i,a)=>!i||sq(q,a[i-1])>1e-14);
        if(p.closed&&pts.length>1&&sq(pts[0],pts.at(-1))<1e-14)pts.pop();
        if(pts.length<(p.closed?3:2)){duplicates++;continue;}
        const a=pts.map(([x,y])=>n(x,7)+','+n(y,7));
        const norm=v=>{
          if(!p.closed)return v.join(';');
          let j=0;for(let i=1;i<v.length;i++)if(v[i]<v[j])j=i;
          return [...v.slice(j),...v.slice(0,j)].join(';');
        };
        const k=key(p)+p.closed+[norm(a),norm(a.reverse())].sort()[0];
        if(seen.has(k)){duplicates++;continue;}
        seen.add(k);out.push({...p,points:pts});
      }
      chosen=out;
    }
    if(kind==='join'||kind==='all'){
      const groups=new Map(),out=[];
      for(const p of chosen){
        if(p.closed)out.push(p);
        else{const k=key(p);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
      }
      for(const g of groups.values()){
        const {rings,open}=geom.stitch(g,tol);
        for(const {r} of rings){
          const pts=sq(r[0],r.at(-1))<=tol*tol?r.slice(0,-1):r;
          if(pts.length<3)throw Error('Zu kurze Kontur. Toleranz verringern.');
          out.push(create({...g[0],points:pts,closed:true}));
        }
        joined+=g.length-open.length;
        for(const points of open)out.push(create({...g[0],points}));
      }
      chosen=out;
    }
    if(kind==='close')chosen=chosen.map(p=>{
      if(p.closed)return p;
      if(p.points.length<3)throw Error('Zuerst die einzelnen Linien verbinden.');
      return {...p,closed:true,points:sq(p.points[0],p.points.at(-1))<1e-14?p.points.slice(0,-1):p.points};
    });
    if(kind==='explode'){
      const count=chosen.reduce((a,p)=>a+p.points.length-(p.closed?0:1),0);
      if(count+rest.length>50000)throw Error('Zu viele Einzellinien. Auswahl verkleinern.');
      chosen=chosen.flatMap(p=>p.points.slice(0,p.closed?undefined:-1).map((q,i)=>create({...p,closed:false,points:[q,p.points[(i+1)%p.points.length]]})));
    }
    const msg=kind==='explode'?'In Einzellinien zerlegt.':kind==='close'?'Pfade geschlossen.':`Doppelte oder leere Pfade entfernt · ${duplicates} · Offene Pfade reduziert um ${joined}`;
    change(rest.concat(chosen),selected.size?chosen.map(p=>p.id):[],msg);
  }

  // At right-angled internal material corners, remove a tool-sized disc.
  // Interior cut-outs grow, outer outlines shrink. Reject disconnected results.
  function relief(){
    const D=num('cutter',.1,1000),radius=D/2,style=el('reliefType').value;
    const C=window.ClipperLib,S=1e5,toInt=a=>a.map(([x,y])=>({X:Math.round(x*S),Y:Math.round(y*S)}));
    const rings=paths.filter(p=>p.closed&&isCut(p));
    if(!C)throw Error('Geometriebibliothek nicht verfügbar.');
    let count=0;
    const next=paths.map(p=>{
      if(!selected.has(p.id)||!p.closed||!(isCut(p)||p.operation==='pocket'))return p;
      const a=p.points,positive=geom.signed(a)>0;
      const hole=p.operation==='pocket'||rings.filter(q=>q!==p&&cached(q).area>cached(p).area&&geom.inside(a[0],q.points)).length%2===1;
      const discs=[];
      for(let j=0;j<a.length;j++){
        const [x,y]=a[j],prev=a[(j+a.length-1)%a.length],next=a[(j+1)%a.length];
        const l=Math.hypot(prev[0]-x,prev[1]-y),r=Math.hypot(next[0]-x,next[1]-y);
        if(l<D||r<D)continue;
        const u=(prev[0]-x)/l,v=(prev[1]-y)/l,s=(next[0]-x)/r,t=(next[1]-y)/r;
        if(Math.abs(u*s+v*t)>.001||((u*t-v*s<0)===positive)!==hole)continue;
        const [dx,dy]=style==='dog'?[(u+s)*Math.SQRT1_2,(v+t)*Math.SQRT1_2]:style==='first'?[u,v]:[s,t];
        // Circumscribed polygon keeps the actual circular tool inside the relief.
        const m=circle(0,0,radius).length;
        discs.push(toInt(circle(x+dx*radius,y+dy*radius,radius/Math.cos(Math.PI/m),m)));
        if(++count>2000)throw Error('Mehr als 2.000 Ecken. Bitte kleinere Auswahl verwenden.');
      }
      if(!discs.length)return p;
      const clip=new C.Clipper(),out=[];
      clip.AddPath(toInt(positive?a:a.slice().reverse()),C.PolyType.ptSubject,true);
      clip.AddPaths(discs,C.PolyType.ptClip,true);
      if(!clip.Execute(hole?C.ClipType.ctUnion:C.ClipType.ctDifference,out,C.PolyFillType.pftNonZero,C.PolyFillType.pftNonZero)||out.length!==1)
        throw Error('Fräser für diese Kontur zu groß.');
      return {...p,points:out[0].map(q=>[q.X/S,q.Y/S])};
    });
    if(!count)throw Error('Keine rechtwinklige Innenecke mit ausreichend langen Kanten ausgewählt.');
    const test=geom.detect(next.filter(p=>isCut(p)&&p.closed),tol);
    if(test.warnings.length)throw Error('Die resultierenden Konturen berühren oder überschneiden sich. Größe und Abstände prüfen.');
    change(next,selected,`${plural(count,'Freistellung','Freistellungen')} erzeugt · Ø ${f(D)} mm`);
  }
  function offset(){
    const delta=num('offset',-10000,10000),S=1e5,C=window.ClipperLib;
    if(Math.abs(delta)<.00001)throw Error('Der Versatz darf nicht null sein.');
    if(!C)throw Error('Geometriebibliothek nicht verfügbar.');
    const next=paths.map(p=>{
      if(!selected.has(p.id))return p;
      if(!p.closed)throw Error('Zum Versetzen nur geschlossene Konturen wählen.');
      const clip=new C.ClipperOffset(3,.01*S),out=[];
      clip.AddPath(p.points.map(([x,y])=>({X:Math.round(x*S),Y:Math.round(y*S)})),
        C.JoinType.jtMiter,C.EndType.etClosedPolygon);
      clip.Execute(out,delta*S);
      if(out.length!==1)throw Error('Der Versatz würde die Kontur teilen oder entfernen.');
      const points=out[0].map(q=>[q.X/S,q.Y/S]);
      if(Math.sign(geom.signed(points))!==Math.sign(geom.signed(p.points)))points.reverse();
      return {...p,points};
    });
    const analysis=geom.detect(next.filter(p=>isCut(p)&&p.closed&&!excluded.has(p.layer)),tol);
    if(analysis.warnings.length)throw Error('Die resultierenden Konturen berühren oder überschneiden sich.');
    change(next,selected,`Konturversatz ${f(delta,5)} mm`);fit();
  }
  let defaults={x:0,y:0,w:200,h:100,x2:100,y2:0,diam:40,sides:6,angle:0},drillSize=6;
  let cutter=typeof toolDiameter==='function'?+toolDiameter()||6:6,reliefType='dog';
  const isShape=()=>['rect','line','circle','polygon','drill'].includes(mode);
  const row=(...h)=>'<div class="edRow">'+h.join('')+'</div>';
  const note=h=>'<p>'+h+'</p>';
  const section=h=>'<h3>'+h+'</h3>';
  const primary='class="primary"';
  const layerForm=()=>`<label>Ebene<input id="ed-layer" list="ed-layers" maxlength="80" value="${safe(activeLayer)}"></label>
    <datalist id="ed-layers">${[...new Set(paths.map(p=>p.layer))].map(l=>`<option value="${safe(l)}"></option>`).join('')}</datalist>
    <label>Bearbeitung<select id="ed-op">${opts(operations,op)}</select></label>`;
  function showForm(){
    const list=picks(),b=bound(list);
    let html='';
    const layers=new Map();
    for(const p of paths)layers.set(p.layer,(layers.get(p.layer)||0)+1);
    shown=[...layers.keys()];
    if(tab===1){
      html=section('Neue Geometrie')+layerForm()+btn('assign','Der Auswahl zuweisen','layers',b?'':'disabled')+
        note('Innenkonturen und Bohrungen ergeben Ausschnitte. Hilfslinien bleiben im Editor. Ausblenden ändert den Export nicht.')+
        section('Zeichnung')+shown.map((l,i)=>`<div class="edLayer"><input type="checkbox" aria-label="Ebene sichtbar" data-ed-show="${i}" ${hidden.has(l)?'':'checked'}><button type="button" data-ed-layer="${i}" title="${safe(l)} auswählen"><span>${safe(l)}${excluded.has(l)?' (vom Import ausgenommen)':''}</span><b>${layers.get(l)}</b></button></div>`).join('');
    }else if(tab===2){
      html=section(b?`Auswahl · ${plural(list.length,'Pfad','Pfade')}`:'Alle sichtbaren Pfade')+
        field('tol','Verbindungs­toleranz (mm)',tol,.00001,50)+btn('all','Bereinigen und verbinden','auto',primary)+
        note('Gleiche Pfade und doppelte Punkte entfernen. Eindeutige Enden innerhalb derselben Ebene, Bearbeitung und Gruppe verbinden.')+
        row(btn('clean','Bereinigen'),btn('join','Verbinden'))+row(btn('close','Schließen'),btn('explode','Zerlegen'))+
        btn('opens','Offene Pfade auswählen')+
        section('Innenecken freistellen')+row(field('cutter','Fräser-Ø (mm)',cutter,.1,1000),`<label>Freistellung<select id="ed-reliefType">${opts({dog:'Dogbone',first:'T-Bone 1',second:'T-Bone 2'},reliefType)}</select></label>`)+
        btn('relief','Auswahl freistellen','curve',b?'':'disabled')+
        note('Nur rechtwinklige Innenecken. T-Bone 1 folgt der vorherigen Kante, T-Bone 2 der nächsten.')+
        section('Gesamte Zeichnung')+btn('inspect','Konturen prüfen','check')+'<div id="ed-result" role="status"></div>';
    }else if(isShape()||mode==='measure'){
      const center=['drill','circle','polygon'].includes(mode);
      const df=(id,label,min='',max='')=>field(id,label,id==='diam'&&mode==='drill'?drillSize:defaults[id],min,max);
      html=section(titles[mode][0]+' · mm')+row(df('x',center?'Mitte X':'Start X'),df('y',center?'Mitte Y':'Start Y'));
      if(mode==='rect')html+=row(df('w','Breite',.001),df('h','Höhe',.001));
      if(mode==='line'||mode==='measure')html+=row(df('x2','Ende X'),df('y2','Ende Y'));
      if(center)html+=df('diam',mode==='polygon'?'Umkreis-Ø':'Durchmesser',.001);
      if(mode==='polygon')html+=row(df('sides','Ecken',3,500),df('angle','Winkel (°)'));
      html+=btn('draw',mode==='measure'?'Strecke messen':'Zeichnen',mode,primary);
      if(mode==='line')html+=row(btn('end','Zug beenden','','disabled'),btn('loop','Schließen','','disabled'));
      if(mode==='measure'){
        if(measure){
          const [[x,y],[a,c]]=measure;
          html+=section('Messung')+`<strong>${f(Math.hypot(x-a,y-c),5)} mm</strong>`+
            note(`ΔX ${f(a-x)} mm · ΔY ${f(c-y)} mm<br>Winkel ${f(Math.atan2(c-y,a-x)*180/Math.PI)}°`);
        }
      }else if(mode==='drill')html+=note('Die Bohrung auf Ebene „'+safe(activeLayer)+'“ innerhalb einer geschlossenen Werkstückkontur setzen.');
      else html+=section('Ziel')+layerForm();
      html+=note('Y wächst nach unten. Alt umgeht Raster und Objektfang.');
    }else if(node&&b){
      const p=list[0],[x,y]=p.points[node.j];
      html=section(`Punkt ${node.j+1} von ${p.points.length}`)+row(field('vx','X (mm)',x),field('vy','Y (mm)',y))+
        btn('vertex','Punkt setzen','check',primary)+btn('split',p.closed?'Kontur öffnen':'Am Punkt teilen','split')+btn('remove','Punkt löschen','trash');
    }else if(b){
      const groups=new Set(list.map(p=>p.group)),grouped=list.some(p=>p.group);
      const info=list.length===1?`${safe(list[0].layer)} · ${operations[list[0].operation]} · ${list[0].closed?'geschlossen':'offen'}`:
        `${list.filter(p=>p.closed).length} geschlossen · ${list.filter(p=>!p.closed).length} offen`;
      html=section(`${list.length} ausgewählt`)+note(info+(groups.size===1&&grouped?' · gruppiert':''))+
        row(field('left','X (mm)',b.l),field('top','Y (mm)',b.t))+row(field('width','Breite (mm)',b.w),field('height','Höhe (mm)',b.h))+
        btn('resize','Position und Größe setzen','check')+
        row(field('deg','Drehung (°)',90),btn('rotate','Drehen','rotate'))+
        row(btn('mirrorX','Links/rechts','mirrorX'),btn('mirrorY','Oben/unten','mirrorY'))+
        row(btn('dup','Kopieren','copy'),btn('remove','Löschen','trash'))+
        row(btn('group','Gruppieren','',list.length>1?'':'disabled'),btn('ungroup','Auflösen','',grouped?'':'disabled'))+
        note('Position ab linker oberer Ecke. Drehpunkt ist die Mitte der Auswahl. Mit Pfeiltasten um einen Rasterschritt verschieben.')+
        section('Parallelkontur')+
        row(field('offset','Versatz (mm)',1,-10000,10000),btn('applyOffset','Versetzen','inset',list.every(p=>p.closed)?'':'disabled'))+
        note('Positiv vergrößert jede gewählte Kontur, negativ verkleinert sie. Das gilt auch für Ausschnitte. Der Versatz ändert die Zeichnung dauerhaft.');
    }else{
      html=section(paths.length?'Konturen bearbeiten':'Zeichnung beginnen')+
        note(paths.length?'Eine Kontur anklicken oder mit dem Lasso mehrere Konturen umfahren.':'Wähle oben eine Form. Hier kannst du die Maße und die Position in Millimetern eingeben.')+
        (paths.length?btn('selectAll','Alle sichtbaren auswählen','select'):'')+section('Ausschnitte')+
        note('Zeichne eine geschlossene Innenkontur in das Werkstück. Halte Abstand zur Außenkante.')+
        section('Tastenkürzel')+'<dl>'+[['Auswahl','V'],['Ansicht ziehen','Leertaste'],['Einpassen','Pos1'],['Duplizieren','Strg+D'],['Gruppieren','Strg+G'],['Rückgängig','Strg+Z'],['Abbrechen','Esc']].map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')+'</dl>';
    }
    form.innerHTML=html;
    if(b&&el('width')){el('width').disabled=b.w<1e-9;el('height').disabled=b.h<1e-9;}
    if(el('end')){el('end').disabled=draft.length<2;el('loop').disabled=draft.length<3;}
  }


  const screen=([x,y])=>[x*unit+ox,y*unit+oy];
  const mouse=e=>{const r=stage.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  const world=([x,y])=>[(x-ox)/unit,(y-oy)/unit];
  function fit(){
    const b=bound(visible())||{cx:250,cy:150,w:500,h:300};
    const side=Math.max(1,b.w,b.h);
    unit=fitScale=Math.min(Math.max(80,W-160)/Math.max(b.w,side*.02),Math.max(80,H-176)/Math.max(b.h,side*.02));
    ox=W/2-b.cx*unit;oy=H/2-b.cy*unit;viewReady=true;paint();
  }
  function zoom(x,y,ratio){
    const target=Math.min(fitScale*10000,Math.max(fitScale/30,unit*ratio));
    ox=x-(x-ox)*target/unit;oy=y-(y-oy)*target/unit;unit=target;paint();
  }
  function resize(){
    const oldW=W,oldH=H;
    W=stage.clientWidth;H=stage.clientHeight;
    if(!W||!H)return;
    if(!viewReady)return fit();
    ox+=(W-oldW)/2;oy+=(H-oldH)/2;paint();
  }
  function drawGrid(){
    el('zoom').textContent=f(100*unit/fitScale,0)+' %';
    let html='';
    const g=grid();
    if(g){
      let step=g;
      while(step*unit<10)step*=5;
      const s=step*unit,m=5*s,dx=ox%m,dy=oy%m;
      html=`<defs><pattern id="ed-minor" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><path d="M0 ${s}V0H${s}" stroke="var(--grid)" fill="none" stroke-width="2"/></pattern>
        <pattern id="ed-major" x="${dx}" y="${dy}" width="${m}" height="${m}" patternUnits="userSpaceOnUse"><rect width="${m}" height="${m}" fill="url(#ed-minor)"/><path d="M0 ${m}V0H${m}" fill="none" stroke="var(--major)" stroke-width="3"/></pattern></defs>
        <rect width="100%" height="100%" fill="url(#ed-major)"/>`;
      for(let x=dx;x<W-18;x+=m)if(x>15)html+=`<text x="${x+3}" y="${H-9}">${f((x-ox)/unit,1)}</text>`;
      for(let y=dy;y<H-25;y+=m)if(y>15)html+=`<text x="7" y="${y-3}">${f((y-oy)/unit,1)}</text>`;
    }
    el('gridBG').innerHTML=html+`<path d="M0 ${oy}H${W}M${ox} 0V${H}" stroke="var(--measure)" stroke-opacity=".44"/><path d="M${ox} ${oy}h29l-4-3m4 3l-4 3M${ox} ${oy}v29l-3-4m3 4l3-4" stroke="var(--dim)" fill="none"/>`;
  }
  function drawPaths(){
    const items=visible(),move=action?.kind==='move'?action.delta:null;
    const d=p=>action?.kind==='vertex'&&action.p===p?makeD(p.points.map((q,i)=>i===action.j?action.to:q),p.closed):cached(p).d;
    const fill=items.filter(p=>isCut(p)&&p.closed&&(!move||!selected.has(p.id))).map(d).join('');
    let html=`<path d="${fill}" stroke="none" fill="var(--blue)" fill-opacity=".09" fill-rule="evenodd"/>`;
    for(const p of items){
      const on=selected.has(p.id),color=on?'var(--accent)':shades[p.operation];
      const dash=p.operation==='guide'?'2 5':isCut(p)&&!p.closed?'6 4':'none';
      const tr=move&&on?`transform="translate(${move[0]} ${move[1]})"`:'';
      html+=`<path data-ed-id="${p.id}" ${tr} d="${d(p)}" vector-effect="non-scaling-stroke" stroke="${color}" stroke-width="${on?2:1.55}" stroke-dasharray="${dash}" fill="${p.closed&&(on||p.operation==='pocket'||p.operation==='drill')?color:'none'}" fill-opacity=".11"/>`;
    }
    const group=el('paths');
    group.setAttribute('transform',`translate(${ox} ${oy}) scale(${unit})`);group.innerHTML=html;
  }
  function shapePoints(a,b,lock=false){
    const [x,y]=a,[u,v]=b;
    if(mode==='rect'){
      const side=Math.max(Math.abs(u-x),Math.abs(v-y));
      const X=lock?x+Math.sign(u-x||1)*side:u,Y=lock?y+Math.sign(v-y||1)*side:v;
      return [a,[X,y],[X,Y],[x,Y]];
    }
    const d=Math.hypot(u-x,v-y);
    if(!d)return [];
    return circle(x,y,d,mode==='polygon'?defaults.sides:0,mode==='polygon'?Math.atan2(v-y,u-x):0);
  }
  const dot=(q,size=3,on=false)=>{const [x,y]=screen(q);return `<circle cx="${x}" cy="${y}" r="${size}" fill="${on?'var(--accent)':'var(--panel)'}" stroke="var(--accent)" stroke-width="1.5"/>`;};
  const caption=(x,y,text,angle=0)=>`<text class="edLabel" transform="translate(${x} ${y}) rotate(${angle})" text-anchor="middle">${text}</text>`;
  function dims(b,offset=[0,0]){
    const [l,t]=screen(shift(...offset)([b.l,b.t])),[r,u]=screen(shift(...offset)([b.r,b.b]));
    let html='';
    if(b.w>1e-8){
      html+=`<path class="edDim" d="M${l} ${t-6}v-14m0 5H${r}m0-5v14"/>`+caption((l+r)/2,t-21,f(b.w)+' mm');
    }
    if(b.h>1e-8){
      html+=`<path class="edDim" d="M${l-6} ${t}h-14m5 0V${u}m-5 0h14"/>`+caption(l-21,(u+t)/2,f(b.h)+' mm',-90);
    }
    return html;
  }
  const stroke=(pts,close=false)=>`<path class="edPreview" d="${makeD(pts.map(screen),close)}" />`;
  function overlay(){
    let html='';
    const b=bound(picks()),cursor=hover?.point;
    const dimension=el('dim').checked;
    if(b&&!draft.length&&mode!=='node'&&dimension)html+=dims(b,action?.delta);
    if(mode==='node'&&selected.size===1){
      const p=picks()[0];
      p.points.forEach((q,j)=>{
        const on=j===node?.j,target=on&&action?.kind==='vertex'?action.to:q;
        const [x,y]=screen(target);
        if(x>0&&x<W&&y>0&&y<H)html+=dot(target,on?5:3.5,on);
      });
    }
    if(action?.kind==='lasso')html+=stroke(action.pts,true);
    if(action?.kind==='box')html+=stroke(action.pts,true);
    if(draft.length&&cursor&&mode!=='measure'){
      if(mode==='line')html+=stroke([...draft,cursor])+draft.map(q=>dot(q)).join('');
      else{
        const pts=shapePoints(draft[0],cursor,hover.lock);
        if(pts.length){
          html+=stroke(pts,true);
          if(dimension)html+=dims(geom.box(pts));
        }
      }
    }
    if(cursor&&mode==='drill')html+=stroke(circle(...cursor,drillSize/2),true);
    if(mode==='measure'&&(measure||draft.length&&cursor)){
      const [a,c]=measure||[draft[0],cursor],[x,y]=screen(a),[u,v]=screen(c);
      html+=stroke([a,c])+dot(a)+dot(c)+caption((x+u)/2,(y+v)/2-12,f(Math.sqrt(sq(a,c)),4)+' mm');
    }
    if(cursor&&(isShape()||mode==='node'||mode==='measure'||action?.kind==='move')){
      const [x,y]=screen(cursor);
      html+=`<path d="M${x-10} ${y}h20M${x} ${y-10}v20" stroke="var(--dim)"/>`;
      if(hover.locked)html+=`<rect x="${x-5}" y="${y-5}" width="10" height="10" fill="none" stroke="var(--green)" stroke-width="2"/>`;
    }
    el('over').innerHTML=html;
    if(cursor)el('pos').textContent=`X ${f(cursor[0],3)}   Y ${f(cursor[1],3)} mm`+(hover.locked?' · '+hover.locked:'');
  }
  let fullPaint=true;
  function paint(full=true){
    if(full)fullPaint=true;
    if(repaint)return;
    repaint=requestAnimationFrame(()=>{
      repaint=0;
      if(fullPaint){drawGrid();drawPaths();fullPaint=false;}
      overlay();
    });
  }
  function refresh(){
    for(const key of Object.keys(titles)){
      const btn=el('tool-'+key);btn.classList.toggle('on',key===mode);btn.setAttribute('aria-pressed',String(key===mode));
    }
    for(let i=0;i<3;i++)el('tab-'+i).classList.toggle('on',i===tab);
    el('undo').disabled=!stack.length;el('redo').disabled=!future.length;
    el('commit').disabled=!paths.length;
    el('help').textContent=titles[mode][2];
    el('summary').textContent=`${plural(paths.length,'Pfad','Pfade')} · ${paths.filter(p=>!p.closed).length} offen · ${selected.size} gewählt`;
    stage.classList.toggle('edPan',mode==='pan'||space);stage.classList.toggle('edPointer',mode==='select');
    showForm();paint();
    // Buttons may disappear or become disabled during a redraw. Restore focus
    // inside the modal so editing shortcuts cannot reach the nesting board.
    if(dialog.open&&!ask.open&&!dialog.contains(document.activeElement))stage.focus({preventScroll:true});
  }
  function hit(q,edgeOnly=false){
    let best=null,area=Infinity,r=7/unit,d=r*r;
    for(const p of visible()){
      const {b,area:a}=cached(p),pts=p.points;
      if(q[0]<b.l-r||q[0]>b.r+r||q[1]<b.t-r||q[1]>b.b+r)continue;
      if(!edgeOnly&&d===r*r&&p.closed&&a<area&&geom.inside(q,pts)){area=a;best={p,j:-1};}
      for(let j=0;j<pts.length-(p.closed?0:1);j++){
        const dist=geom.pointSeg(...q,...pts[j],...pts[(j+1)%pts.length]);
        if(dist<d){best={p,j};d=dist;}
      }
    }
    return best;
  }
  function snap(point,alt=false,moving=false,lock=false){
    let best=null,d=(8/unit)**2,locked='';
    const test=(q,key)=>{const dist=sq(point,q);if(dist<d){best=q;d=dist;locked=key;}};
    if(!alt&&el('snap').checked){
      for(const p of visible()){
        if(moving&&selected.has(p.id))continue;
        const {b}=cached(p),r=8/unit;
        if(point[0]<b.l-r||point[0]>b.r+r||point[1]<b.t-r||point[1]>b.b+r)continue;
        if(p.closed)test([(b.l+b.r)/2,(b.t+b.b)/2],'Mitte');
        const pts=p.points;
        for(let i=0;i<pts.length;i++){
          const a=pts[i],c=pts[(i+1)%pts.length];
          if(action?.kind!=='vertex'||p!==action.p||i!==action.j)test(a,'Punkt');
          if(i+1<pts.length||p.closed)test([(a[0]+c[0])/2,(a[1]+c[1])/2],'Halbpunkt');
        }
      }
      if(mode==='line'&&draft.length>2)test(draft[0],'Anfang');
    }
    const g=grid();
    if(!best&&!alt&&g)best=point.map(x=>Math.round(x/g)*g);
    return {point:best||point,locked,lock};
  }
  function measureLine(a,b){
    measure=[a,b];draft=[];
    [defaults.x,defaults.y]=a;[defaults.x2,defaults.y2]=b;
    refresh();
  }
  function endShape(q,lock){
    if(mode==='measure')measureLine(draft[0],q);
    else add(shapePoints(draft[0],q,lock),true);
  }
  const guarded=fn=>{try{fn();}catch(e){action=null;notice(e.message||String(e),true);paint();}};
  const boxPts=([x,y],[a,b])=>[[x,y],[a,y],[a,b],[x,b]];
  function down(e){
    if(e.button===2){draft=[];action=null;refresh();return;}
    const pixel=mouse(e),q=world(pixel);
    if(e.button===1||space||mode==='pan'){
      action={kind:'pan',origin:[ox,oy],pixel};return;
    }
    hover=snap(q,e.altKey,false,e.shiftKey);
    const pt=hover.point;
    if(mode==='select'||mode==='lasso'){
      const found=mode==='select'?hit(q):null;
      if(found){
        const p=found.p;
        if(e.detail===2&&p.closed){
          const inside=visible().filter(t=>t===p||t.points.every(v=>geom.inside(v,p.points)));
          choose(inside.map(t=>t.id),e.shiftKey);refresh();return;
        }
        if(!selected.has(p.id)||e.shiftKey||e.altKey)choose([p.id],e.shiftKey,true,e.altKey);
        if(selected.has(p.id))action={kind:'move',q,pixel,anchor:hover.locked?pt:q,delta:[0,0]};
        refresh();
      }else{
        if(!e.shiftKey)selected.clear();
        action={kind:mode==='lasso'?'lasso':'box',pts:[q],q,pixel,plus:e.shiftKey};
        node=null;refresh();
      }
    }else if(mode==='node'){
      const found=hit(q,true);
      if(!found){choose([]);refresh();return;}
      const {p,j}=found,pts=p.points;
      let i=pts.findIndex(v=>sq(q,v)<(7/unit)**2);
      choose([p.id],false,false,true);
      if(i<0){
        const u=pts[j],v=pts[(j+1)%pts.length];
        const k=Math.max(0,Math.min(1,((pt[0]-u[0])*(v[0]-u[0])+(pt[1]-u[1])*(v[1]-u[1]))/(sq(u,v)||1)));
        const point=[u[0]+k*(v[0]-u[0]),u[1]+k*(v[1]-u[1])];
        i=j+1;replaceVertex(p,[...pts.slice(0,i),point,...pts.slice(i)],i);
      }else{
        node={id:p.id,j:i};
        action={kind:'vertex',p,j:i,to:pts[i],pixel};refresh();
      }
    }else if(mode==='drill'){
      add(circle(...pt,drillSize/2),true);
    }else if(mode==='line'){
      if(draft.length>=3&&sq(draft[0],pt)<(6/unit)**2)finishLine(true);
      else if(e.detail===2&&draft.length>=2)finishLine(false);
      else if(!draft.length||sq(draft.at(-1),pt)>1e-12){draft.push(pt);refresh();}
    }else if(!draft.length){
      draft=[pt];measure=null;action={kind:'shape',pixel};paint(false);
    }else endShape(pt,e.shiftKey);
  }
  function move(e){
    const pixel=mouse(e),q=world(pixel);
    const a=action;
    if(a?.kind==='pan'){
      ox=a.origin[0]+pixel[0]-a.pixel[0];oy=a.origin[1]+pixel[1]-a.pixel[1];paint();return;
    }
    if(a&&sq(a.pixel,pixel)>=9)a.moved=true;
    const target=a?.kind==='move'?shift(q[0]-a.q[0],q[1]-a.q[1])(a.anchor):q;
    hover=snap(target,e.altKey,a?.kind==='move',e.shiftKey);
    if(a?.moved){
      if(a.kind==='move'){
        a.delta=target.map((v,i)=>{
          const g=grid(),d=v-a.anchor[i];
          if(hover.locked)return hover.point[i]-a.anchor[i];
          return !e.altKey&&g?Math.round(d/g)*g:d;
        });
      }
      if(a.kind==='vertex')a.to=hover.point;
      if(a.kind==='lasso'&&sq(a.pts.at(-1),q)>(1.2/unit)**2)a.pts.push(q);
      if(a.kind==='box')a.pts=boxPts(a.q,q);
    }
    paint(a?.kind==='move'||a?.kind==='vertex');
  }
  function up(e){
    if(!action)return;
    move(e);const a=action;action=null;
    if(!a.moved){paint();return;}
    if(a.kind==='move'&&a.delta.some(x=>x))transform(shift(...a.delta));
    else if(a.kind==='vertex')updateVertex(a.p,a.j,a.to);
    else if(a.kind==='shape')endShape(hover.point,e.shiftKey);
    else if((a.kind==='box'||a.kind==='lasso')&&a.pts.length>2){
      const contains=geom.lasso(a.pts);
      choose(visible().filter(p=>contains({x:0,y:0,rings:[p.points]})).map(p=>p.id),a.plus);
      refresh();
    }
    paint();
  }


  function cancel(){
    if(historyPoint!==pristine||draft.length||el('name').value.trim()!==baseName){
      question('Änderungen verwerfen?','Deine Bearbeitung im CAD-Editor geht verloren. Die Zeichnung im Projekt bleibt unverändert.','Verwerfen',()=>dialog.close());
    }else dialog.close();
  }
  function inspect(){
    const active=paths.filter(p=>!excluded.has(p.layer));
    const analysis=geom.detect(active.filter(isCut),source?.tol||.02,!!source?.ignoreFrame);
    if(typeof attachOperations==='function')attachOperations(analysis.parts,active,analysis.warnings);
    return analysis;
  }
  function commit(){
    const name=el('name').value.trim();
    if(!name){el('name').focus();throw Error('Bitte einen Zeichnungsnamen angeben.');}
    if(draft.length)throw Error('Zeichenvorgang beenden oder mit Esc abbrechen.');
    limits(paths);
    const analysis=inspect();
    const store=()=>guarded(()=>{
      commitDrawing(fileIndex,paths.map(dataOf),name);
      dialog.close();
    });
    if(analysis.warnings.length)question('Zeichnung prüfen',analysis.warnings.join(' '),'Trotzdem übernehmen',store);
    else store();
  }
  function resizePick(){
    const b=bound(picks());
    const w=b.w<1e-9?0:num('width',.000001),h=b.h<1e-9?0:num('height',.000001);
    const left=num('left'),top=num('top');
    // Keep full precision in untouched fields when an imported point is fractional.
    const ratio=(v,c)=>!v||v===n(c,6)?1:v/c;
    const x=left===n(b.l,6)?b.l:left,y=top===n(b.t,6)?b.t:top;
    transform(([a,c])=>[x+(a-b.l)*ratio(w,b.w),y+(c-b.t)*ratio(h,b.h)]);
    fit();
  }
  function assign(){
    hidden.delete(activeLayer);
    withPick(p=>({...p,layer:activeLayer,operation:op}),'Ebene und Bearbeitung zugewiesen.');
  }
  function group(){
    if(selected.size<=1)throw Error('Mehrere Pfade zum Gruppieren auswählen.');
    const group=uid();
    withPick(p=>({...p,group}),'Gruppiert. Alt + Klick wählt einen einzelnen Pfad.');
  }
  function selectAll(){
    mode='select';choose(visible().map(p=>p.id));draft=[];refresh();
  }
  function click(target){
    if(target.dataset.edTool){setMode(target.dataset.edTool);form.scrollTop=0;return;}
    if(target.dataset.edTab!=null){tab=+target.dataset.edTab;form.scrollTop=0;refresh();return;}
    if(target.dataset.edLayer!=null){
      const layer=shown[+target.dataset.edLayer];
      mode='select';draft=[];choose(paths.filter(p=>p.layer===layer).map(p=>p.id),false,false,true);
      activeLayer=layer;refresh();return;
    }
    const id=target.id.slice(3),b=bound(picks());
    switch(id){
      case 'commit':commit();break;
      case 'cancel':cancel();break;
      case 'undo':history(true);break;
      case 'redo':history(false);break;
      case 'selectAll':selectAll();break;
      case 'fit':fit();break;
      case 'plus':zoom(W/2,H/2,1.3);break;
      case 'minus':zoom(W/2,H/2,1/1.3);break;
      case 'resize':resizePick();break;
      case 'applyOffset':offset();break;
      case 'rotate':rotate(num('deg'));break;
      case 'mirrorX':transform(([x,y])=>[b.cx*2-x,y]);break;
      case 'mirrorY':transform(([x,y])=>[x,b.cy*2-y]);break;
      case 'dup':duplicate();break;
      case 'remove':erase();break;
      case 'group':group();break;
      case 'ungroup':withPick(p=>({...p,group:undefined}),'Gruppierung aufgelöst.');break;
      case 'draw':
        if(mode==='measure')measureLine([num('x'),num('y')],[num('x2'),num('y2')]);
        else shapeByNumbers();
        break;
      case 'vertex':updateVertex(picks()[0],node.j,[num('vx'),num('vy')]);break;
      case 'split':splitNode();break;
      case 'end':finishLine(false);break;
      case 'loop':finishLine(true);break;
      case 'assign':assign();break;
      case 'opens':{
        const ids=visible().filter(p=>!p.closed).map(p=>p.id);
        mode='select';draft=[];choose(ids,false,false,true);refresh();
        notice(ids.length+' offene Pfade ausgewählt.');break;
      }
      case 'join':case 'clean':case 'all':case 'close':case 'explode':
        tol=num('tol',.00001,50);repair(id);break;
      case 'inspect':{
        tol=num('tol',.00001,50);
        const result=inspect();
        el('result').textContent=`${plural(result.parts.length,'Werkstück','Werkstücke')} · ${plural(result.parts.reduce((s,p)=>s+p.rings.length-1,0),'Ausschnitt','Ausschnitte')}. `+
          (result.warnings.length?result.warnings.join(' '):'Keine Konturfehler erkannt.');
        el('result').scrollIntoView({block:'nearest'});break;
      }
      case 'relief':relief();break;
    }
  }
  dialog.addEventListener('click',e=>{
    if(ask.contains(e.target))return;
    const button=e.target.closest('button');
    if(button)guarded(()=>click(button));
  });
  form.oninput=e=>{
    const t=e.target,id=t.id.slice(3),val=t.valueAsNumber;
    if(id==='op')op=t.value;
    if(id==='reliefType')reliefType=t.value;
    if(id==='layer')activeLayer=t.value.trim()||'Kontur';
    if(Number.isFinite(val)&&t.validity.valid){
      if(id==='tol')tol=val;
      if(id==='cutter')cutter=val;
      if(id==='diam'&&mode==='drill')drillSize=val;
      else if(Object.hasOwn(defaults,id)&&(id!=='sides'||Number.isInteger(val)))defaults[id]=val;
    }
    if(t.dataset.edShow!=null){
      const layer=shown[+t.dataset.edShow];
      if(t.checked)hidden.delete(layer);
      else{
        hidden.add(layer);
        for(const p of picks())if(p.layer===layer)selected.delete(p.id);
        node=null;
      }
      refresh();
    }
  };
  el('dim').onchange=()=>paint(false);el('grid').onchange=()=>paint();
  stage.onwheel=e=>{
    e.preventDefault();
    if(!action)zoom(...mouse(e),Math.pow(1.13,-Math.sign(e.deltaY)));
  };
  stage.oncontextmenu=e=>e.preventDefault();
  stage.onpointerdown=e=>{
    if(!e.isPrimary)return;
    e.preventDefault();stage.focus({preventScroll:true});stage.setPointerCapture(e.pointerId);
    guarded(()=>down(e));
  };
  stage.onpointermove=e=>{if(e.isPrimary)guarded(()=>move(e));};
  stage.onpointerup=e=>{if(e.isPrimary)guarded(()=>up(e));};
  stage.onpointercancel=()=>{action=null;draft=[];refresh();};
  stage.onpointerleave=()=>{if(!action){hover=null;paint(false);}};
  stage.ondblclick=e=>guarded(()=>{
    const q=world(mouse(e));
    if(mode==='line'&&draft.length>=2)finishLine(false);
    if(mode==='select'){
      const p=hit(q)?.p;
      if(!p?.closed)return;
      const ids=visible().filter(t=>t===p||t.points.every(v=>geom.inside(v,p.points))).map(t=>t.id);
      choose(ids,e.shiftKey);refresh();
    }
  });
  function escape(){
    if(draft.length||action){draft=[];action=null;refresh();}
    else if(mode!=='select'||tab){setMode('select');}
    else if(selected.size){choose([]);refresh();}
    else cancel();
  }
  function shortcut(e){
    const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
    if(key==='escape'){e.preventDefault();escape();return;}
    if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){
      if(key==='enter'&&e.target.type==='number'){
        e.preventDefault();
        if(e.target.id==='ed-deg')rotate(num('deg'));
        else if(e.target.id==='ed-offset')offset();
        else if(tab===0&&el('draw'))click(el('draw'));
        else if(tab===0&&el('resize'))resizePick();
        else if(tab===0&&el('vertex'))click(el('vertex'));
      }
      return;
    }
    if(ctrl){
      if(!['a','d','g','z','y','s'].includes(key))return;
      e.preventDefault();
      if(key==='a')selectAll();
      if(key==='d')duplicate();
      if(key==='g')e.shiftKey?withPick(p=>({...p,group:undefined})):group();
      if(key==='z'||key==='y')history(key==='z'&&!e.shiftKey);
      if(key==='s')commit();
      return;
    }
    if(key===' '){e.preventDefault();space=true;stage.classList.add('edPan');return;}
    if(key==='home'){e.preventDefault();fit();return;}
    if(key==='delete'||key==='backspace'){
      e.preventDefault();if(draft.length){draft.pop();refresh();}else erase();return;
    }
    if(key==='enter'&&mode==='line'&&draft.length){e.preventDefault();finishLine(false);return;}
    const direction={arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]}[key];
    if(direction&&selected.size){
      e.preventDefault();const step=(grid()||1)*(e.shiftKey?10:1);
      const fn=shift(...direction.map(v=>v*step));
      if(node){const p=picks()[0];updateVertex(p,node.j,fn(p.points[node.j]));}
      else transform(fn);
      return;
    }
    for(const [id,[,k]] of Object.entries(titles))if(k.toLowerCase()===key){e.preventDefault();setMode(id);return;}
  }
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(!ask.open)guarded(()=>shortcut(e));
  };
  dialog.onkeyup=e=>{e.stopPropagation();if(e.key===' '){space=false;stage.classList.toggle('edPan',mode==='pan');}};
  dialog.oncancel=e=>{if(e.target===dialog){e.preventDefault();escape();}};
  const observer=new ResizeObserver(resize);
  dialog.onclose=()=>{
    observer.disconnect();cancelAnimationFrame(repaint);clearTimeout(noticeTimer);dialog.remove();
  };
  // Staged repairs stay in the editor's undo history until the user commits.
  // Match by source object identity, never by an approximate coordinate.
  if(review&&source?.drawingPaths){
    const raw=source.drawingPaths.filter(p=>p.points?.length>1);
    selected=new Set(paths.filter((p,i)=>review.paths.has(raw[i])&&!excluded.has(p.layer)).map(p=>p.id));
    tab=2;
  }
  dialog.showModal();stage.focus({preventScroll:true});refresh();resize();observer.observe(stage);
  if(review&&selected.size)guarded(()=>{
    if(review.repair==='duplicates'){
      const keep=paths.filter(p=>!selected.has(p.id));
      if(!keep.length)throw Error('Keine gültige Restzeichnung.');
      change(keep,[],plural(selected.size,'identische Kopie','identische Kopien')+' entfernt. Mit Strg+Z rückgängig machen.');
    }else if(review.repair==='close'){
      const first=picks()[0];
      const next={...first,points:review.closedPoints,closed:true};
      const keep=paths.filter(p=>p===first||!selected.has(p.id));
      change(keep.map(p=>p===first?next:p),[next.id],'Schließkante eingefügt. Vor der Übernahme prüfen.');
    }else notice(review.message||'Die betroffenen Pfade sind ausgewählt.');
  });
}

