/* A project has a stable archive ID. The recovery key stays unique per tab.
   IndexedDB transactions cover the index and its (possibly large) payload together. */
const projectHistory098=(()=>{
  const id=()=>archiveId;
  const dbName='cm-nesting-history',autoLimit=12,autoBytes=250*1024*1024;
  let queue=Promise.resolve();
  function tx(mode,act){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(dbName,1);
      req.onupgradeneeded=()=>{
        const db=req.result;
        db.createObjectStore('versions',{keyPath:'key'}).createIndex('project','project');
        db.createObjectStore('documents');db.createObjectStore('folders');
      };
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,t=db.transaction(['versions','documents','folders'],mode);
        let done;
        t.oncomplete=()=>{db.close();resolve(done?.());};
        t.onabort=()=>{db.close();reject(t.error);};
        try{done=act(...['versions','documents','folders'].map(s=>t.objectStore(s)));}
        catch(e){t.abort();reject(e);}
      };
    });
  }
  const get=key=>tx('readonly',(_,docs)=>{const r=docs.get(key);return ()=>r.result;});
  const all=project=>tx('readonly',(v,_,folders)=>{
    const a=project?v.index('project').getAll(project):v.getAll(),b=folders.getAll();
    return ()=>({rows:a.result.sort((l,r)=>r.time-l.time),folders:new Map(b.result.map(f=>[f.id,f.name]))});
  });
  const putFolder=(key,name)=>tx('readwrite',(_,d,f)=>{if(name)f.put({id:key,name},key);else f.delete(key);});
  function fingerprint(value){
    const s=JSON.stringify(value);
    let code=0;
    for(let i=0;i<s.length;i++)code=Math.imul(code^s.charCodeAt(i),16777619);
    return code;
  }
  // Retain full geometry in the document only. The preview has a bounded vertex budget.
  function snapshot(s={title:$('title').value,files,work,cfg,result,archiveId}){
    const stocks=stockList(s.cfg,s.work),items=s.files.flatMap(f=>f.items),r=s.result;
    let used=0,cost=0,net=0,area=0,extras=0;
    const shapes=[],indices=new Map();
    const plates=(r?.sheets||[]).map((parts,i)=>{
      const b=stocks.find(o=>o.id===r.stockIds[i]);
      if(!b)throw Error('Platte nicht im Bestand.');
      area+=b.w*b.h;cost+=b.price;used+=parts.length;
      const tiles=parts.map(a=>{
        const key=a.id+'_'+a.angle;
        if(!indices.has(key)){
          const bb=a.s.rings;
          const budget=Math.max(16,Math.min(1200,Math.floor(60000/Math.max(1,items.length))));
          const rings=bb.slice(0,40).map((ring,j)=>{
            const step=Math.max(1,Math.ceil(ring.length/(j?Math.max(6,budget/20):budget)));
            return ring.filter((p,k)=>k%step===0).map(([x,y])=>[+x.toFixed(2),+y.toFixed(2)]);
          });
          indices.set(key,shapes.length);shapes.push(rings);
        }
        net+=items[a.id].area||0;
        if(a.filler)extras++;
        return [indices.get(key),a.x,a.y,a.id,a.copy,a.angle,!!a.filler,!!a.locked];
      });
      return {w:b.w,h:b.h,material:b.material,thickness:b.thickness,tiles};
    });
    const quantity=items.reduce((n,p)=>n+(p.on?p.qty:0),0);
    // The index loads cheap Blob references. Decode only visible previews.
    const picture=new Blob([JSON.stringify({plates,shapes})]);
    return {project:s.archiveId,title:s.title,qty:quantity,used,cost,extras,plateCount:plates.length,picture,
      missing:quantity-(used-extras),percent:area?100*net/area:null,
      features:{title:s.title,files:fingerprint(s.files.map(f=>[f.name,f.items.map(p=>[p.rings,p.operations,p.back])])),
        parts:fingerprint(items.map(p=>[p.name,p.qty,p.on,p.step,p.materialId])),
        cfg:fingerprint(s.cfg),work:fingerprint(s.work),plan:fingerprint(encodePlan(r))}};
  }
  const labels={title:'Projektname',files:'Geometrie',parts:'Stückliste',cfg:'Platte und Abstände',work:'Material und Bearbeitung',plan:'Schnittplan'};
  const delta=(old,row)=>!old?['Erster Stand']:Object.keys(labels).filter(k=>old.features[k]!==row.features[k]).map(k=>labels[k]);
  const lang=s=>i18n.tr(s);
  function store(data,meta,kind,note){
    const run=queue.then(async()=>{
      const blob=new Blob([data]);
      if(blob.size>limits.project)throw Error('Projekt zu groß');
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join('.');
      const row={...meta,kind,note:note.slice(0,100),key:uid(),hash,bytes:blob.size+meta.picture.size};
      return tx('readwrite',(v,d)=>{
        const req=v.index('project').getAll(meta.project);
        req.onsuccess=()=>{
          const list=req.result.sort((a,b)=>b.time-a.time),last=list[0];
          if(kind==='auto'&&last?.hash===hash)return;
          row.time=Math.max(Date.now(),(last?.time||0)+1);
          row.changes=delta(last,row);
          if(!row.changes.length)row.changes.push(last.hash===hash?'Unverändert':'Projektdaten');
          v.add(row);d.add(blob,row.key);
          let n=0,bytes=0;
          for(const old of [row,...list]){
            if(old.kind!=='auto')continue;
            bytes+=old.bytes;
            if(++n>autoLimit||(n>1&&bytes>autoBytes)){v.delete(old.key);d.delete(old.key);}
          }
        };
        return ()=>true;
      });
    });
    queue=run.catch(()=>{});
    return run;
  }
  function failed(){toast('Archiv nicht verfügbar. Projekt als Datei sichern.',6000);return false;}
  async function checkpoint(note=''){
    if(!files.length||!validateSettings())return false;
    try{return await store(projectJSON(),snapshot(),'manual',note.trim());}catch{return failed();}
  }
  async function auto(meta,data){
    try{return await store(data,meta,'auto','');}catch{return failed();}
  }
  async function saved(data,meta){
    try{if(!meta)throw Error();return await store(data,meta,'auto','Projekt gespeichert');}catch{return failed();}
  }
  async function unpack(row){
    return row.picture?{...row,...JSON.parse(await row.picture.text())}:row;
  }
  function preview(c,row,i=0){
    const ctx=c.getContext('2d'),plate=row.plates[i];
    ctx.clearRect(0,0,c.width,c.height);
    if(!plate){ctx.fillStyle='#b9c9d6';ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillText(lang('Kein Schnittplan'),c.width/2,c.height/2);return;}
    const {w,h,tiles}=plate,z=Math.min((c.width-12)/w,(c.height-12)/h);
    ctx.save();ctx.translate((c.width-z*w)/2,(c.height-z*h)/2);ctx.scale(z,z);
    ctx.fillStyle='#394758';ctx.fillRect(0,0,w,h);ctx.lineWidth=1/z;ctx.strokeStyle='#142434';
    for(const [index,x,y,p,,angle,filler] of tiles){
      ctx.beginPath();
      for(const ring of row.shapes[index]){
        ring.forEach(([u,v],j)=>j?ctx.lineTo(u+x,v+y):ctx.moveTo(u+x,v+y));
        ctx.closePath();
      }
      ctx.fillStyle=filler?'#6cdbbc':palette[p%palette.length][0];ctx.fill('evenodd');ctx.stroke();
    }
    ctx.restore();
  }
  const stamp=r=>new Date(r.time).toLocaleString(document.documentElement.lang);
  const title=r=>(r.kind==='auto'||r.note==='Vor CAD-Aktualisierung'?lang(r.note):r.note)||lang(r.kind==='auto'?'Automatisch':'Manueller Stand');
  const log=r=>r.changes.map(lang).join(' · ');
  function compare(a,b){
    const fields=[['Bestellt',r=>r.qty],['Platziert',r=>r.used],['Füllteile',r=>r.extras],['Fehlende Teile',r=>r.missing],
      ['Platten',r=>r.plates.length],['Auslastung',r=>r.percent==null?'–':fmt(r.percent,2)+' %'],['Materialkosten',r=>fmt(r.cost,2)+' €']];
    dialog('Versionen vergleichen','<section id="archive098"><div class="ahPair">'+[a,b].map((r,i)=>
      '<section><strong translate="no">'+(i?'B':'A')+' · '+esc(r.title)+'</strong><p translate="no">'+esc(title(r))+' · '+esc(stamp(r))+'</p><canvas id="ahPicture'+i+'" width="720" height="312"></canvas>'+
      (r.plates.length?'<select id="ahSheet'+i+'" aria-label="Platte">'+r.plates.map((p,n)=>'<option value="'+n+'">'+(n+1)+' · '+esc(p.material)+' · '+fmt(p.w)+' × '+fmt(p.h)+' mm</option>').join('')+'</select>':'')+'</section>').join('')+
      '</div><table><thead><tr><th></th><th>A</th><th>B</th></tr></thead><tbody>'+fields.map(([n,f])=>'<tr'+(f(a)!==f(b)?' class="ahDifferent"':'')+'><td>'+n+'</td><td>'+esc(f(a))+'</td><td>'+esc(f(b))+'</td></tr>').join('')+
      '</tbody></table><p><b>Geändert</b> · '+esc(delta(a,b).map(lang).join(' · ')||lang('Unverändert'))+'</p></section>',
      [['Zurück',()=>open(true)],['Schließen',null,'primary']]);
    [a,b].forEach((r,i)=>{
      const c=$('ahPicture'+i),sel=$('ahSheet'+i);preview(c,r);
      if(sel)sel.onchange=()=>preview(c,r,+sel.value);
    });
  }
  async function restore(row){
    try{
      const payload=await get(row.key);
      if(!payload||blocked())return failed();
      activateTab(tabsOpen.length);
      const key=projectKey;
      if(await loadProject(payload,true)){
        toast('Version als eigener Reiter geöffnet.');
      }else if(projectKey===key&&!files.length&&!changed){
        // Keep the original tabs and let loadProject show its validation error.
        const tab=tabNow;
        modal.addEventListener('close',()=>{if(tabNow===tab&&projectKey===key&&!changed)closeTab(tab);},{once:true});
      }
    }catch{failed();}
  }
  function open(showAll=false){
    if(blocked())return;
    dialog('Projektarchiv','<section id="archive098"><div class="ahActions"><input id="ahNote" maxlength="100" placeholder="Notiz zum Stand" aria-label="Notiz zum Stand"><button id="ahSave" class="primary">Stand sichern</button></div>'+
      '<div class="ahActions"><input id="ahFolder" maxlength="60" placeholder="Archivordner" aria-label="Archivordner"><button class="outline" id="ahMove">Ordner zuweisen</button>'+
      (window.desktopAPI?.projectFolder?'<button id="ahDisk" class="outline">Speicherordner wählen</button>':'')+'</div>'+
      '<p class="muted" id="ahHint">Lokales Archiv · Letzte 12 automatische Stände bis 250 MB je Projekt. Manuelle Stände bleiben erhalten.</p>'+
      '<div class="ahActions"><select id="ahProject" aria-label="Projekte"><option value="this">Aktuelles Projekt</option><option value="all">Alle Projekte</option></select>'+
      '<select id="ahFilter" aria-label="Archivordner"></select><input id="ahQuery" type="search" placeholder="Projekt, Notiz oder Änderung suchen" aria-label="Archiv durchsuchen"></div>'+
      '<div class="ahActions"><p id="ahTotal"></p><button class="outline" id="ahDiff" disabled>Vergleichen</button></div>'+
      '<div id="ahRows" class="scroll"></div></section>',[['Schließen']]);
    const host=$('archive098'),rows=$('ahRows'),chosen=new Set(),who=id();
    const exists=()=>host.isConnected&&modal.open;
    let listing=[],folders=new Map();
    $('ahProject').value=showAll?'all':'this';
    $('ahSave').disabled=!files.length;
    $('ahMove').disabled=!files.length;
    let request=0,limit=30;
    function filter(){
      const text=$('ahQuery').value.trim().toLocaleLowerCase(),folder=$('ahFilter').value;
      const list=listing.filter(r=>{
        const name=folders.get(r.project)||'';
        return ($('ahProject').value==='all'||r.project===who)&&(!folder||name===folder)&&
          [r.title,name,title(r),log(r),stamp(r)].join(' ').toLocaleLowerCase().includes(text);
      });
      $('ahTotal').textContent=list.length+' · '+lang('Versionen')+' · '+chosen.size+' / 2';
      $('ahDiff').disabled=chosen.size!==2;
      rows.replaceChildren();
      if(!list.length){rows.innerHTML='<p class="muted">Keine passenden Stände im Archiv.</p>';return;}
      for(const r of list.slice(0,limit)){
        const div=document.createElement('div');div.className='ahRow';
        div.innerHTML='<input type="checkbox" aria-label="Zum Vergleich auswählen"><canvas width="270" height="130"></canvas>'+
          '<div><b translate="no">'+esc(r.title)+'</b><small>'+esc(stamp(r))+' · '+(r.plateCount??r.plates.length)+' × '+lang('Platte')+'</small>'+
          '<span translate="no">'+esc([folders.get(r.project),title(r)].filter(Boolean).join(' / '))+'</span><small>'+esc(log(r))+'</small></div>'+
          '<button class="outline" data-ah-open>Öffnen</button><button class="icon" title="Stand löschen" aria-label="Stand löschen">'+icon('trash')+'</button>';
        const cb=div.querySelector('input');cb.checked=chosen.has(r);
        cb.onchange=()=>{
          if(cb.checked&&chosen.size===2){cb.checked=false;toast('Bitte zwei Stände auswählen.');return;}
          if(cb.checked)chosen.add(r);else chosen.delete(r);
          $('ahTotal').textContent=list.length+' · '+lang('Versionen')+' · '+chosen.size+' / 2';
          $('ahDiff').disabled=chosen.size!==2;
        };
        div.querySelector('[data-ah-open]').onclick=()=>{modal.close();restore(r);};
        div.querySelector('.icon').onclick=()=>{
          modal.close();confirmAction('Stand löschen?',r.title+' · '+stamp(r),'Löschen',async()=>{
            try{await tx('readwrite',(v,d)=>{v.delete(r.key);d.delete(r.key);});open(showAll);}catch{failed();}
          });
        };
        rows.appendChild(div);
        const thumb=div.querySelector('canvas');
        const watch=new IntersectionObserver(entries=>{
          if(!div.isConnected)watch.disconnect();
          else if(entries.some(entry=>entry.isIntersecting)){
            watch.disconnect();
            unpack(r).then(detail=>{if(div.isConnected)preview(thumb,detail);}).catch(failed);
          }
        },{root:rows,rootMargin:'160px'});
        watch.observe(thumb);
      }
      if(list.length>limit){
        const more=document.createElement('button');
        more.textContent='Weitere anzeigen';more.className='outline full';
        more.onclick=()=>{limit+=30;filter();};rows.append(more);
      }
    }
    async function refresh(){
      try{
        const tag=++request;
        await queue;
        const data=await all($('ahProject')?.value==='this'?who:null);
        if(!exists()||tag!==request)return;
        listing=data.rows;folders=data.folders;chosen.clear();
        $('ahFolder').value=folders.get(who)||'';
        $('ahFilter').innerHTML='<option value="">Alle Ordner</option>';
        for(const name of [...new Set(folders.values())].sort())$('ahFilter').append(new Option(name,name));
        filter();
      }catch{if(exists())$('ahHint').textContent='Archiv nicht verfügbar. Projekt als Datei sichern.';}
    }
    $('ahDiff').onclick=async()=>{
      if(chosen.size!==2)return;
      try{
        const pair=await Promise.all([...chosen].sort((a,b)=>a.time-b.time).map(unpack));
        if(exists())compare(...pair);
      }catch{failed();}
    };
    $('ahProject').onchange=()=>{limit=30;refresh();};
    $('ahQuery').oninput=$('ahFilter').onchange=()=>{limit=30;chosen.clear();filter();};
    $('ahMove').onclick=async()=>{
      try{await putFolder(who,$('ahFolder').value.trim());await refresh();}
      catch{failed();}
    };
    if($('ahDisk'))$('ahDisk').onclick=async()=>{
      try{
        const target=await window.desktopAPI.projectFolder(who);
        if(exists()&&target)$('ahHint').textContent=lang('Speicherordner')+' · '+target;
      }catch{failed();}
    };
    $('ahSave').onclick=async e=>{
      const btn=e.currentTarget;btn.disabled=true;
      const ok=await checkpoint($('ahNote').value);
      if(!exists())return;
      btn.disabled=false;
      if(!ok){$('ahHint').textContent='Projekt und Speicherplatz prüfen.';return;}
      $('ahQuery').value=$('ahNote').value='';$('ahProject').value='this';
      await refresh();
    };
    refresh();
  }
  $('versions098').onclick=()=>open();
  return {id,snapshot,checkpoint,auto,saved,open};
})();
