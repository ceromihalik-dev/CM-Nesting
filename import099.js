/* DXF preview. Keep source bytes and explicit choices; never overwrite a CAD file. */
const import099=(()=>{
  const names={cut:'Kontur',drill:'Bohrung',pocket:'Tasche',engrave:'Gravur',guide:'Hilfslinie'};
  const maxLength=4000000;
  const colors={cut:'var(--blue)',drill:'var(--green)',pocket:'var(--accent)',engrave:'var(--ixViolet)',guide:'var(--soft)'};
  const filename=s=>s.split(/[\\/]/).at(-1).normalize('NFC').trim().toLowerCase();
  const id=s=>filename(s).replace(/\.dxf$/,'');
  const suffix=/[ _.-](?:u|unten|unterseite|back|rear|bottom|rueckseite|rückseite)$/i;
  const stem=s=>id(s).replace(suffix,'');
  const canonical=s=>s.trim().toUpperCase().replace(/[\s.:-]+/g,'_');
  function inferred(layer){
    const l=canonical(layer);
    if(/^(?:BEZUG|HILFE|HILFSLINIE|REFEREN[ZC]E?|CONSTRUCTION|GUIDE|NICHT_FRAESEN|DEFPOINTS)(?:_|$)/.test(l))return 'guide';
    if(/^(?:GRAVUR|GRAVIEREN|GRAV|ENGRAV(?:E|ING)|ETCH|MARKIERUNG|MARK)(?:_|\d|$)/.test(l))return 'engrave';
    if(/^(?:BOHRUNG(?:EN)?|BOHREN|DRILL(?:ING)?|BORE)(?:_|\d|$)/.test(l))return 'drill';
    if(/^(?:TASCHE[N]?|POCKETS?|NUT|T\d{1,4}_(?:NUT|LOETEN|LÖTEN|LAGER|KONTAKT|ABGANG|KABEL|OPAL|COB|MUTTER|TASCHE|POCKET))(?:_|\d|$)/.test(l))return 'pocket';
    return 'cut';
  }
  function mapping(m){
    if(!Array.isArray(m)||m.length>50000||m.some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'||!Object.hasOwn(names,r[1])))throw Error('Ungültige Ebenenzuordnung.');
    return new Map(m);
  }
  function marked(raw,map){
    const roles=mapping(map);
    return {...raw,paths:raw.paths.map(q=>({...q,operation:roles.get(q.layer)||q.operation||inferred(q.layer)}))};
  }
  function outline(a){
    return /^(AUSSEN|AUßEN|OUTER|OUTSIDE|OUTLINE|CONTOUR|UMRISS|BEZUG|REFERENCE|RAHMEN)(_|$)/.test(canonical(a));
  }
  function reference(paths){
    let best=null;
    for(const q of paths)if(q.closed&&outline(q.layer)&&['cut','guide'].includes(q.operation)){
      const b=G.box(q.points);
      if(!best||b.w*b.h>best.w*best.h)best=b;
    }
    return best;
  }
  function reserve(part,points){
    const b=G.box(points);
    if(b.l>=0&&b.t>=0&&b.r<=part.w&&b.b<=part.h)return;
    const o=part.envelope099||{l:0,t:0,r:part.w,b:part.h};
    part.envelope099={l:Math.min(o.l,b.l),t:Math.min(o.t,b.t),r:Math.max(o.r,b.r),b:Math.max(o.b,b.b)};
    part.protect099=true;
  }
  // An edge pocket may deliberately run off the blank. Only attach it when
  // a unique workpiece intersects the path. Reserve the complete tool outline.
  function crossing(items,q){
    if(!q.closed||q.operation!=='pocket'||q.points.length<3)return false;
    const bb=G.box(q.points),hits=[];
    for(const p of items){
      if(bb.l>p.x+p.w||bb.t>p.y+p.h||bb.r<p.x||bb.b<p.y)continue;
      const pts=q.points.map(([x,y])=>[x-p.x,y-p.y]);
      const r=p.rings[0];
      if(!pts.some(v=>G.inside(v,r))&&!r.some(v=>G.inside(v,pts))&&!G.collide(G.shape({rings:[pts]},0),bb.l,bb.t,G.shape({rings:[r]},0),p.x,p.y,.000001))continue;
      hits.push([p,pts]);
    }
    if(hits.length!==1)return false;
    const [p,points]=hits[0];
    p.operations.push({points,closed:true,operation:q.operation,layer:q.layer});
    p.protect099=true;
    reserve(p,points);
    return true;
  }
  function connectBack(f,back,raw){
    if(!back)return;
    if(f.items.length!==1)throw Error('Die Vorderseite muss genau ein Werkstück enthalten.');
    if(typeof back.text!=='string'||typeof back.name!=='string'||!back.name.toLowerCase().endsWith('.dxf')||
      back.name.length>200||!['x','y'].includes(back.axis)||new TextEncoder().encode(back.text).length>limits.file)throw Error('Ungültige Rückseite.');
    const input=marked(raw||readDXF(back.text,f.unit),back.map);
    if(input.warnings.length)throw Error(back.name+' · '+input.warnings[0]);
    const p=f.items[0],ref=reference(input.paths);
    if(ref&&(Math.abs(ref.w-p.w)>.05||Math.abs(ref.h-p.h)>.05))throw Error('Die Maße der Rückseite passen nicht zur Vorderseite.');
    const left=ref?.l??p.x,top=ref?.t??p.y;
    const ops=[];
    for(const q of input.paths){
      if(q.operation==='guide')continue;
      if(q.operation==='cut')throw Error('Kontur auf der Rückseite als Hilfslinie oder Bearbeitung zuweisen.');
      if(!q.closed&&q.operation!=='engrave')throw Error('Offene Kontur auf der Rückseite. Zuordnung prüfen.');
      const points=q.points.map(([x,y])=>[x-left,y-top]);
      if(points.some(([x,y])=>x<-.001||y<-.001||x>p.w+.001||y>p.h+.001))throw Error('Rückseite außerhalb der Werkstückmaße. Bezug prüfen.');
      ops.push({...q,points});
    }
    if(!ops.length)throw Error('Keine Bearbeitungen auf der Rückseite.');
    Exports.trackCurves?.([{x:left,y:top,rings:[],operations:ops}],input.paths);
    p.back={name:back.name,axis:back.axis,operations:ops};
    p.protect099=true;
  }
  // RFC-style quoted cells including doubled quotes, embedded line breaks,
  // German decimal commas and UTF-8/Windows-1252 output from spreadsheets.
  function csv(s){
    const source=s.replace(/^\uFEFF/,'').replace(/^sep=(.)\r?\n/i,'');
    const header=source.split(/\r?\n/,1)[0].replace(/"(?:[^"]|"")*"/g,'');
    const sep=[';',',','\t'].sort((a,b)=>header.split(b).length-header.split(a).length)[0];
    let row=[],cell='',quoted=false,done=false,table=[];
    const invalid=()=>{throw Error('Ungültige CSV-Datei. Trennzeichen und Anführungszeichen prüfen.');};
    for(let i=0;i<=source.length;i++){
      const c=source[i]??'\n';
      if(quoted){
        if(c==='"'){if(source[i+1]==='"'){cell+='"';i++;}else{quoted=false;done=true;}}
        else cell+=c;
      }else if(c==='"'&&!cell&&!done)quoted=true;
      else if(c===sep||c==='\n'||c==='\r'){
        if(cell.length>8192||row.length>=128||table.length>10000)invalid();
        row.push(cell.trim());cell='';done=false;
        if(c!==sep){if(row.some(Boolean))table.push(row);row=[];if(c==='\r'&&source[i+1]==='\n')i++;}
      }else if(done||c==='"'){if(c!==' ')invalid();}
      else cell+=c;
    }
    if(quoted||table.length<2)invalid();
    const keys=table.shift().map(x=>x.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,''));
    function col(...choices){for(const k of choices)if(keys.includes(k))return keys.indexOf(k);return -1;}
    const file=col('dateivorn','datei','dateiname','dxf','dxfdatei','file','filename','front','vorderseite','id','teil','part'),
      count=col('anzahl','stuckzahl','menge','qty','quantity','stuck','count'),
      name=col('werkstuck','bezeichnung','name','teilname','partname'),
      mat=col('material','werkstoff'),thick=col('einkaufmm','starke','starkemm','materialstarke','dicke','dickemm','thickness','thicknessmm','fertigmm'),
      rear=col('dateiunten','ruckseite','unterseite','back','backfile','dateihinten');
    if(file<0||count<0)throw Error('Spalten für Datei und Anzahl fehlen.');
    const data=new Map();
    for(const row of table){
      const key=id(row[file]||''),qty=Number(row[count]),mm=row[thick]?.replace(',','.'),material=row[mat]||'';
      if(!key||row.length!==keys.length||data.has(key)||!/^\d+$/.test(row[count])||qty<1||qty>groups099.max||
         material.length>72||mm&&(!/^\d*\.?\d+$/.test(mm)||+mm<.001||+mm>100000))
        throw Error('Stückliste prüfen. Datei, Stückzahl oder Stärke ist ungültig oder doppelt.'+' · '+(row[file]||'–').slice(0,100));
      const value={qty,material,thickness:mm?+mm:null,name:(row[name]||'').slice(0,72),rear:row[rear]?id(row[rear]):''};
      data.set(key,value);
    }
    return data;
  }
  async function loadCsv(f){
    if(!f||!f.size||f.size>maxLength)throw Error('CSV-Datei fehlt oder ist größer als 4 MB.');
    return csv(decodeText('liste.dxf',new Uint8Array(await f.arrayBuffer())));
  }
  function material(w,row){
    if(!row.material&&!row.thickness)return '';
    const standard=materialFor({},w),thickness=row.thickness??standard.thickness;
    const name=row.material||standard.name;
    const kind=/sperrholz|plywood/i.test(name)?'Sperrholz':/aluminium|stahl|messing|metall/i.test(name)?'Metall':
      /kunststoff|pmma|acryl|pvc/i.test(name)?'Kunststoff':/mdf/i.test(name)?'MDF':/multiplex/i.test(name)?'Multiplex':
      /massiv/i.test(name)?'Massivholz':row.material?'Sonstiges':standard.kind;
    const norm=s=>s.toLowerCase().replace(/[\s·-]/g,'');
    let m=w.materials.find(t=>Math.abs(t.thickness-thickness)<.00001&&[t.name,t.name+t.kind,t.kind+t.name].some(v=>norm(v)===norm(name)));
    if(!m){const title=kind==='Sperrholz'&&/sperrholz$/i.test(name)&&name.length>9?name.slice(0,-9).trim():name; m={id:uid(),kind,name:title||name,thickness,rate:0};w.materials.push(m);}
    return m.id;
  }
  const dxf=f=>cadExtension(f.name)==='dxf';
  const isList=f=>cadExtension(f.name)==='csv';
  const requests=input=>input.some(isList)||input.every(dxf)&&input.some(f=>suffix.test(id(f.name)));
  const special=list=>list.every(dxf)&&list.some(f=>f.drawingPaths.some(q=>inferred(q.layer)!=='cut'&&!/^(GRAVUR|BOHRUNG|TASCHE)$/.test(q.layer)));
  const review=list=>show(list.map(f=>entry(f.name,f.text)));
  function entry(name,text){
    if(name.length>200)throw Error('Dateiname zu lang.');
    const raw=readDXF(text,'auto');
    if(!raw.paths.length)throw Error(name+' · '+(raw.warnings[0]||'Keine 2D-Kontur gefunden.'));
    const layerList=new Map();
    for(const q of raw.paths){
      if(!layerList.has(q.layer))layerList.set(q.layer,{role:q.operation||inferred(q.layer),count:0});
      layerList.get(q.layer).count++;
    }
    return {name,text,raw,layerList,map:new Map(),back:-1,axis:'x'};
  }
  async function open(pick){
    if(!pick.length||blocked())return;
    const listed=pick.filter(isList),cad=pick.filter(dxf);
    const job=startBatch('DXF-Import');
    let docs=[],table=null,msg='';
    try{
      if(pick.length!==listed.length+cad.length||listed.length>1)throw Error('Nur DXF-Dateien und eine CSV-Stückliste auswählen.');
      fileBudget(cad.length,cad.reduce((s,f)=>s+f.size,0));
      for(const f of cad){
        if(!f.size||f.size>limits.file)throw Error(f.name+' · CAD-Datei überschreitet 25 MB.');
        const bytes=new Uint8Array(await f.arrayBuffer());checkBatch(job);
        docs.push(entry(f.name,decodeText(f.name,bytes)));
      }
      if(listed.length)table=await loadCsv(listed[0]);
      checkBatch(job);
    }catch(e){msg=e.message;}
    finally{finishBatch(job);}
    if(job.aborted)return;
    if(msg)return dialog('DXF-Import',esc(msg),[['Schließen']]);
    if(!docs.length&&table){
      if(demo||!files.length||files.some(f=>!dxf(f)))return dialog('DXF-Import','Bitte die DXF-Dateien zusammen mit der CSV-Datei auswählen.',[['Schließen']]);
      return show(files,table,listed[0].name,true);
    }
    show(docs,table,listed[0]?.name);
  }
  function pairs(docs,table){
    const lookup=new Map();
    docs.forEach((f,i)=>{
      const key=id(f.name);
      lookup.set(key,lookup.has(key)?-1:i);
    });
    const used=new Set();
    function link(i,j){
      if(i==null||j==null||i===j||i<0||j<0||used.has(i)||used.has(j))return false;
      docs[i].back=j;used.add(i);used.add(j);return true;
    }
    for(const [key,r] of table||[])if(r.rear&&lookup.has(key)){
      const i=lookup.get(key),j=lookup.get(r.rear);
      if(!link(i,j))throw Error('Rückseite fehlt oder ist nicht eindeutig.'+' · '+r.rear);
    }
    docs.forEach((f,i)=>{if(stem(f.name)!==id(f.name))link(lookup.get(stem(f.name)),i);});
  }
  function build(f,back){
    const side=back?{name:back.name,text:back.text,map:[...back.map],axis:f.axis}:undefined;
    const memo=JSON.stringify([[...f.map],f.back,f.axis,side?.map]);
    if(f.memo!==memo){
      const built=makeFile({name:f.name,text:f.text,import099:{map:[...f.map],back:side}},f.raw,back?.raw);
      if(!built.items.length)throw Error('Keine geschlossenen Werkstücke erkannt.');
      const paths=built.drawingPaths.filter(q=>['engrave','pocket'].includes(q.operation));
      if(paths.length!==built.items.reduce((s,p)=>s+p.operations.length,0))throw Error('Bearbeitung ohne eindeutiges Werkstück. Ebene prüfen.');
      f.built=built;f.memo=memo;
    }
    return {...f.built,items:f.built.items.map(p=>({...p}))};
  }
  function prepare(docs,table,keep,existing){
    const w=structuredClone(work),list=[],seen=new Set(),problems=[],flags=[],stock=new Set(),amounts=new Map();
    const rear=new Set(docs.filter(f=>f.back>=0).map(f=>f.back));
    let total=keep&&!existing?count():0,matched=0,ops=0,backs=0;
    for(const [i,d] of docs.entries()){
      if(rear.has(i))continue;
      try{
        const f=existing?{...d,items:d.items.map(p=>({...p}))}:build(d,docs[d.back]);
        const key=id(d.name),r=table?.get(key);
        if(r){
          if(seen.has(key)||f.items.length!==1)throw Error('Die Stückliste braucht genau ein Werkstück je Dateiname.');
          if(r.rear&&id(f.import099?.back?.name||'')!==r.rear)throw Error('Rückseite fehlt oder ist nicht eindeutig.');
          seen.add(key);matched++;
          const p=f.items[0];p.qty=r.qty;p.on=true;
          if(r.name)p.name=r.name;
          const materialId=material(w,r);
          if(materialId)p.materialId=materialId;
        }
        for(const p of f.items){
          if(p.on){
            total+=p.qty;
            const key=p.materialId||w.defaultMat;
            amounts.set(key,(amounts.get(key)||0)+p.qty);
            if(r&&(r.material||r.thickness))stock.add(key);
          }
          ops+=p.operations.length;
          if(p.back)backs+=p.back.operations.length;
          if(p.envelope099)flags.push(d.name+' · '+'Überstehende Tasche. Zusätzlicher Platz ist reserviert.');
        }
        for(const msg of new Set(f.warnings))flags.push(d.name+' · '+msg);
        list.push(f);
      }catch(e){problems.push({i,msg:d.name+' · '+e.message});}
    }
    if(table){
      if(!matched)problems.push({msg:'Keine passende Datei in der Stückliste.'});
      const missing=docs.filter((d,i)=>!rear.has(i)&&!table.has(id(d.name)));
      if(missing.length)flags.push('Ohne CSV-Zeile. Bisherige Werte gelten.'+' · '+missing.map(f=>f.name).join(', '));
      const extra=[...table.keys()].filter(k=>!seen.has(k));
      if(extra.length)flags.push('Nicht geladene Einträge der Stückliste.'+' · '+extra.slice(0,20).join(', '));
    }
    const before=keep&&!existing?files:[];
    for(const p of before.flatMap(f=>f.items))if(p.on){
      const key=p.materialId||w.defaultMat;amounts.set(key,(amounts.get(key)||0)+p.qty);
    }
    let added=0;
    if(stock.size&&!before.length&&!existing&&!w.stocks.length&&w.useBase&&!w.zones.length&&!w.machine){
      const k=[...amounts.keys()];
      if(!k.includes(w.defaultMat)&&k.length)w.defaultMat=k[0];
    }
    for(const k of stock)if((!w.useBase||k!==w.defaultMat)&&!w.stocks.some(s=>s.materialId===k)){
      if(!w.useBase||w.zones.length||w.machine||work.stocks.length||existing){
        flags.push('Plattenbestand für neues Material prüfen.'+' · '+materialFor({materialId:k},w).name);continue;
      }
      w.stocks.push({id:uid(),w:cfg.w,h:cfg.h,qty:w.baseQty,materialId:k,location:'CSV · '+w.materials.find(t=>t.id===k).name,price:null,zones:[],rest:false});added++;
    }
    if(total>groups099.max)problems.push({msg:'Bitte höchstens 5.000 Teile auswählen.'});
    try{
      const all=before.concat(list);
      fileBudget(all.length+all.filter(f=>f.import099?.back).length,all.reduce((s,f)=>s+sizeOf(f),0));
      checkWork(w,cfg);
    }catch(e){problems.push({msg:e.message});}
    const groups=!total?0:total>groups099.limit?[...amounts.values()].reduce((s,n)=>s+Math.ceil(n/groups099.limit),0):1;
    return {list,total,w,matched,amounts,groups,added,problems,flags,ops,backs,paired:rear.size};
  }
  function paint(d){
    const paths=d.raw?.paths||d.drawingPaths;
    const b={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity};
    const lines=new Map();
    for(const p of paths){
      const role=d.map?.get(p.layer)||p.operation||inferred(p.layer);
      const points=p.points;
      const coords=points.map(([x,y])=>{
        b.l=Math.min(b.l,x);b.r=Math.max(b.r,x);b.t=Math.min(b.t,y);b.b=Math.max(b.b,y);
        return +x.toFixed(5)+','+(+y.toFixed(5));
      });
      if(!lines.has(role))lines.set(role,[]);
      lines.get(role).push('M'+coords.join('L')+(p.closed?'Z':''));
    }
    const w=Math.max(.01,b.r-b.l),h=Math.max(.01,b.b-b.t),pad=Math.max(w,h)*.07;
    return `<svg aria-label="DXF-Vorschau" viewBox="${b.l-pad} ${b.t-pad} ${w+2*pad} ${h+2*pad}" fill="none">${[...lines].map(([k,v])=>`<path stroke="${colors[k]}" d="${v.join('')}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-width="1.5" ${k==='guide'?'stroke-dasharray="4 4"':''}/>`).join('')}</svg>
      <span class="ixSize" translate="no">${fmt(w,2)} × ${fmt(h,2)} mm</span>`;
  }
  function show(input,initial=null,fileName='',existing=false){
    const docs=existing?input.map(f=>({...f,back:-1})):input;
    const keep=existing||!demo||changed;
    let selected=0,tab=initial?2:0,table=initial,state,notice='',reading=false;
    try{if(!existing)pairs(docs,table);}catch(e){notice=e.message;table=null;fileName='';}
    dialog('DXF-Import',`<div id="ixPanel" data-tab="0">
      <div class="ixTools"><label><span>Datei</span><select id="ixSource" translate="no"></select></label><div class="tabs">
      <button data-ix-tab="0">Ebenen</button><button data-ix-tab="1">Rückseite</button><button data-ix-tab="2">Stückliste</button></div></div>
      <div class="ixGrid"><div class="ixArt"><div id="ixView"></div>
        <div class="ixKey">${Object.entries(names).map(([k,v])=>`<span><i style="background:${colors[k]}"></i>${v}</span>`).join('')}</div></div>
        <div id="ixEdit" class="scroll"></div></div>
      <div id="ixReport" class="scroll" aria-live="polite"></div><div id="ixTotals"></div></div>`,
      [['Abbrechen'],['Import übernehmen',null,'primary']]);
    const apply=$('modalButtons').querySelector('.primary'),panel=$('ixPanel');
    function calculate(){
      state=prepare(docs,table,keep,existing);
      display();
    }
    function display(){
      panel.dataset.tab=tab;
      const d=docs[selected],parent=docs.findIndex(f=>f.back===selected);
      const row=table?.get(id(docs[parent>=0?parent:selected].name));
      for(const b of panel.querySelectorAll('[data-ix-tab]')){
        b.classList.toggle('on',+b.dataset.ixTab===tab);b.disabled=existing&&+b.dataset.ixTab!==2;
      }
      $('ixSource').innerHTML=choice(docs.map((f,i)=>[String(i),f.name+(docs.some(q=>q.back===i)?' ↩':'')]),selected);
      $('ixView').innerHTML=paint(d);
      const edit=$('ixEdit');
      if(tab===0){
        const layers=[...d.layerList.keys()];
        edit.innerHTML=`<h3>Bearbeitung je Ebene</h3><div class="ixLayers">${layers.map((l,i)=>{
          const a=d.layerList.get(l),cur=d.map.get(l),auto=a.role;
          return `<label><span translate="no" title="${esc(l)}"><i style="background:${colors[cur||auto]}"></i>${esc(l)} <small>× ${a.count}</small></span><select data-ix-layer="${i}" aria-label="${esc(l)}">${choice([['auto','Automatisch · '+names[auto]],...Object.entries(names)],cur||'auto')}</select></label>`;
        }).join('')}</div><button id="ixAll" class="outline full">Auf alle Dateien anwenden</button><p class="muted">Nur manuell geänderte Ebenen mit gleichem Namen werden übernommen.</p>`;
        for(const el of edit.querySelectorAll('select'))el.onchange=()=>{
          const key=layers[+el.dataset.ixLayer],top=edit.scrollTop;
          if(el.value==='auto')d.map.delete(key);else d.map.set(key,el.value);
          calculate();edit.scrollTop=top;
        };
        $('ixAll').disabled=!d.map.size||docs.length===1;
        $('ixAll').onclick=()=>{for(const t of docs)for(const [k,v] of d.map)if(t.layerList.has(k))t.map.set(k,v);calculate();};
      }else if(tab===1){
        const i=parent>=0?parent:selected,f=docs[i],free=docs.map((v,j)=>[j,v.name]).filter(([j])=>i!==j&&docs[j].back===-1&&!docs.some((p,k)=>p.back===j&&k!==i));
        edit.innerHTML=`<h3>Vorderseite</h3><strong translate="no">${esc(f.name)}</strong>
          <label><span>Rückseite</span><select id="ixBack">${choice([['-1','Keine'],...free.map(([n,s])=>[String(n),s])],f.back)}</select></label>
          <label><span>Wenden um</span><select id="ixAxis">${choice({x:'X-Achse · oben / unten',y:'Y-Achse · links / rechts'},f.axis)}</select></label>
          <p>${f.back<0?'Eine Rückseite zählt nicht als eigenes Teil.':'Bezug und Maße beider Seiten prüfen. Hilfslinien werden nicht gefräst.'}</p>
          <button id="ixOther" class="outline full">${parent>=0?'Vorderseite anzeigen':'Rückseite anzeigen'}</button>`;
        $('ixBack').onchange=e=>{f.back=+e.target.value;selected=i;calculate();};
        $('ixAxis').disabled=f.back<0;
        $('ixAxis').onchange=e=>{f.axis=e.target.value;calculate();};
        $('ixOther').disabled=f.back<0;
        $('ixOther').onclick=()=>{selected=parent>=0?i:f.back;display();};
      }else{
        edit.innerHTML=`<h3>CSV-Stückliste</h3>
          <div class="ixCsv"><button id="ixLoad" class="outline">CSV laden</button>${table?'<button id="ixClear" class="link">Entfernen</button>':''}<input type="file" id="ixCSV" accept=".csv" hidden></div>
          ${table?`<strong translate="no">${esc(fileName)} · ${state.matched} / ${table.size}</strong>`:'<p>Eine Zeile pro Zeichnung. Beispiel mit Semikolon</p><pre translate="no">Datei;Anzahl;Material;Stärke\nA.dxf;8;Pappel;6</pre>'}
          <div class="ixRow" translate="no">${row?'<b>'+esc(row.name||d.name)+' · '+row.qty+' ×</b> '+esc(row.material)+(row.thickness?' · '+fmt(row.thickness,3)+' mm':''):''}</div><div class="ixMaterials">${[...state.amounts].map(([key,n])=>`<div><span translate="no">${esc(matLabel(state.w.materials.find(t=>t.id===key)))}</span><b>${n} ×</b></div>`).join('')}</div>
          ${state.added?'<p>Neue Plattenformate übernehmen die Maße der Standardplatte. Bestand prüfen.</p>':''}`;
        $('ixLoad').onclick=()=>$('ixCSV').click();
        if($('ixClear'))$('ixClear').onclick=()=>{table=null;notice='';calculate();};
        $('ixCSV').onchange=async e=>{
          const f=e.target.files[0];if(!f)return;
          reading=true;apply.disabled=true;
          try{
            const next=await loadCsv(f);
            if(!panel.isConnected||!modal.open)return;
            const candidate=docs.map(q=>({...q,back:-1}));
            if(!existing)pairs(candidate,next);
            if(!existing){
              const manual=docs.map(d=>d.back);
              candidate.forEach((v,i)=>{docs[i].back=v.back;});
              manual.forEach((j,i)=>{
                if(j>=0&&docs[i].back<0&&docs[j].back<0&&!docs.some(t=>t.back===i||t.back===j))docs[i].back=j;
              });
            }
            table=next;fileName=f.name;notice='';
          }catch(e){notice=e.message;}
          finally{reading=false;if(panel.isConnected&&modal.open)calculate();}
        };
      }
      const {list,total,groups,paired,flags,problems}=state;
      const errors=problems.map(p=>`<div class="ixError">${p.i!=null?`<button class="link" data-ix-error="${p.i}">${esc(p.msg)}</button>`:esc(p.msg)}</div>`);
      $('ixReport').innerHTML=(notice?`<div class="ixError">${esc(notice)} <button id="ixDismiss" class="link">Verwerfen</button></div>`:'')+errors.join('')+
        (flags.length?`<details><summary>${flags.length} Hinweise</summary>${flags.map(t=>'<div>'+esc(t)+'</div>').join('')}</details>`:'')+
        (existing?'<p>Die Übernahme ersetzt die Stückzahlen und verwirft den bisherigen Schnittplan.</p>':'');
      if($('ixDismiss'))$('ixDismiss').onclick=()=>{notice='';display();};
      for(const b of panel.querySelectorAll('[data-ix-error]'))b.onclick=()=>{selected=+b.dataset.ixError;display();};
      const items=list.reduce((s,f)=>s+f.items.length,0);
      $('ixTotals').innerHTML=[[items===1?'Werkstücktyp':'Werkstücktypen',items],[total===1?'Exemplar':'Exemplare',total],[(existing?list.filter(f=>f.import099?.back).length:paired)===1?'Rückseite':'Rückseiten',existing?list.filter(f=>f.import099?.back).length:paired],[groups===1?'Gruppe':'Gruppen',groups]].map(([k,v])=>`<div><b>${v}</b><span>${k}</span></div>`).join('');
      apply.disabled=reading||!!notice||!!problems.length||!list.length||existing&&!table;
    }
    $('ixSource').onchange=e=>{selected=+e.target.value;display();};
    for(const b of panel.querySelectorAll('[data-ix-tab]'))b.onclick=()=>{tab=+b.dataset.ixTab;display();};
    apply.onclick=()=>{
      if(apply.disabled||!panel.isConnected)return;
      const before=keep&&!existing?files:[];
      const commit=()=>{
        work=state.w;files=before.concat(state.list);file=before.length;
        if(!before.length&&!existing&&(demo||$('title').value==='Neues Projekt'))$('title').value=(fileName||files[0].name).replace(/\.[^.]+$/,'').slice(0,68);
        demo=false;indexParts();mode='source';tool='pick';updateTitle();resetView();changedPlan();showPane('main');
        toast(state.total+' Exemplare · '+state.groups+' Gruppen');
      };
      modal.close();
      if(demo&&changed&&!existing)return confirmAction('Beispielteile behalten?','Die importierten Teile werden zum geänderten Beispiel hinzugefügt.','Hinzufügen',commit);
      commit();
    };
    calculate();
  }
  $('preview099').onclick=()=>$('ixPick').click();
  $('ixPick').onchange=e=>{const pick=[...e.target.files];e.target.value='';open(pick);};
  return {open,review,special,requests,marked,connectBack,crossing,inferred,csv};
})();
