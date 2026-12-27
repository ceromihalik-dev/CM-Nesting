/* Stage a replacement independently of the active project. Links are always
 * local to this Windows profile and are never trusted from a project file. */
const cadRevision098=(()=>{
  const native=typeof window.desktopAPI?.cadRevision==='function';
  const api=(action,key)=>window.desktopAPI.cadRevision(action,key);
  const title='CAD aktualisieren';
  const group=document.createElement('div');
  group.className='revImport';
  $('import').before(group);group.append($('import'));
  group.insertAdjacentHTML('beforeend','<button id="cadRevision" class="icon outline" title="'+title+'" aria-label="'+title+'"><svg class="ic" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M20 5v5h-5M4 19v-5h5M4.6 9a8 8 0 0 1 15.1.4M19.4 15a8 8 0 0 1-15.1-.4"/></svg></button>');
  const button=$('cadRevision');
  const linkName=f=>'revision-'+projectHistory098.id()+'-'+f.name;
  const unique=f=>files.every(q=>q===f||q.name!==f.name);
  function link(f){
    if(!native||!f||!unique(f))return null;
    const value=localRead(linkName(f),null);
    return typeof value?.key==='string'&&typeof value.stamp==='string'?value:null;
  }
  async function remember(f,record,key,previous){
    try{
      if(record?.key&&previous?.key!==record.key)await api('link',record.key);
      const name=linkName(f);
      if(record?.key)localStorage.setItem('cm9-'+name,JSON.stringify({key:record.key,stamp:record.stamp}));
      if(key!==name||!record)localStorage.removeItem('cm9-'+key);
      if(previous?.key&&previous.key!==record?.key)await api('forget',previous.key).catch(()=>{});
      return true;
    }catch{return false;}
  }
  let alerts=new Map(),checking=false,timer,notified='';
  function note(f){
    return alerts.get(f)==='changed'?'Quelldatei geändert':alerts.has(f)?'Quelle nicht verfügbar':'';
  }
  async function check(){
    if(!native||checking||blocked()||document.hidden)return;
    const status=new Map(),key=projectKey,list=files.slice();
    checking=true;
    try{
      for(const f of list){
        const src=link(f);
        if(!src)continue;
        try{if(await api('check',src.key)!==src.stamp)status.set(f,'changed');}
        catch{status.set(f,'offline');}
        if(key!==projectKey||blocked())return;
      }
      if(list.some((f,i)=>f!==files[i]))return;
      alerts=status;
      const first=status.keys().next().value;
      const msg=first?note(first)+' · '+first.name:'';
      button.classList.toggle('revChanged',!!first);
      button.title=first?title+' · '+msg:title;
      if(first&&msg!==notified)toast(msg,6500);
      notified=msg;
    }finally{checking=false;}
  }
  if(native){
    const schedule=()=>{clearTimeout(timer);timer=setTimeout(check,450);};
    addEventListener('focus',schedule);
    new MutationObserver(schedule).observe($('files'),{childList:true});
    setInterval(check,30000);
  }
  function message(text){
    dialog(title,'<div id="revPanel"><p>'+esc(text)+'</p></div>',[['Schließen']]);
  }
  function menu(){
    if(blocked())return;
    if(!files.length)return toast('Zuerst eine CAD-Datei laden.');
    const first=files.findIndex(f=>alerts.has(f));
    const i=first===-1?parts[focus?.id??selected]?.fi??file:first;
    dialog(title,'<div id="revPanel"><label>Zeichnung im Projekt<select id="revSource" translate="no">'+
      choice(files.map((f,k)=>[k,code(k)+' · '+f.name+(alerts.has(f)?' •':'')]),i)+
      '</select></label><p class="muted">Vergleiche eine neue Fassung mit der Zeichnung im Projekt. Die Originaldatei bleibt unverändert.</p>'+
      '<div id="revLocal" hidden><p id="revStatus"></p><div class="revLine"><button id="revRead" class="outline">Änderung prüfen</button><button id="revForget" class="link">Verknüpfung lösen</button></div></div>'+
      (native?'<div id="revConnect">'+flag('revLink','Quelle verknüpfen',false)+
        '<small class="muted">Nur auf diesem PC. Geänderte Dateien werden beim Fensterwechsel und alle 30 Sekunden gemeldet. Die Übernahme bestätigst du selbst.</small></div>':
        '<input type="file" id="revInput" hidden accept=".dwg,.dxf,.svg,.step,.stp">')+'</div>',
      [['Abbrechen'],['Datei auswählen',null,'primary']]);
    const src=$('revSource'),pick=$('modalButtons').querySelector('.primary');
    function update(){
      const f=files[+src.value],entry=link(f);
      $('revLocal').hidden=!entry;
      $('revStatus').textContent=note(f)||'Quelle verknüpft';
      if(native){
        $('revConnect').hidden=!unique(f);
        $('revLink').checked=!!entry;
      }
    }
    src.onchange=update;update();
    $('revForget').onclick=async()=>{
      const f=files[+src.value],old=link(f);
      modal.close();
      const ok=await remember(f,null,linkName(f),old);
      check();toast(ok?'Verknüpfung gelöst.':'Verknüpfung konnte nicht gelöst werden.');
    };
    $('revRead').onclick=()=>{
      const idx=+src.value,record=link(files[idx]);
      if(!record)return;
      modal.close();load(idx,()=>api('read',record.key),true);
    };
    if(native)pick.onclick=()=>{
      const idx=+src.value,track=$('revLink').checked;
      modal.close();load(idx,()=>api('pick'),track);
    };
    else{
      const input=$('revInput');
      pick.onclick=()=>input.click();
      input.onchange=()=>{
        const f=input.files[0];if(!f)return;
        modal.close();
        load(+src.value,async()=>{
          if(f.size>limits.file)throw Error('CAD-Datei überschreitet 25 MB.');
          return {name:f.name,data:new Uint8Array(await f.arrayBuffer())};
        },false);
      };
    }
  }
  button.onclick=menu;
  async function load(idx,read,track){
    const old=files[idx],previous=link(old),name=linkName(old);
    const job=startBatch('CAD-Datei wird geprüft');
    try{
      const record=await read();checkBatch(job);
      if(!record)return;
      const bytes=new Uint8Array(record.data);
      if(!supported.includes(cadExtension(record.name))||!bytes.length||bytes.length>limits.file)throw Error('Bitte eine gültige CAD-Datei bis 25 MB auswählen.');
      const binary=isBinaryCAD(record),text=binary?undefined:decodeText(record.name,bytes);
      if(track&&files.some(f=>f!==old&&f.name===record.name))throw Error('Für verknüpfte Quellen sind eindeutige Dateinamen nötig.');
      const same=cadExtension(old.name)===cadExtension(record.name);
      const keep=same||isStep(old)&&isStep(record);
      const data={name:record.name,tol:old.tol,...(binary?{bytes}:{text}),...(keep?{
        axis:old.axis,faces:old.faces,visible:old.visible,ignoreFrame:old.ignoreFrame,unit:old.unit,excluded:old.excluded}:{})};
      if(old.import099?.back&&!same)throw Error('Verknüpfte Rückseite zuerst im DXF-Import prüfen.');
      if(cadExtension(record.name)==='dxf')data.import099=old.import099||{map:[]};
      const next=await prepareFile(data,job);checkBatch(job);
      if(!next.items.length)throw Error('Keine geschlossenen Werkstücke erkannt.');
      fileBudget(files.length,files.reduce((sum,f)=>sum+sizeOf(f===old?next:f),0));
      finishBatch(job);
      const unchanged=same&&(binary?old.bytes?.length===bytes.length&&bytes.every((v,i)=>old.bytes[i]===v):text===old.text);
      const persist=f=>native&&(track||previous)?remember(f,track?record:null,name,previous):Promise.resolve(true);
      if(unchanged&&!old.edited){
        const linked=track&&await persist(old);
        if(files[idx]===old){
          check();
          toast(linked?'Datei unverändert. Quelle verknüpft.':track?'Quelle konnte nicht verknüpft werden.':'Datei unverändert.');
        }
        return;
      }
      compare(idx,next,persist);
    }catch(e){if(!job.aborted)message(e.message.includes('cad-revision')?'CAD-Datei nicht verfügbar. Bitte erneut auswählen.':e.message);}
    finally{finishBatch(job);}
  }
  // Match uniquely in both directions. Never transfer quantities based on a
  // list index – the importer can reorder parts when an outline grows.
  function matches(old,next){
    const map=next.map(()=>-1),taken=new Set(),geometry=new Map();
    for(const p of [...old,...next])geometry.set(p,JSON.stringify([p.rings,p.curves,p.operations,p.drills,p.depth]));
    const moved=p=>JSON.stringify([p.layer,p.x,p.y]);
    const exact=p=>geometry.get(p);
    for(const key of [p=>moved(p)+exact(p),p=>JSON.stringify(p.layer)+exact(p),exact,moved,p=>p.layer]){
      function singles(list,skip){
        const ids=new Map();
        list.forEach((p,i)=>{
          if(skip(i))return;
          const k=key(p);
          if(k==null||k==='')return;
          ids.set(k,ids.has(k)?-1:i);
        });
        return ids;
      }
      const from=singles(old,i=>taken.has(i)),to=singles(next,i=>map[i]!==-1);
      for(const [k,i] of to){
        const j=from.get(k);
        if(i>=0&&j>=0){map[i]=j;taken.add(j);}
      }
    }
    if(old.length===1&&next.length===1)map[0]=0;
    return {map,exact};
  }
  function paths(list,whole){
    return list.map(p=>{
      const ops=p.operations.map(o=>'M'+o.points.map(x=>x.join(' ')).join('L')+(o.closed?'Z':'')).join('');
      return '<path transform="translate('+(whole?p.x:0)+' '+(whole?p.y:0)+')" d="'+pathD(p.rings)+ops+'"/>';
    }).join('');
  }
  function overlay(old,next,i,j){
    const whole=i<0;
    const groups=whole?[old.items,next.items]:[old.items[j]?[old.items[j]]:[],[next.items[i]]];
    let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
    for(const list of groups)for(const p of list){
      const l=whole?p.x:0,t=whole?p.y:0;
      x=Math.min(x,l);y=Math.min(y,t);r=Math.max(r,l+p.w);b=Math.max(b,t+p.h);
    }
    const pad=Math.max(r-x,b-y,.1)*.06;
    return '<svg viewBox="'+[x-pad,y-pad,r-x+2*pad,b-y+2*pad].join(' ')+'" aria-label="CAD-Vergleich">'+
      '<g class="revNew" stroke="currentColor">'+paths(groups[1],whole)+'</g>'+
      '<g class="revOld" stroke="currentColor" stroke-dasharray="6 4">'+paths(groups[0],whole)+'</g></svg>';
  }
  function compare(idx,next,persist){
    const old=files[idx],a=old.items,b=next.items;
    const {map,exact}=matches(a,b);
    const locked=new Set(result?.sheets.flat().filter(p=>p.locked).map(p=>p.id));
    const label=(p,i)=>code(i)+' · '+p.name+' · '+units.size(p.w,p.h);
    const notes=[...(old.edited?['Die neue Fassung ersetzt auch lokale Änderungen aus dem 2D-Editor.']:[]),
      ...(isStep(next)?['STEP-Auflage und Materialstärke vor dem Zuschnitt prüfen.']:[]),
      ...(next.open.length?['Offene Konturen prüfen.']:[]),...next.warnings.slice(0,4)];
    dialog('CAD-Vergleich','<div id="revPanel" class="compare">'+
      '<div class="revLine"><b class="revOld">Bisher</b><span translate="no">'+esc(old.name)+'</span><b>→</b>'+
      '<b class="revNew">Neu</b><span translate="no">'+esc(next.name)+'</span></div>'+
      '<div class="revSplit"><div class="revPreview" id="revPreview"></div><div class="revControls">'+
      '<label>Ansicht<select id="revWhich"><option value="-1">Ganze Zeichnung</option>'+
      b.map((p,i)=>'<option translate="no" value="'+i+'">'+esc(label(p,i))+'</option>').join('')+'</select></label>'+
      '<label>Zuordnung<select id="revMatch"></select></label>'+
      '<div class="revFacts" id="revFacts"></div>'+
      '<p class="muted">Wähle ein neues Teil und prüfe die Zuordnung. Name, Stückzahl, Material und Drehschritt werden übernommen.</p></div></div>'+
      '<div id="revSummary" class="revSummary"></div><div class="caution" id="revRemoved"></div>'+
      (notes.length?'<div class="caution">'+notes.map(esc).join('<br>')+'</div>':'')+
      (result?'<p class="muted">Unveränderte Teile und Fixierungen bleiben liegen. Neue oder unpassende Teile werden neu angeordnet. Ohne vollständige Lösung bleibt der bisherige Stand bestehen.</p>'+
      (locked.size?'':flag('revDrop','Ohne Schnittplan übernehmen',false)):'')+
      '<small class="muted">Vor der Übernahme wird der bisherige Stand im Projektarchiv gespeichert.</small></div>',
      [['Abbrechen'],['Aktualisieren',()=>apply(idx,old,next,map,exact,persist,!!$('revDrop')?.checked),'primary']]);
    const which=$('revWhich'),match=$('revMatch'),applyBtn=$('modalButtons').querySelector('.primary');
    const fact=p=>'<span translate="no">'+esc(p.name)+' · '+p.qty+' × '+esc(units.size(p.w,p.h,2,p.depth))+'</span>';
    function refresh(){
      const i=+which.value,j=map[i];
      const used=new Set(map),removed=a.filter((p,k)=>!used.has(k)),blocked=removed.some(p=>locked.has(p.id));
      const added=map.filter(k=>k===-1).length,modified=map.filter((k,l)=>k>=0&&exact(a[k])!==exact(b[l])).length;
      const number=(name,n)=>'<span>'+name+'</span> '+n;
      $('revSummary').innerHTML=[number('Unverändert',b.length-added-modified),number('Geändert',modified),number('Neu',added),number('Entfernt',removed.length)].join(' · ');
      $('revRemoved').innerHTML=removed.length?(blocked?'<b>Fixierte Teile dürfen nicht entfallen.</b> ':'')+
        '<span>Entfernt</span> · <span translate="no">'+removed.map(p=>esc(p.name)+' × '+(p.on?p.qty:0)).join(' · ')+'</span>':'';
      applyBtn.disabled=blocked;
      match.disabled=i<0;
      match.innerHTML=i<0?'<option>Einzelteil wählen</option>':
        '<option value="-1">Neues Teil</option>'+a.map((p,k)=>'<option translate="no" value="'+k+'" '+(used.has(k)&&k!==j?'disabled':'')+'>'+esc(label(p,k))+'</option>').join('');
      if(i>=0)match.value=String(j);
      $('revFacts').innerHTML=i<0?
        '<b class="revOld">Bisher</b> '+a.length+' · <b class="revNew">Neu</b> '+b.length:
        (j>=0?'<b class="revOld">Bisher</b>'+fact(a[j])+'<span translate="no">'+esc(matLabel(materialFor(a[j])))+'</span>':'')+
        '<b class="revNew">Neu</b>'+fact({...b[i],qty:a[j]?.qty??1});
      $('revPreview').innerHTML=overlay(old,next,i,j);
    }
    which.onchange=refresh;
    match.onchange=()=>{map[+which.value]=+match.value;refresh();};
    refresh();
  }
  // Preserve all valid placements. The solver receives these as temporary
  // locks, then only original user locks are written into the accepted plan.
  function apply(idx,old,next,map,exact,persist,drop){
    if(files[idx]!==old||blocked()||!validateSettings())return;
    if(result&&!drop&&inventory098.guard(()=>apply(idx,old,next,map,exact,persist,drop)))return;
    try{
      const model=structuredClone(work),newFiles=files.slice();
      const prior=new Map(),fixed=new Set(),moved=new Set();
      for(const [j,p] of next.items.entries()){
        const before=old.items[map[j]];
        if(before){
          prior.set(p,before);
          for(const key of ['qty','on','name','step','materialId','fillRule'])p[key]=before[key];
          if(exact(p)!==exact(before))moved.add(p);
        }
        assignMaterial(p,model);
      }
      newFiles[idx]=next;
      const items=newFiles.flatMap(f=>f.items),translate=new Map();
      items.forEach((p,k)=>{
        const src=prior.get(p)||p;
        if(Number.isInteger(src.id))translate.set(src.id,k);
      });
      const qty=items.map(p=>p.on?p.qty:0);
      if(qty.reduce((a,b)=>a+b,0)>groups099.max)throw Error('Bitte höchstens 5.000 Teile auswählen.');
      checkWork(model,cfg);
      async function install(plan){
        const job=startBatch('Bisherigen Projektstand sichern');
        try{
          const bytes=new Blob([projectJSON({title:$('title').value,files:newFiles,work:model,archiveId:projectHistory098.id(),cfg,result:plan})]);
          if(bytes.size>limits.project)throw Error('Projekt zu groß. Bitte den Auftrag aufteilen.');
          if(!await projectHistory098.checkpoint('Vor CAD-Aktualisierung'))return;
          checkBatch(job);
          files=newFiles;work=model;file=idx;demo=false;indexParts();clearSearch();
          result=plan;changed=true;dirtyPlan=!plan;historyStack=[];sheet=0;
          finishBatch(job);setMode(plan?'plan':'source');showPane('main');
          toast('CAD-Datei aktualisiert. Der vorige Stand liegt im Archiv.');
          if(!await persist(next))toast('Quelle konnte nicht verknüpft werden.');
          check();
        }catch(e){if(!job.aborted)message(e.message);}
        finally{finishBatch(job);}
      }
      if(!result||drop||!qty.some(Boolean))return install(null);
      if(model.protect&&cfg.gap<toolDiameter())throw Error('Der Teileabstand ist kleiner als der Werkzeugdurchmesser.');
      const settings={...runOptions(),revision:true,continuous:false,locks:[],seedSheets:result.stockIds.slice()};
      const key=a=>a.id+'_'+a.copy;
      const extras=new Set(),movable=new Set(),pins=new Map();
      const input=items.map((p,id)=>({w:p.w,h:p.h,qty:qty[id],protect099:p.protect099,envelope099:p.envelope099,rings:p.rings,step:p.step||0,curves:p.curves,materialId:p.materialId||model.defaultMat}));
      const seeds=result.sheets.map((list,page)=>{
        const stock=settings.stocks.find(s=>s.id===result.stockIds[page]);
        if(!stock)throw Error('Bestand und Arbeitsraum prüfen.');
        const taken=zoneShapes(stock),rows=[];
        const staged=list.flatMap(a=>{
          const id=translate.get(a.id);
          if(id===undefined){
            if(a.locked)throw Error('Fixierte Teile dürfen nicht entfallen.');
            return [];
          }
          const row={id,copy:a.copy,x:a.x,y:a.y,angle:a.angle};
          if(a.locked)fixed.add(key(row));
          if(a.filler){extras.add(key(row));input[id].qty++;}
          if(!moved.has(items[id]))pins.set('p'+key(a),'p'+key(row));
          return [{row,required:!!a.locked||!moved.has(items[id])}];
        });
        // Unmodified or explicitly fixed parts take precedence over a part
        // whose new outline might overlap one of them at the old location.
        for(const {row,required} of staged.slice().sort((a,b)=>b.required-a.required)){
          const p=items[row.id],s=G.shape(p,row.angle,cfg.holes);
          if(input[row.id].materialId!==stock.materialId||!G.valid(s,row.x,row.y,taken,{...cfg,w:stock.w,h:stock.h})){
            if(required)throw Error('Neue Kontur verletzt eine Fixierung oder einen Mindestabstand. Der bisherige Plan bleibt erhalten.');
            movable.add(row);continue;
          }
          taken.push({...row,s});
        }
        for(const {row} of staged)if(!movable.has(row)){
          settings.locks.push({...row,sheet:page,stockId:stock.id});
          rows.push(row);
        }
        return rows;
      });
      function accept(plan){
        if(!plan||plan.missing.length)throw Error('Keine vollständige Belegung gefunden. Der Plan bleibt unverändert.');
        const pageMap=new Map(),sheets=[],stockIds=[];
        plan.sheets.forEach((list,i)=>{
          if(!list.length)return;
          pageMap.set(i,sheets.length);
          sheets.push(list.map(a=>({...a,locked:fixed.has(key(a)),filler:extras.has(key(a))})));
          stockIds.push(plan.stockIds[i]);
        });
        // Preserve only measures still attached to the same part and page.
        const dims=(result.dimensions||[]).flatMap(d=>{
          if(!pageMap.has(d.page))return [];
          const q={...d,page:pageMap.get(d.page)};
          for(const k of ['from','to'])if(typeof q[k]==='string'&&q[k].startsWith('p')){
            if(!pins.has(q[k]))return [];
            q[k]=pins.get(q[k]);
          }
          return [q];
        });
        const installed=decodePlan({sheets,stockIds,missing:[],dimensions:dims},items,cfg,model);
        install(installed);
      }
      const total=input.reduce((n,p)=>n+p.qty,0);
      if(total>(extras.size?groups099.limit:groups099.max))
        throw Error(extras.size?'Maximal 500 Teile einschließlich Füllteilen.':'Bitte höchstens 5.000 Teile auswählen.');
      if(total===settings.locks.length)return accept({sheets:seeds,stockIds:settings.seedSheets,missing:[]});
      startPacking(settings,true,input,'Geänderte Teile anordnen',raw=>{
        endWork();
        try{accept(raw.plans.find(p=>!p.missing.length));}
        catch(e){message(e.message);}
      });
    }catch(e){message(e.message);}
  }
  return {check};
})();
