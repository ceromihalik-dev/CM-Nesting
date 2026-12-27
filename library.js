/* Each local catalog entry is a self-contained, validated set of 2D contours.
   Project snapshots never depend on the catalog or on the source CAD path. */
const CMPartsLibrary=(()=>{
  const format='CM-Nesting-Bauteile-1',maximum=500;
  const text=(s,n=72)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f]/.test(s);
  function clean(s){return String(s||'').trim().normalize('NFC');}
  function validate(ok,message='Die Datei enthält ein ungültiges Bauteil.'){if(!ok)throw Error(message);}
  function copyMat(m){
    validate(m&&text(m.name,100)&&kinds.includes(m.kind)&&Number.isFinite(m.thickness)&&m.thickness>=.001&&m.thickness<=100000&&Number.isFinite(m.rate)&&m.rate>=0&&m.rate<=1000000,'Material oder Stärke ungültig.');
    return {name:m.name,kind:m.kind,thickness:m.thickness,rate:m.rate};
  }
  function line(points,operation,closed){
    const arcs=Exports.ringCurve?.(points),arcSpans=[];
    if(arcs)for(let i=0;i<arcs.length;){
      const arc=arcs[i],start=i++;
      if(!arc)continue;
      while(i<arcs.length&&arcs[i]===arc)i++;
      arcSpans.push([start,i,arc.x,arc.y,arc.r]);
    }
    return {points:points.map(([x,y])=>[x,y]),operation,closed,layer:operation.toUpperCase(),...(arcSpans.length?{arcSpans}:{})};
  }
  function paths(p){
    return [...p.rings.map((r,i)=>line(r,p.drills?.includes(i)?'drill':'cut',true)),
      ...(p.operations||[]).map(o=>line(o.points,o.operation,!!o.closed))];
  }
  function cleanPath(q){
    validate(q&&['cut','drill','engrave','pocket'].includes(q.operation)&&typeof q.closed==='boolean'&&
      (q.closed||q.operation==='engrave')&&Array.isArray(q.points)&&q.points.length>=(q.closed?3:2)&&
      q.points.every(v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e8)));
    const o={points:q.points,closed:q.closed,operation:q.operation,layer:q.operation.toUpperCase()};
    if(q.arcSpans!==undefined){
      validate(Array.isArray(q.arcSpans)&&q.arcSpans.length<=q.points.length&&q.arcSpans.every(a=>Array.isArray(a)&&a.length===5&&a.every(Number.isFinite)));
      o.arcSpans=q.arcSpans;
    }
    return o;
  }
  function asFile(item,materialId='',on=true,n=item.qty){
    const name=item.name.replace(/[^\p{L}\p{N}._-]+/gu,'-').slice(0,68)+'.dxf';
    const f=editedFile({name,text:'',edited:structuredClone(item.paths),tol:.001,
      items:[{name:item.name,qty:n,step:item.step,materialId,on}]});
    const p=f.items[0];
    validate(f.items.length===1&&!f.warnings.length&&!f.open.length&&p.rings.length+p.operations.length===item.paths.length,
      'Das Bibliotheksteil „'+item.name+'“ enthält unvollständige oder überlappende Konturen.');
    return f;
  }
  function parse(item){
    validate(item&&text(item.name)&&text(item.folder)&&text(item.category)&&typeof item.favorite==='boolean'&&
      Number.isInteger(item.qty)&&item.qty>=1&&item.qty<=groups099.max&&(item.step===0||rotations.includes(item.step))&&
      Array.isArray(item.paths)&&item.paths.length>=1&&item.paths.length<=6000);
    const record={id:uid(),name:clean(item.name),folder:clean(item.folder),category:clean(item.category),
      favorite:item.favorite,qty:item.qty,step:item.step,material:copyMat(item.material),paths:item.paths.map(cleanPath)};
    const f=asFile(record),p=f.items[0];
    return {...record,w:p.w,h:p.h};
  }
  function preview(item){
    const strokes=item.paths.filter(p=>p.operation==='engrave'||p.operation==='pocket');
    const rings=item.paths.filter(p=>p.operation==='cut'||p.operation==='drill').map(p=>p.points);
    return '<svg class="libDrawing" viewBox="'+[-item.w*.07,-item.h*.07,item.w*1.14,item.h*1.14].join(' ')+'">'+
      '<path fill-rule="evenodd" d="'+pathD(rings)+'"/>'+strokes.map(p=>'<polyline points="'+p.points.map(v=>v.join(',')).join(' ')+'"/>').join('')+'</svg>';
  }
  // Serialize updates in IndexedDB. An older view cannot overwrite a change
  // made by a second app window, including a concurrent import.
  function catalog(state=null,entries=null){
    if(entries){
      validate(entries.length<=maximum,'Die Bibliothek unterstützt bis zu '+maximum+' Bauteile.');
      validate(new Blob([JSON.stringify({format,entries})]).size<=limits.file,'Bibliothek größer als 25 MB. Bitte weniger Bauteile speichern.');
    }
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('cm-nesting-parts',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('library');
      req.onerror=()=>reject(Error('Lokale Bauteilbibliothek nicht verfügbar.'));
      req.onsuccess=()=>{
        const db=req.result;
        const tx=db.transaction('library',entries?'readwrite':'readonly'),store=tx.objectStore('library');
        const read=store.get('catalog');
        let data,problem;
        read.onsuccess=()=>{
          data=read.result||{revision:0,entries:[]};
          if(!entries)return;
          if(state.revision!==data.revision){
            problem=Error('Die Bibliothek wurde in einem anderen Fenster geändert. Bitte neu öffnen.');
            tx.abort();return;
          }
          data={revision:data.revision+1,entries};
          store.put(data,'catalog');
        };
        tx.oncomplete=()=>{db.close();resolve(data);};
        tx.onabort=()=>{db.close();reject(problem||Error('Lokales Speichern fehlgeschlagen. Der bisherige Bestand bleibt erhalten.'));};
      };
    });
  }
  const promptError=error=>dialog('Bauteilbibliothek','<p>'+esc(error.message)+'</p>',[['Schließen'],['Neu öffnen',()=>open(),'primary']]);
  const fmtSize=item=>fmt(item.w,3)+' × '+fmt(item.h,3)+' mm';
  const sort=(a,b)=>materialOrder.compare(a,b);
  const values=(list,key)=>[...new Set(list.map(item=>item[key]))].sort(sort);
  function materialId(m){
    return work.materials.find(a=>a.kind===m.kind&&a.name===m.name&&Math.abs(a.thickness-m.thickness)<1e-8)?.id;
  }
  function insert(item,n,filler,matId){
    if(!Number.isInteger(n)||n<1||n+count()>(filler?groups099.limit:groups099.max))
      throw Error(filler?'Maximal 500 Teile einschließlich Füllteilen.':'Bitte höchstens 5.000 Teile auswählen.');
    const model=structuredClone(work);
    if(!matId){
      matId=uid();
      model.materials.push({...item.material,id:matId});
    }
    checkWork(model,cfg);
    const next=asFile(item,matId,!filler,n);
    const size=sizeOf(next);
    if(size>limits.file)throw Error('Bauteil größer als 25 MB.');
    fileBudget(sheetSources()+1,size+files.reduce((sum,f)=>sum+sizeOf(f),0));
    if(filler)next.items[0].fillRule={min:0,max:n,priority:2};
    const commit=()=>{
      work=model;demo=false;changed=true;file=files.length;files.push(next);indexParts();
      const p=next.items[0];selected=p.id;
      if(!filler){
        mode='source';resetView();changedPlan();showPane('main');toast(n+' × '+item.name+' zum Auftrag hinzugefügt.');
      }else{
        render();
        if(result?.sheets?.length&&!result.missing.length){
          if(typeof filler==='function')filler(p.id);
          else fillDialog(p.id);
        }
        else toast('Füllteil im Projekt hinterlegt. Nach der Anordnung über „Restflächen füllen“ aktivieren.',4700);
      }
    };
    if(!filler&&result?.sheets?.length){
      confirmAction('Bauteil zum Auftrag hinzufügen?',n+' × '+item.name+' hinzufügen und die aktuelle Belegung verwerfen?','Hinzufügen',commit);
    }else commit();
  }
  const favoriteSvg='<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="m12 2 3.1 6.3 7 1-5.1 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5.1-5 7-1z"/></svg>';
  async function open(fromFill=false,initial=''){
    if(worker||batch||document.body.inert)return;
    const session=uid();
    dialog('Bauteilbibliothek','<div id="libLoading" data-session="'+session+'">Bibliothek wird geladen …</div>',[['Schließen']]);
    let data;
    try{data=await catalog();}catch(e){if($('libLoading')?.dataset.session===session&&modal.open)promptError(e);return;}
    if(!modal.open||$('libLoading')?.dataset.session!==session)return;
    show(data,fromFill,initial);
  }
  function show(state,fromFill=false,initial='',filter={}){
    const list=state.entries;
    const filters=(key,caption)=>choice([['',caption],...values(list,key).map(x=>[x,x])],filter[key]||'');
    const html='<div id="partsCatalog">'+
      '<div class="libHead"><input type="search" aria-label="Bauteil suchen" placeholder="Bauteil oder Material suchen" id="libQ" value="'+esc(filter.q||'')+'">'+
      '<select aria-label="Ordner" id="libFolder">'+filters('folder','Alle Ordner')+'</select>'+
      '<select aria-label="Kategorie" id="libCategory">'+filters('category','Alle Kategorien')+'</select>'+
      '<button id="libFavorites" title="Nur Favoriten" aria-pressed="'+(!!filter.stars)+'">'+favoriteSvg+'Favoriten</button></div>'+
      '<div class="libPanes"><div><div id="libList" class="scroll"></div><small id="libCount"></small></div><div id="libPreview"></div></div>'+
      '<div class="libFoot"><button id="libNew">'+icon('add')+'Aus Projekt speichern</button>'+
      '<input type="file" id="libFile" accept=".cmteile" hidden><button id="libImport">'+icon('import')+'Importieren</button>'+
      '<button id="libExport">'+icon('download')+'Exportieren</button></div></div>';
    let chosen=list.find(item=>item.id===initial),visible=[];
    function add(filler){
      try{insert(chosen,readNum('libQty'),filler,$('libMat').value);}
      catch(e){dialog('Hinzufügen nicht möglich',esc(e.message),[['Zurück',()=>open(fromFill,chosen.id)]]);}
    }
    const actions=[[fromFill?'Zurück':'Schließen',typeof fromFill==='function'?fromFill:fromFill?()=>fillDialog():null]];
    if(!fromFill)actions.push(['Als Füllteil',()=>add(true),'libAsExtra']);
    actions.push([fromFill?'Als Füllteil übernehmen':'Zum Auftrag',()=>add(fromFill),'primary']);
    dialog('Bauteilbibliothek',html,actions);
    const root=$('partsCatalog');
    const live=()=>modal.open&&$('partsCatalog')===root;
    const search=()=>({q:$('libQ').value,stars:$('libFavorites').ariaPressed==='true',folder:$('libFolder').value,category:$('libCategory').value});
    const refresh=async(entries,id='',query=search())=>{
      try{
        root.inert=true;
        const next=await catalog(state,entries);
        if(live())show(next,fromFill,id,query);
      }catch(e){if(live())promptError(e);}
    };
    const setEnabled=()=>{
      const n=readNumIfPresent();
      for(const b of $('modalButtons').querySelectorAll('.primary,.libAsExtra'))b.disabled=!chosen||!Number.isInteger(n)||n<1||n>(fromFill||b.classList.contains('libAsExtra')?groups099.limit:groups099.max);
    };
    function readNumIfPresent(){return $('libQty')?readNum('libQty'):0;}
    function redraw(){
      const el=$('libPreview');
      if(!chosen){
        el.innerHTML='<div class="libEmpty">'+icon('folder')+'<b>'+(list.length?'Kein Treffer':'Noch keine Bauteile')+'</b><p>'+
          (list.length?'Ändere die Suche oder die Filter.':'Speichere ein Werkstück aus dem Projekt oder importiere eine .cmteile-Datei.')+'</p></div>';
        setEnabled();return;
      }
      const item=chosen;
      const match=materialId(item.material),mat=matOptions();
      if(!match)mat.unshift(['',matLabel(item.material)+' · neu']);
      el.innerHTML='<div class="libActions"><h3 class="ellipsis">'+esc(item.name)+'</h3>'+
      '<button class="icon" title="Bearbeiten" id="libEdit">'+icon('edit')+'</button>'+
      '<button class="icon" title="Aus Bibliothek löschen" id="libRemove">'+icon('trash')+'</button></div>'+
      '<div class="libDrawingBox">'+preview(item)+'</div><p class="libMeta">'+fmtSize(item)+' · '+esc(item.folder)+' / '+esc(item.category)+'</p>'+
      '<div class="libAssign">'+choose('libMat','Material und Stärke',mat,match||'')+
      field('libQty',fromFill?'Max. extra':'Stückzahl',item.qty)+'</div>'+
      '<small>Als Füllteil gilt die Menge als Obergrenze.</small>';
      $('libQty').step='1';$('libQty').min=1;$('libQty').max=fromFill?groups099.limit:groups099.max;
      $('libQty').oninput=setEnabled;
      $('libEdit').onclick=()=>edit(state,item,fromFill);
      $('libRemove').onclick=()=>confirmAction('Bauteil löschen?',item.name+' aus der Bibliothek entfernen? Projekte bleiben unverändert.','Löschen',async()=>{
        try{await catalog(state,list.filter(r=>r!==item));await open(fromFill);}
        catch(e){promptError(e);}
      });
      setEnabled();
    }
    function renderEntries(){
      const f=search(),q=clean(f.q).toLocaleLowerCase('de-DE');
      visible=list.filter(r=>(!f.stars||r.favorite)&&(!f.folder||f.folder===r.folder)&&(!f.category||f.category===r.category)&&
        (!q||[r.name,r.folder,r.category,matLabel(r.material),fmtSize(r)].join(' ').toLocaleLowerCase('de-DE').includes(q)))
        .sort((a,b)=>sort(a.name,b.name)||sort(a.folder,b.folder)||a.material.thickness-b.material.thickness);
      if(!visible.includes(chosen))chosen=visible[0];
      $('libList').innerHTML=visible.map((r,i)=>'<div class="libRow'+(r===chosen?' selected':'')+'">'+
        '<button data-lib-item="'+i+'">'+preview(r)+'<span><b class="ellipsis">'+esc(r.name)+'</b>'+
        '<small class="ellipsis">'+esc(matLabel(r.material))+'</small><small class="ellipsis">'+fmtSize(r)+' · '+r.qty+' ×</small></span></button>'+
        '<button class="icon" data-lib-star="'+i+'" title="Favorit umschalten" aria-pressed="'+r.favorite+'">'+favoriteSvg+'</button></div>').join('');
      $('libCount').textContent=visible.length+' von '+list.length+' Bauteilen · Lokal auf diesem PC';
      redraw();
    }
    $('libList').onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-lib-item')){
        chosen=visible[+b.dataset.libItem];
        for(const row of $('libList').children)row.classList.toggle('selected',row===b.parentElement);
        redraw();
      }else if(b.hasAttribute('data-lib-star')){
        const star=visible[+b.dataset.libStar];
        refresh(list.map(r=>r===star?{...r,favorite:!r.favorite}:r),star.id);
      }
    };
    $('libQ').oninput=$('libFolder').onchange=$('libCategory').onchange=renderEntries;
    $('libFavorites').onclick=e=>{const b=e.currentTarget;b.ariaPressed=String(b.ariaPressed!=='true');renderEntries();};
    $('libNew').disabled=!parts.length;
    $('libNew').onclick=()=>edit(state,null,fromFill,selected>=0?selected:0);
    $('libExport').disabled=!list.length;
    $('libExport').onclick=()=>download('CM-Bauteilbibliothek.cmteile',JSON.stringify({format,entries:list}),'application/json');
    $('libImport').onclick=()=>$('libFile').click();
    $('libFile').onchange=async e=>{
      const f=e.target.files[0];if(!f)return;
      e.target.value='';
      try{
        validate(f.size&&f.size<=limits.file,'Die Bibliotheksdatei darf höchstens 25 MB groß sein.');
        const incoming=JSON.parse(await f.text());
        if(!live())return;
        validate(incoming?.format===format&&Array.isArray(incoming.entries)&&incoming.entries.length>0&&incoming.entries.length<=maximum,
          'Bitte eine .cmteile-Datei mit 1 bis '+maximum+' Bauteilen auswählen.');
        const key=({id,...rest})=>JSON.stringify(rest),known=new Set(list.map(key));
        const add=[];
        for(const source of incoming.entries){
          const item=parse(source),k=key(item);
          if(!known.has(k)){add.push(item);known.add(k);}
        }
        if(!add.length)return toast('Alle Bauteile sind bereits vorhanden.');
        confirmAction('Bibliothek ergänzen?',add.length+' neue Bauteile übernehmen? Vorhandene Einträge bleiben unverändert.','Importieren',async()=>{
          try{await catalog(state,list.concat(add));await open(fromFill,add[0].id);}
          catch(e){promptError(e);}
        });
        $('modalButtons').firstElementChild.onclick=()=>open(fromFill);
      }catch(e){if(live())dialog('Import nicht übernommen','Bitte die Bibliotheksdatei prüfen. '+esc(e.message),[['Zurück',()=>open(fromFill)]]);}
    };
    renderEntries();
    $('libList').querySelector('.selected')?.scrollIntoView({block:'nearest'});
  }
  function edit(state,item,fromFill,id=0){
    const choices=parts.map(p=>[String(p.id),code(p.id)+' · '+p.name+' · '+fmt(p.w)+' × '+fmt(p.h)+' mm']);
    const folders=values(state.entries,'folder'),categories=values(state.entries,'category');
    const suggest=(name,values)=>'<datalist id="'+name+'">'+values.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>';
    dialog(item?'Bibliotheksteil bearbeiten':'Bauteil speichern','<div id="libEditor">'+
      (item?'':choose('libSource','Werkstück aus dem Projekt',choices,String(id)))+
      '<div class="libEditGrid"><div class="libDrawingBox"></div><div>'+field('libName','Bezeichnung','','text')+
      '<div class="grid2">'+field('libFolderName','Ordner',item?.folder||'Werkstatt','text')+field('libCatName','Kategorie',item?.category||'Allgemein','text')+'</div>'+
      suggest('libFolderChoices',folders)+suggest('libCatChoices',categories)+
      '<div class="libAssign">'+choose('libMaterial','Material und Stärke',[],null)+field('libDefault','Stückzahl',1)+'</div>'+
      flag('libFav','Als Favorit markieren',item?.favorite||false)+'</div></div>'+
      '<small>Die Konturen und Bearbeitungen werden unabhängig vom Projekt als 2D-Bauteil gespeichert.</small>'+
      '<p id="libError" role="alert"></p></div>',[['Zurück',()=>open(fromFill,item?.id)],['Speichern',null,'primary']]);
    $('libDefault').min=1;$('libDefault').max=groups099.max;$('libDefault').step=1;
    $('libFolderName').setAttribute('list','libFolderChoices');$('libCatName').setAttribute('list','libCatChoices');
    const source=()=>item||parts[+$('libSource').value];
    function current(){
      const p=source(),m=item?item.material:materialFor(p);
      const match=item?materialId(m):p.materialId||work.defaultMat;
      const options=matOptions();
      if(!match)options.unshift(['',matLabel(m)]);
      $('libMaterial').innerHTML=choice(options,match||'');
      $('libName').value=p.name;$('libDefault').value=p.qty;
      document.querySelector('#libEditor .libDrawingBox').innerHTML=preview(item||{paths:paths(p),w:p.w,h:p.h})+'<b>'+fmtSize(p)+'</b>';
    }
    if(!item)$('libSource').onchange=current;
    current();
    const save=$('modalButtons').querySelector('.primary');
    save.onclick=async()=>{
      try{
        save.disabled=true;
        const p=source(),material=work.materials.find(m=>m.id===$('libMaterial').value)||item?.material;
        validate(text($('libName').value)&&text($('libFolderName').value)&&text($('libCatName').value),'Bitte Bezeichnung, Ordner und Kategorie eintragen.');
        validate($('libDefault').checkValidity()&&Number.isInteger(readNum('libDefault')),'Bitte 1 bis 5.000 Stück angeben.');
        const entry=parse({name:$('libName').value,folder:$('libFolderName').value,category:$('libCatName').value,
          favorite:$('libFav').checked,qty:readNum('libDefault'),step:p.step||0,material,paths:item?item.paths:paths(p)});
        const next=item?state.entries.map(r=>r===item?entry:r):state.entries.concat(entry);
        await catalog(state,next);
        if(modal.open&&save.isConnected)await open(fromFill,entry.id);
      }catch(e){if(save.isConnected){save.disabled=false;$('libError').textContent=e.message;}}
    };
  }
  async function savePart(id){
    if(!parts[id]||worker||batch)return;
    const currentPart=parts[id];
    try{
      const data=await catalog();
      if(parts[id]===currentPart&&!modal.open&&!worker&&!batch)edit(data,null,false,id);
    }catch(e){promptError(e);}
  }
  return {open,savePart};
})();
function saveLibraryPart(id){ CMPartsLibrary.savePart(id); }
function openPartsLibrary(fromFill=false){ CMPartsLibrary.open(fromFill); }
if($('partsLibrary'))$('partsLibrary').onclick=()=>openPartsLibrary();
