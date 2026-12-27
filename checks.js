/* Quellzeichnungen und ausgelegte Platten getrennt prüfen. Änderungen werden
   ausschließlich im 2D-Editor vorbereitet und dort ausdrücklich übernommen. */
const geometryReview=(()=>{
  const cache=new WeakMap(),limit=250;
  const cut=p=>!p.operation||p.operation==='cut'||p.operation==='drill';
  const family=p=>JSON.stringify([p.layer,p.operation||'cut',p.group||'']);
  const enabled=(f,p)=>p.operation!=='guide'&&!f.excluded.includes(p.layer);
  // Same vertices in reverse order, or a different start vertex on a closed
  // contour. Never round or merge merely similar paths.
  function key(points,closed){
    let pts=points;
    if(closed&&G.sq(pts[0],pts.at(-1))===0)pts=pts.slice(0,-1);
    const a=pts.map(([x,y])=>x+','+y);
    function normalized(v){
      if(!closed)return v.join(';');
      let k=0;
      for(let j=1;j<v.length;j++)if(v[j]<v[k])k=j;
      return v.slice(k).concat(v.slice(0,k)).join(';');
    }
    const u=normalized(a),v=normalized(a.reverse());
    return (closed?'c':'o')+(u<v?u:v);
  }
  function source(f){
    if(cache.has(f))return cache.get(f);
    const findings=[],groups=new Map(),active=f.drawingPaths.filter(p=>enabled(f,p));
    let extra=0;
    const add=item=>{if(findings.length<limit)findings.push(item);else extra++;};
    const owner=f.open.length||f.warnings.length?new WeakMap():null;
    for(const p of active){
      const fingerprint=key(p.points,!!p.closed);
      if(!groups.has(fingerprint))groups.set(fingerprint,[]);
      groups.get(fingerprint).push(p);
      if(owner)for(const pt of p.points)owner.set(pt,p);
      if(p.operation==='pocket'&&!p.closed)add({kind:'open',title:'Offene Tasche',tip:'Die Tasche fehlt in der Ausgabe. Im Editor schließen oder als Gravur einordnen.',paths:[p],lines:[p]});
    }
    for(const paths of groups.values())if(paths.length>1){
      const removable=paths.every(p=>family(p)===family(paths[0]));
      add({kind:'duplicate',title:'Doppelte Kontur · '+paths.length+' Pfade',
        tip:removable?'Nur den ersten identischen Pfad behalten. Kontrolliere das Ergebnis vor der Übernahme.':
          'Die Pfade gehören zu verschiedenen Ebenen, Gruppen oder Bearbeitungen. Prüfe die Zuordnung einzeln.',
        paths,lines:[paths[0]],repair:removable?'duplicates':null});
    }
    const report=(kind,r,q)=>{
      if(findings.length>=limit){extra++;return;}
      const lines=[{points:r,closed:kind!=='open'}];
      if(q)lines.push({points:q,closed:true});
      const paths=[...new Set(lines.flatMap(a=>a.points.map(pt=>owner.get(pt))).filter(Boolean))];
      const out={kind,lines,paths};
      if(q&&paths.length===2&&key(paths[0].points,paths[0].closed)===key(paths[1].points,paths[1].closed))return;
      if(q&&(kind==='duplicate'||key(r,true)===key(q,true))){
        if(groups.get(key(r,true))?.length>1)return;
        kind=out.kind='duplicate';
      }
      if(kind==='open'){
        const distance=Math.sqrt(G.sq(r[0],r.at(-1)));
        out.title='Offene Schnittkontur';
        out.tip='Lücke '+fmt(distance,4)+' mm. Offene Schnitte fehlen im Export. Endpunkte verbinden oder als Gravur kennzeichnen.';
        out.marks=[r[0],r.at(-1)];
        // Only offer a short, unambiguous closure. The editor previews the
        // new segment first. Never bridge layers, groups or machining types.
        if(distance>1e-7&&distance<=.5&&r.length>=3&&paths.length&&
           paths.every(p=>!p.closed&&family(p)===family(paths[0]))){
          const trial=G.detect([{points:r,closed:true,layer:paths[0].layer}]);
          if(trial.parts.length===1&&!trial.warnings.length){
            out.repair='close';out.closedPoints=r;
            out.tip='Lücke '+fmt(distance,4)+' mm. Eine gerade Kante kann die markierten Enden verbinden. Prüfe die Form im Editor.';
          }
        }
      }else if(kind==='duplicate'){
        out.title='Deckungsgleiche Schnittkonturen';
        out.tip='Prüfe die markierten Linien im Editor. Bei zusammengesetzten Pfaden jede Kante nur einmal verwenden.';
      }else if(kind==='self'){
        out.title='Selbstschnitt';
        out.tip='Die Kontur kreuzt oder berührt sich selbst. Betroffene Knoten im Editor verschieben. Die Kontur wurde ausgelassen.';
      }else if(kind==='empty'){
        out.title='Kontur ohne nutzbare Fläche';
        out.tip='Nullstrecken und doppelte Linien entfernen. Die Kontur wurde ausgelassen.';
      }else{
        out.title='Überschneidung oder Berührung';
        out.tip='Prüfe, welche Kanten zu einem Werkstück gehören. Trenne berührende Konturen und entferne überlappende Abschnitte.';
      }
      add(out);
    };
    if(owner){
      G.detect(active.filter(cut),f.tol,f.ignoreFrame,report);
      for(const text of f.warnings){
        if(/^\d+ (offene Linienzüge|ungültige oder sich überschneidende|Berührungen oder Kreuzungen|identische Konturen)/.test(text))continue;
        add({kind:'import',title:'Importhinweis',tip:text});
      }
    }
    if(extra)findings.push({kind:'import',title:'Weitere Fundstellen',tip:'Liste auf '+limit+' Einträge pro Zeichnung begrenzt. Nach der Korrektur erneut prüfen.'});
    cache.set(f,findings);
    return findings;
  }

  function collect({partId,boardIndex}={}){
    const errors=[],warnings=[],d=toolDiameter(),tool=fmt(d,3)+' mm';
    const single=partId!=null,oneBoard=!single&&boardIndex!=null;
    const plate=oneBoard?result?.sheets?.[boardIndex]:null;
    const idSet=new Set((oneBoard?plate:result?.sheets?.flat())?.map(a=>a.id));
    const chosen=single?[parts[partId]].filter(Boolean):
      parts.filter(p=>idSet.has(p.id)||(!oneBoard&&active(p)));
    const sourceIds=single||oneBoard?new Set(chosen.map(p=>p.fi)):null;
    let extra=0;
    function add(item){
      const list=item.error?errors:warnings;
      if(list.length<limit)list.push(item);
      else extra++;
    }
    if(!single){
      const stockId=result?.stockIds?.[boardIndex];
      const scope=oneBoard?{...work,useBase:stockId==='base',stocks:work.stocks.filter(s=>s.id===stockId)}:work;
      try{checkWork(scope,cfg);}catch(e){add({error:true,kind:'config',title:'Platten und Sperrflächen',tip:e.message});}
      if(typeof machineIssues==='function')for(const tip of machineIssues(oneBoard?boardIndex:undefined))add({error:true,kind:'config',title:'Maschinenprofil',tip});
      if(cfgError(cfg))add({error:true,kind:'config',title:'Plattenmaße und Abstände',tip:cfgError(cfg)});
    }
    const available=new Map((single?[]:stockList()).map(s=>[s.id,s]));
    for(const [i,L] of (result?.sheets||[]).entries()){
      if(single||oneBoard&&i!==boardIndex)continue;
      const board=available.get(result.stockIds[i]);
      if(!board){add({error:true,kind:'config',title:'Platte '+(i+1),tip:'Das Plattenformat fehlt im Lager.'});continue;}
      board.obstacles??=zoneShapes(board);
      const ref='Platte '+(i+1);
      const label=a=>(a.filler?'F':'')+code(a.id)+'.'+(a.copy+1);
      for(const [j,a] of L.entries()){
        const edge=Math.min(a.x+a.s.tr.l,a.y+a.s.tr.t,board.w-a.x-a.s.tr.r,board.h-a.y-a.s.tr.b);
        if(edge<Math.max(cfg.margin,d)-1e-7)add({i,kind:'edge',error:edge<cfg.margin-1e-7,ref,placed:[a],
          title:'Randabstand · Teil '+label(a),tip:'Am Rand bleiben '+fmt(edge,3)+' mm. Randvorgabe '+fmt(cfg.margin)+' mm, Fräser-Ø '+tool+'. Aufspannung prüfen.'});
        function compare(b,z=null){
          if(!G.collide(a.s,a.x,a.y,b.s,b.x,b.y,Math.max(cfg.gap,d)))return;
          const error=G.collide(a.s,a.x,a.y,b.s,b.x,b.y,cfg.gap);
          const hit=error&&G.collide(a.s,a.x,a.y,b.s,b.x,b.y,1e-5-(b.s.clearance||0));
          const name=z?z.type+' · Z '+fmt(z.height||0)+' mm':'Teil '+label(b);
          const tip=hit?'Die Geometrien überschneiden oder berühren sich.':error?
            'Der Mindestabstand von '+fmt(cfg.gap+(b.s.clearance||0),3)+' mm ist unterschritten.':
            'Der Abstand ist kleiner als der Fräserdurchmesser von '+tool+'.';
          add({i,kind:z?'zone':'distance',ref,error,placed:z?[a]:[a,b],zone:z,
            title:'Teil '+label(a)+' und '+name,tip:tip+' '+(z?'Lage der Sperrfläche und Aufspannung prüfen.':'Abstand vergrößern und neu anordnen.')});
        }
        board.obstacles.forEach((b,k)=>compare(b,board.zones[k]));
        for(let k=0;k<j;k++)compare(L[k]);
      }
    }
    for(const [fi,f] of files.entries()){
      if(sourceIds&&!sourceIds.has(fi))continue;
      for(const finding of source(f))add({...finding,fi,ref:f.name});
    }
    for(const p of chosen){
      const {corners,small}=inspectTool(p,d),ref='Teil '+code(p.id)+' · '+p.name;
      const issue={kind:'tool',fi:p.fi,ref,part:p};
      for(const op of p.operations||[])if(op.operation==='pocket'){
        const b=G.box(op.points);
        if(Math.min(b.w,b.h)<d-1e-5)small.push(op.points);
      }
      if(small.length)add({...issue,title:'Öffnung oder Tasche zu klein · '+small.length,
        tip:'In mindestens einer Richtung ist die markierte Kontur schmaler als der Fräser mit Ø '+tool+'. Werkzeug oder Bearbeitungsart prüfen.',
        lines:small.map(points=>({points,closed:true}))});
      if(corners.length)add({...issue,title:'Enge Innenecken oder Radien · '+corners.length,
        tip:'Der Fräser mit Ø '+tool+' erreicht diese Stellen möglicherweise nicht vollständig. Prüfe die Freistellungen im Editor.',
        marks:corners});
      if(p.depth&&Math.abs(materialFor(p).thickness-p.depth)>.05)add({...issue,title:'Abweichende Materialstärke',
        tip:'Die STEP-Tiefe von '+fmt(p.depth)+' mm passt nicht zum gewählten Material mit '+fmt(materialFor(p).thickness)+' mm.'});
    }
    if(!single&&!oneBoard&&!result){
      if(cfg.gap<d)add({kind:'config',title:'Teileabstand unter Fräser-Ø',tip:'Eingestellt sind '+fmt(cfg.gap)+' mm. Fräser-Ø '+tool+'. Abstand vor der Berechnung prüfen.'});
      if(cfg.margin<d)add({kind:'config',title:'Randabstand unter Fräser-Ø',tip:'Aufspannung und Fräserfreiraum am Rand prüfen.'});
    }
    if(!single&&!oneBoard&&result?.missing?.length)add({kind:'config',title:'Unvollständiger Plan',tip:result.missing.length+' Exemplare sind nicht platziert und fehlen in der Plattenausgabe.'});
    if(extra)warnings.push({kind:'config',title:'Weitere Fundstellen',tip:'Die Liste ist gekürzt. Nach der Korrektur erneut prüfen.'});
    return {errors,warnings};
  }
  function summary(scope){
    const {errors,warnings}=collect(scope);
    const text=x=>(x.ref?x.ref+' · ':'')+x.title+'. '+x.tip;
    return {errors:errors.map(text),warnings:warnings.map(text)};
  }
  function render(canvas,issue,detail){
    const W=canvas.clientWidth,H=canvas.clientHeight,r=Math.min(2,devicePixelRatio||1);
    if(!W||!H)return;
    canvas.width=W*r;canvas.height=H*r;
    const c=canvas.getContext('2d');
    c.setTransform(r,0,0,r,0,0);
    c.lineJoin='round';c.lineCap='round';
    const f=files[issue?.fi??file],p=issue?.part;
    const i=issue?.i??sheet,board=(issue?.fi==null&&result?.sheets?.[i])?sheetInfo(i):null;
    const frame=board?{l:0,t:0,w:board.w,h:board.h}:p?{l:0,t:0,w:p.w,h:p.h}:f?.bb;
    if(!frame)return;
    let box=frame;
    if(detail){
      const extents=[];
      for(const path of issue.marks?.length?[]:issue.lines||[]){
        const b=G.box(path.points);
        extents.push([b.l,b.t],[b.r,b.b]);
      }
      for(const a of issue.placed||[])extents.push([a.x,a.y],[a.x+a.s.w,a.y+a.s.h]);
      if(issue.zone){
        extents.push(...G.zoneRing(issue.zone));
      }
      if(issue.marks?.length)for(const m of issue.marks)extents.push(m);
      if(extents.length)box=G.box(extents);
    }
    const span=detail&&issue.kind==='open' ? .05 : 1;
    const scale=Math.min((W-50)/Math.max(span,box.w),(H-45)/Math.max(span,box.h));
    const x=u=>(u-box.l-box.w/2)*scale+W/2,y=v=>(v-box.t-box.h/2)*scale+H/2;
    const hot=issue?.error?'#ff746f':'#ffc469';
    function line(points,closed,highlight=false,dx=0,dy=0){
      c.strokeStyle=highlight?hot:'#8ea6bf';
      c.lineWidth=highlight?2.7:1.15;
      c.beginPath();
      for(const [u,v] of points)c.lineTo(x(u+dx),y(v+dy));
      if(closed)c.closePath();c.stroke();
    }
    function marker(pt){
      c.beginPath();c.arc(x(pt[0]),y(pt[1]),4,0,Math.PI*2);
      c.fillStyle='#ff746f';c.fill();c.strokeStyle='#fff';c.lineWidth=1;c.stroke();
    }
    if(board){
      c.strokeStyle='#e2e8ef';c.strokeRect(x(0),y(0),scale*board.w,scale*board.h);
      for(const z of board.zones){
        c.fillStyle=z===issue?.zone?'#ff746fb3':zoneHex(z)+'66';
        c.strokeStyle=zoneHex(z);c.beginPath();
        for(const [u,v] of G.zoneRing(z))c.lineTo(x(u),y(v));
        c.closePath();c.fill();c.stroke();
      }
      for(const a of result.sheets[i])for(const ring of a.s.rings)line(ring,true,issue?.placed?.includes(a),a.x,a.y);
    }else if(p){
      for(const ring of p.rings)line(ring,true);
      for(const op of p.operations||[])line(op.points,op.closed);
    }else for(const a of f.drawingPaths)if(enabled(f,a))line(a.points,a.closed);
    for(const a of issue?.lines||[])line(a.points,a.closed,true);
    if(issue?.kind==='open'&&issue.marks){
      c.setLineDash([4,3]);line(issue.marks,false,true);c.setLineDash([]);
    }
    for(const pt of issue?.marks||[])marker(pt);
  }
  function sourceSelection(issue){
    if(issue.paths)return issue.paths;
    const p=issue.part;
    if(!p)return [];
    // Part vertices use local coordinates. Translate only for the visual
    // selection in the editor. Repairs never use rounded coordinates.
    const at=(x,y)=>x.toFixed(5)+','+y.toFixed(5);
    const refs=new Set();
    const rings=issue.lines?issue.lines.map(l=>l.points):issue.marks?[issue.marks]:p.rings;
    for(const ring of rings)for(const [x,y] of ring)refs.add(at(x+p.x,y+p.y));
    const f=files[issue.fi];
    return f.drawingPaths.filter(path=>enabled(f,path)&&path.points.some(pt=>refs.has(at(...pt))));
  }
  function show(){
    const {errors,warnings}=collect(),list=errors.concat(warnings);
    const total=parts.filter(active).length;
    const detailText=total?'Keine Auffälligkeiten in der geprüften Geometrie.':'Zum Prüfen Werkstücke laden und auswählen.';
    const scope=(result?result.sheets.length+(result.sheets.length===1?' Platte':' Platten'):'Noch kein Schnittplan')+
      ' · '+total+(total===1?' Teiltyp':' Teiltypen')+' · Fräser Ø '+fmt(toolDiameter())+' mm';
    dialog('Geometrieprüfung','<div id="geoCheck"><div class="geoTop"><b>'+errors.length+
      ' Planfehler</b><span>'+warnings.length+(warnings.length===1?' Hinweis':' Hinweise')+'</span><small>'+esc(scope)+'</small></div>'+
      '<div class="geoBody"><div id="geoList" class="scroll">'+
      (list.map((v,k)=>'<button data-issue="'+k+'" data-kind="'+v.kind+'" class="'+(v.error?'isError':'')+'">'+
        icon('warn')+'<span>'+esc(v.title)+'<small>'+esc(v.ref||'Projekt')+'</small></span></button>').join('')||
        '<div class="geoOK">'+icon(total?'check':'folder')+' '+esc(detailText)+'</div>')+
      '</div><div class="geoDetail"><div class="geoStage"><canvas id="geoCanvas" aria-label="Markierte Fundstelle"></canvas>'+
      '<button id="geoZoom" title="Fundstelle vergrößern">Detail</button></div>'+
      '<div id="geoAdvice" aria-live="polite"></div><div id="geoActions"></div></div></div>'+
      '<div class="muted geoFoot">Geprüft werden 2D-Konturen und Abstände. '+(result?'':'Plattenabstände nach dem Anordnen erneut prüfen. ')+
      'Fräserbahnen, Halter, Z-Höhen und Aufspannung im CAM kontrollieren.</div></div>',
      [['CNC-Einstellungen',cncDialog],['Schließen',null,'primary']]);
    const canvas=$('geoCanvas'),zoom=$('geoZoom');
    let current=null,detail=false;
    const draw=()=>render(canvas,current,detail);
    zoom.onclick=()=>{detail=!detail;zoom.textContent=detail?'Übersicht':'Detail';draw();};
    function select(k){
      const item=current=list[k];
      detail=false;
      zoom.textContent='Detail';
      zoom.hidden=!(item?.lines||item?.placed||item?.marks);
      for(const btn of $('geoList').querySelectorAll('button'))btn.setAttribute('aria-pressed',String(+btn.dataset.issue===k));
      $('geoAdvice').innerHTML=item?'<strong>'+esc(item.title)+'</strong><div>'+esc(item.tip)+'</div>':
        '<strong>'+esc(detailText)+'</strong>';
      const actions=$('geoActions');
      actions.replaceChildren();
      function action(label,fn,primary=false){
        const b=document.createElement('button');b.textContent=label;b.className=primary?'primary':'';
        b.onclick=()=>{modal.close();fn();};actions.appendChild(b);
      }
      if(item?.fi!=null){
        const edit=repair=>{
          const target=repair==='duplicates'?item.paths.slice(1):sourceSelection(item);
          openEditor(item.fi,{paths:new Set(target||[]),repair,closedPoints:item.closedPoints,message:item.title});
        };
        action('Im Editor prüfen',()=>edit(null));
        if(item.repair){
          const label=item.repair==='close'?'Lücke schließen':'Duplikate entfernen';
          action(label,()=>edit(item.repair),true);
          const tip=document.createElement('div');tip.className='muted';
          tip.textContent='Vorschau im Editor. Erst „Übernehmen“ ersetzt die Zeichnung und verwirft den bisherigen Plan.';
          actions.appendChild(tip);
        }
      }else if(item?.i!=null){
        action('Platte anzeigen',()=>{sheet=item.i;setMode('plan');showPane('main');});
      }
      draw();
    }
    $('geoList').onclick=e=>{const b=e.target.closest('button[data-issue]');if(b)select(+b.dataset.issue);};
    select(0);
    const observer=new ResizeObserver(()=>{if(canvas.isConnected&&modal.open)draw();});
    observer.observe(canvas);
    modal.addEventListener('close',()=>observer.disconnect(),{once:true});
  }
  return {summary,show};
})();
function geometrySummary(scope){return geometryReview.summary(scope);}
function showGeometryCheck(){geometryReview.show();}
$('geometryCheck').onclick=showGeometryCheck;
