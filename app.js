/* Project, calculation and file operations. Only explicit exports write files. */
function decodePlan(raw,items,c,w=work,reading=false){
  if(!raw)return null;
  if(!Array.isArray(raw.sheets)||!Array.isArray(raw.missing)||raw.sheets.length>500||(!c.multi&&raw.sheets.length>1))throw Error('Ungültiger Plattenplan.');
  const used=new Set(),variants=new Map(),extras=new Map();
  const ordered=items.reduce((n,p)=>n+(p.on?p.qty:0),0);
  let fillCount=0,review=false;
  function ref(a,placed=false){
    const p=items[a?.id],q=p?.on?p.qty:0;
    if(!Number.isInteger(a?.id)||!p||!Number.isInteger(a.copy)||a.copy<0||a.copy>=500)throw Error('Ungültige Teilezuordnung.');
    if(a.filler===true){
      if(!placed||a.locked||a.copy<q||++fillCount+ordered>500)throw Error('Ungültiges Füllteil.');
      extras.set(a.id,(extras.get(a.id)||0)+1);
    }else if(a.copy>=q)throw Error('Ungültige Teilezuordnung.');
    let k=a.id+'_'+a.copy;
    if(used.has(k))throw Error('Doppelt platziertes Werkstück.');used.add(k);
  }
  const stocks=stockList(c,w),qty=new Map(stocks.map(s=>[s.id,s.qty]));
  const stockIds=raw.stockIds||raw.sheets.map(()=>'base');
  if(!Array.isArray(stockIds)||stockIds.length!==raw.sheets.length)throw Error('Ungültige Lagerzuordnung.');
  const sheets=raw.sheets.map((L,i)=>{
    const stock=stocks.find(s=>s.id===stockIds[i]);
    if(!stock||!qty.get(stock.id))throw Error('Platte nicht im Bestand.');
    qty.set(stock.id,qty.get(stock.id)-1);
    const obstacles=zoneShapes(stock);
    if(!Array.isArray(L)||!L.length)throw Error('Leere Platte im Plan.');
    let out=[];
    for(const a of L){
      ref(a,true);
      if(!Number.isFinite(a.angle)||a.angle<0||a.angle>=360||((items[a.id].step||c.step>=180)&&a.angle%(items[a.id].step||c.step))||!Number.isFinite(a.x)||!Number.isFinite(a.y))throw Error('Ungültige Position oder Drehung.');
      const key=a.id+'_'+a.angle;
      if(!variants.has(key))variants.set(key,G.shape(items[a.id],a.angle,c.holes));
      const s=variants.get(key);
      if((items[a.id].materialId||w.defaultMat)!==stock.materialId)throw Error('Material passt nicht zur Platte.');
      const opts={...c,w:stock.w,h:stock.h};
      if(!G.valid(s,a.x,a.y,out.concat(obstacles),opts)){
        // Keep the original coordinates of earlier polygon-based projects.
        // Permit opening for correction only. New placements and exports still
        // have to pass both the polygon and the circular-arc distance checks.
        const polygon=q=>G.shape({...items[q.id],curves:undefined},q.angle,c.holes);
        if(!reading||!G.valid(polygon(a),a.x,a.y,
             out.map(q=>({...q,s:polygon(q)})).concat(obstacles),opts))
          throw Error('Überschneidung oder unzulässiger Abstand im Plan. Bitte die Geometrie prüfen.');
        review=true;
      }
      out.push({id:a.id,copy:a.copy,angle:a.angle,x:a.x,y:a.y,s,locked:a.locked===true,...(a.filler===true?{filler:true}:{})});
    }
    return out;
  });
  const missing=raw.missing.map(a=>{ref(a);return {id:a.id,copy:a.copy,oversize:!!a.oversize,...(typeof a.reason==="string"?{reason:a.reason}:{})};});
  if(fillCount){
    if(missing.length||sheets.some(L=>L.every(a=>a.filler)))throw Error('Füllteile erfordern einen vollständigen Grundplan.');
    for(const [id,n] of extras){
      const offset=items[id].on?items[id].qty:0;
      for(let j=0;j<n;j++)if(!used.has(id+'_'+(j+offset)))throw Error('Ungültige Nummerierung der Füllteile.');
    }
  }
  if(used.size!==ordered+fillCount)throw Error('Im Plan fehlen Teile.');
  return {sheets,missing,stockIds,...dimensions.read(raw.dimensions,sheets.length),...(review?{review:true}:{})};
}
function encodePlan(result=globalResult()){
  if(!result)return null;
  return {...(result.dimensions?.length?{dimensions:result.dimensions}:{}),sheets:result.sheets.map(L=>L.map(({id,copy,x,y,angle,locked,filler})=>({id,copy,x,y,angle,...(locked?{locked:true}:{}),...(filler?{filler:true}:{})}))),missing:result.missing,...(result.stockIds.some(s=>s!=='base')?{stockIds:result.stockIds}:{})};
}
function endWork(){
  liveEnd();worker?.terminate();worker=null;$('busy').hidden=true;$('workspace').inert=false;$('body').inert=false;document.querySelector('header').inert=false;
}
function failed(msg){endWork();dialog('Berechnung gestoppt',esc(msg),[['Schließen']]);}
function calculate(replaceFill=false){
  if(worker||batch||!validateSettings()||!count())return;
  showPane('main');
  try{checkWork(work,cfg);}catch(e){dialog('Einstellungen prüfen',esc(e.message));return;}
  if(typeof machineCanNest==='function'&&!machineCanNest())return;
  if(work.protect&&cfg.gap<toolDiameter())return dialog('Werkzeugabstand','Der Teileabstand ist kleiner als der Werkzeugdurchmesser.',[['Zurück'],['Abstand anpassen',()=>{$('gap').value=toolDiameter();readSettings();calculate();},'primary']]);
  if(replaceFill!==true&&!work.fillOptions?.auto&&fillerCount())return confirmAction('Teile neu anordnen?',
    'Die neue Berechnung entfernt die Füllteile. Danach kannst du die Restflächen wieder füllen.','Neu anordnen',()=>calculate(true));
  const settings=runOptions();
  const advanced=work.advanced||needsOptimization();
  startPacking(settings,advanced,packingInput(),'Schnittplan wird berechnet',raw=>{
    if(raw.plans&&!raw.plans.length)throw Error('Keine Variante berechnet. Bitte das Zeitlimit erhöhen.');
    const best=raw.plans?raw.plans[0]:raw;
    const r=decodePlan(best,parts,cfg);
    variants=raw.plans||[];r.remnants=best.remnants;
    searchInfo=raw.plans?raw.attempts+(raw.attempts===1?' Versuch · ':' Versuche · ')+fmt(raw.elapsedMs/1000)+' s'+(raw.threads?' · '+raw.threads+(raw.threads===1?' Thread':' Threads'):'')+(raw.timedOut?' · Zeitlimit erreicht':''):'';
    if(searchInfo)toast(searchInfo+' · '+variants.length+' Varianten');
    result=r;dirtyPlan=false;historyStack=[];sheet=0;selected=-1;file=Math.max(0,file);if(!demo)changed=true;
    endWork();setMode('plan');if(typeof autoFillAfterNesting==='function')autoFillAfterNesting();
  });
}
function packingInput(limits=[]){
  return parts.map((p,id)=>{
    const qty=(p.on?p.qty:0)+(limits[id]||0);
    return {w:p.w,h:p.h,qty,rings:qty?p.rings:[],step:p.step||0,curves:p.curves,materialId:p.materialId||work.defaultMat};
  });
}
function startPacking(settings,advanced,input,caption,finish){
  $('busyText').textContent=caption;
  const watch=advanced&&!settings.fillOnly;
  try{
    worker=packingPool(settings,advanced,input,watch,finish);
    worker.caption=caption;
    $('progress').value=0;$('busy').hidden=false;
    $('workspace').inert=true;$('body').inert=true;document.querySelector('header').inert=true;
    if(watch)liveStart(settings,finish,worker);
    worker.start();
  }catch(e){failed(e.message);}
}
$('run').onclick=calculate;
$('cancel').onclick=()=>{if(batch)return stopBatch();endWork();render();toast('Berechnung abgebrochen.');};
function loadDemo(){
  work=newWork();clearSearch();resetProjectKey();
  const q={Schallwand:2,Seitenwand:1,Boden:2,Verstrebung:1,Adapterring:2,Standfuss:2,Winkel:2,Scheibe:2};
  files=example.map(item=>makeFile(item));
  files.forEach(f=>f.items.forEach(p=>{p.qty=q[p.name]||1;if(p.name==='Standfuss')p.name='Standfuß';}));
  $('title').value='Beispiel · Lautsprecherbox';updateTitle();
  cfg={...defaults};demo=true;changed=false;historyStack=[];file=0;sheet=0;result=null;focus=null;
  indexParts();setControls();resetView();mode='plan';showPane('main');
  try{result=decodePlan(examplePlan,parts,cfg);render();}catch(e){render();calculate();}
}
function newProject(){
  work=newWork();clearSearch();resetProjectKey();
  files=[];indexParts();file=sheet=0;historyStack=[];result=null;cfg={...defaults};fromCatalog();setControls();
  demo=false;changed=false;$('title').value='Neues Projekt';updateTitle();setMode('plan');showPane('main');
}
function replaceProject(action){
  if(changed)confirmAction('Projekt wechseln?','Ungespeicherte Änderungen gehen verloren. Du kannst dein Projekt vorher über „Speichern“ sichern.','Wechseln',action);
  else action();
}
$('new').onclick=()=>replaceProject(newProject);
function openCAD(){$('cad').click();}
$('import').onclick=openCAD;
$('cad').onchange=e=>{const pick=[...e.target.files];e.target.value='';startPage.accept(pick);};
let dragDepth=0;
document.addEventListener('dragenter',e=>{
  if(!document.body.inert&&e.dataTransfer?.types.includes('Files')&&!modal.open&&!worker&&!batch){e.preventDefault();dragDepth++;$('drag').hidden=false;}
});
document.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;$('drag').hidden=true;}});
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{
  e.preventDefault();$('drag').hidden=true;dragDepth=0;
  if(!document.body.inert&&!modal.open&&!worker&&!batch)startPage.accept([...e.dataTransfer.files]);
});
async function download(name,data,type){
  if(window.desktopAPI){
    try{return await window.desktopAPI.save(name,typeof data==='string'?new TextEncoder().encode(data):new Uint8Array(data));}
    catch(e){dialog('Speichern fehlgeschlagen',esc(e.message),[['OK']]);return false;}
  }
  const href=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement('a');a.href=href;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);return true;
}
function baseName(){
  let s=$('title').value.trim().normalize('NFC').replace(/[^\p{L}0-9._-]+/gu,'-').replace(/^[.-]+|[.-]+$/g,'').slice(0,70);
  return 'CM-'+(s||'Nesting');
}
const globalResult=()=>result;
function projectJSON(state={title:$('title').value,files,work,cfg,result}){
  const contents=state.files.map(f=>({name:f.name,...(f.bytes?{binary:toBase64(f.bytes),axis:f.axis,faces:f.faces,visible:f.visible}:{text:f.text}),edited:f.edited,details:f.edited?f.details:undefined,tol:f.tol,unit:f.unit,ignoreFrame:f.ignoreFrame,excluded:f.excluded,items:f.items.map(({on,qty,name,materialId,step,fillRule})=>({on,qty,name,materialId,step,...(fillRule?{fillRule}:{})}))}));
  return JSON.stringify({format:'CM-Nesting-3',version:appInfo.version,title:state.title,files:contents,cfg:state.cfg,work:state.work,plan:encodePlan(state.result)});
}
async function saveProject(){
  if(!validateSettings())return;
  const json=projectJSON();
  if(new Blob([json]).size>limits.project)return dialog('Projekt zu groß','Bitte Zeichnungen auf kleinere Projekte aufteilen.');
  const meta=startPage.cardInfo(),key=projectKey,name=baseName()+'.cmnest';
  try{
    const api=window.desktopAPI;
    const saved=api?.saveProject?await api.saveProject(name,new TextEncoder().encode(json)):
      await download(name,json,'application/octet-stream');
    if(!saved)return;
    if(projectKey===key&&json===projectJSON()){changed=false;renderTabs();}
    toast('Projektdatei mit Zeichnungen und Einstellungen erstellt.');
    startPage.record(meta,saved===true?{name,key}: {...saved,disk:true},json);
  }catch(e){dialog('Speichern fehlgeschlagen',esc(e.message),[['OK']]);}
}
$('save').onclick=saveProject;
$('load').onclick=()=>startPage.open(null,startPage.visible());
$('project').onchange=e=>{const [f]=e.target.files;e.target.value='';if(f)startPage.accept([f]);};
async function loadProject(input,restored=false){
  if(worker||batch)return;
  const job=startBatch('Projekt wird geöffnet');
  try{
    if(input.size>limits.project)throw Error('Die Projektdatei ist zu groß.');
    const data=JSON.parse(await input.text());
    if(!['CM-Nesting-1','CM-Nesting-2','CM-Nesting-3'].includes(data.format)||!Array.isArray(data.files)||!data.files.length)throw Error('Keine gültige CM-Nesting-Datei.');
    fileBudget(data.files.length,0);
    const options=Object.fromEntries(configKeys.map(k=>[k,data.cfg[k]])),err=cfgError(options);
    if(err)throw Error(err);
    const list=[];let total=0;
    for(const entry of data.files){
      checkBatch(job);
      $('busyText').textContent=`${list.length+1} / ${data.files.length} · ${entry.name}`;
      const f=await prepareFile(entry,job);
      total+=sizeOf(f);fileBudget(list.length+1,total);
      if(!Array.isArray(entry.items)||f.items.length!==entry.items.length)throw Error('Beim Einlesen von '+f.name+' hat sich die Zahl der Konturen verändert. Bitte das Original separat öffnen.');
      list.push(f);
    }
    checkBatch(job);
    const all=list.flatMap(f=>f.items);
    if(all.reduce((n,p)=>n+(p.on?p.qty:0),0)>500)throw Error('Mehr als 500 Werkstücke ausgewählt.');
    if(data.format==='CM-Nesting-3'&&!data.work)throw Error('Materialbestand fehlt.');
    const model=data.work||newWork();
    checkWork(model,options);
    if(model.continuous!==undefined&&typeof model.continuous!=='boolean')throw Error('Ungültiger Suchmodus.');
    if(model.fillOptions!==undefined){
      const o=model.fillOptions;
      if(!o||typeof o.auto!=='boolean'||!(o.reserveW===0&&o.reserveH===0||
          [o.reserveW,o.reserveH].every(n=>Number.isFinite(n)&&n>=.001&&n<=100000)))
        throw Error('Ungültige Einstellungen zum Füllen von Restflächen.');
    }
    for(const p of all){
      if(!data.work){p.materialId='';p.step=0;if(p.depth)p.materialId=model.defaultMat;}
      if(!materialFor(p,model)||(p.step&&!rotations.includes(p.step)))throw Error('Ungültige Werkstückeigenschaften.');
    }
    const loaded=decodePlan(data.plan,all,options,model,true);
    work=model;clearSearch();resetProjectKey();
    cfg=options;files=list;indexParts();result=loaded;historyStack=[];sheet=0;file=0;
    $('title').value=String(data.title||'Projekt').slice(0,70);updateTitle();demo=false;changed=restored;setControls();setMode(loaded?'plan':'source');showPane('main');if(loaded?.review)toast('Kurvenabstand zu klein. Die Positionen sind unverändert. Bitte den Plan prüfen oder neu anordnen.',9000);else toast('Projekt geladen.');
    if(typeof machineOnOpen==='function')queueMicrotask(()=>machineOnOpen(restored));
    return true;
  }catch(err){if(!job.aborted)dialog('Projekt konnte nicht geöffnet werden',esc(err.message),[['Schließen']]);}
  finally{finishBatch(job);}
}
function exportChoice(){
  if(!result?.sheets.length)return;
  const issues=machineIssues();
  if(issues.length)return dialog('Arbeitsraum prüfen',esc(issues[0]),[['Schließen'],['Maschinenprofil',openMachines,'primary']]);
  let missing=result.missing.length;
  const opts=[
    ['zip','Komplettpaket · ZIP','DXF und SVG für jede Platte sowie eine gemeinsame CSV-Liste.'],
    ['dxf','DXF · Platte '+(sheet+1)+' und weitere Optionen','Platten oder Werkstücke mit Vorschau, Ebenen und Estlcam-Profil.'],
    ['svg','SVG · Platte '+(sheet+1),'Vektorkonturen in Originalgröße ohne Rand und Beschriftung.'],
    ['csv','Stückliste · CSV','Alle platzierten Teile mit Maßen, Position und Drehung.']
  ];
  let alerts=files.some(f=>f.warnings.length)?'<p class="caution">Importhinweise vorhanden. Bitte die übernommenen Konturen kontrollieren.</p>':'';
  if(missing)alerts+=`<p class="caution"><strong>${missing} Teile fehlen im Export.</strong> Es werden nur die platzierten Teile gespeichert.</p>`;
  dialog('Schnittplan exportieren',alerts+opts.map(([id,n,t],i)=>`<label class="choice"><input type="radio" name="ex" value="${id}" ${i===0?'checked':''}><span><strong>${n}</strong><small>${t}</small></span></label>`).join('')+'<p class="muted">Im Komplettpaket werden Kurven als Polylinien ausgegeben. Wähle DXF für die Kurvenoptionen. Werkzeugkorrektur, Stege und Schnittfolge im CAM prüfen.</p>',[['Abbrechen'],[missing?'Unvollständig exportieren':'Exportieren',()=>{
    try{
      decodePlan(encodePlan(),parts,cfg);
      const n=baseName(),key=document.querySelector('input[name=ex]:checked').value;
      const filename=(i,k)=>n+'-Platte-'+code(i)+'.'+k;
      const csv=()=>Exports.csv(result.sheets,cfg,parts,sheetInfo);
      if(key==='dxf')return openDxfPanel();
      if(key==='zip'){
        const entries=[{name:n+'-Stueckliste.csv',text:csv()}];
        result.sheets.forEach((L,i)=>{for(const t of ['svg','dxf'])entries.push({name:filename(i,t),text:Exports[t](L,sheetInfo(i),parts)});});
        download(n+'-Schnittplan.zip',Exports.zip(entries),'application/zip');
      }else if(key==='csv')download(n+'-Stueckliste.csv',csv(),'text/csv;charset=utf-8');
      else download(filename(sheet,'svg'),Exports.svg(current(),sheetInfo(sheet),parts),'image/svg+xml');
    }catch(e){dialog('Export fehlgeschlagen',esc(e.message));}
  },'primary']]);
}
$('export').onclick=exportChoice;
function showAbout(){
  const {author,homepage,funding,version}=appInfo;
  const link=(key,url,label)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"
    data-info-link="${key}" title="${esc(url)}">${label}${icon('external')}</a>`;
  dialog('Über CM Nesting',`<div class="aboutApp">
    <div class="aboutBrand">${document.querySelector('.brand svg').outerHTML}
      <div><strong>CM Nesting</strong><span>Version ${esc(version)}</span></div>
    </div>
    <p>Entwickelt von <strong>${esc(author.name)}</strong></p>
    <div class="aboutLinks">
      ${link('profile',author.url,'@'+esc(author.url.split('/').pop()))}
      ${link('project',homepage,'Projekt auf GitHub')}
    </div>
    <div class="aboutSupport">
      <h3>Freiwillig unterstützen</h3>
      <p>Wenn dir CM Nesting hilft, kannst du meine Arbeit mit einer Spende unterstützen. Alle Funktionen bleiben kostenlos.</p>
      ${link('donate',funding.url,icon('heart')+'Mit PayPal spenden')}
    </div>
    <div class="muted">© 2026 ${esc(author.name)}</div>
    <div id="infoLinkError" role="alert"></div>
  </div>`,[['Changelog',showChangelog],['Schließen',null,'primary']]);
  if(window.desktopAPI){
    const error=$('infoLinkError');
    for(const a of modal.querySelectorAll('[data-info-link]')){
      a.onclick=async event=>{
        event.preventDefault();
        error.textContent='';
        try{await window.desktopAPI.openInfoLink(a.dataset.infoLink);}
        catch{error.textContent='Der Browser konnte nicht geöffnet werden. Link zum Kopieren: '+a.href;}
      };
    }
  }
}
function showChangelog(){
  const entries=releaseHistory.map(({version,date,changes})=>`
    <article class="releaseEntry">
      <h3>${esc(version)} ${version===appInfo.version?'<span>Installiert</span>':''}<small>${esc(date)}</small></h3>
      <ul>${changes.map(change=>`<li>${esc(change)}</li>`).join('')}</ul>
    </article>`).join('');
  dialog('Changelog',entries,[['Über CM Nesting',showAbout],['Schließen',null,'primary']]);
}
$('about').onclick=showAbout;
$('help').onclick=()=>{
  dialog('CM Nesting · '+appInfo.version,`<div class="helpLinks">
    <button id="helpAbout">Über CM Nesting</button><button id="helpChangelog">Changelog</button><button id="tryZones">Sperrflächen testen</button>
    </div><h3>1. Zeichnungen laden</h3>
    <p>Lade DWG, ASCII-DXF, SVG und STEP oder STP zusammen oder nacheinander. Beim ersten Import wird das unveränderte Beispiel ersetzt. Die Daten bleiben auf deinem Rechner. Über den Regler neben dem Dateinamen stellst du Ebenen, Einheit und die Toleranz zum Verbinden offener Enden ein.</p>
    <p><strong>DWG</strong> · Für den Zuschnitt werden die unterstützten 2D-Elemente des Modellbereichs gelesen. Blende Hilfslinien und Rahmen über die Ebenenauswahl aus. Komplexe Spezialobjekte und 3D-Volumenkörper können fehlen.</p>
    <p><strong>STEP und STP</strong> · Jedes Teil wird für die ebene Bearbeitung projiziert. Kontrolliere die Ansicht in der CAD-Auswahl. Das dritte Maß in der Werkstückliste zeigt die Projektionstiefe. Über XY, XZ und YZ kannst du die Richtung wechseln. Achte auf Durchbrüche, schräge Flächen und die Materialstärke. Taschen oder Senkungen brauchen eine eigene CAM-Bearbeitung.</p>
    <h3>2. Werkstücke prüfen</h3>
    <p>Geschlossene Konturen werden automatisch ausgewählt. Eine innenliegende Kontur gilt als Ausschnitt, die nächste darin als eigenes Teil. Einen einzelnen äußeren Zeichnungsrahmen kannst du über die Importeinstellungen ignorieren. Bemaßungen vorher entfernen. Offene Schnittlinien erscheinen rot gestrichelt und fehlen im Export. Offene Gravuren im Editor ausdrücklich als Gravur kennzeichnen.</p>
    <p>In der CAD-Auswahl schaltet ein Klick ein Teil ein oder aus. Mit dem Lasso umschließt du alle gewünschten Teile einer Datei. Halte die Umschalttaste, um zur Auswahl hinzuzufügen. „Alle“ neben dem Lasso gilt für die aktuelle Datei. In der Teileliste kannst du die Anzahl ändern oder mit einem Klick auf den Namen das Teil umbenennen.</p>
    <h3>3. Platte einstellen</h3>
    <p>Maße und Mindestabstände gelten in mm, jeweils zwischen den Konturen. Verwende für gleiche Faserrichtung 0° und 180°, wenn die Zeichnungen schon gleich ausgerichtet sind. Bei erlaubten Ausschnitten nutzt die Suche auch Löcher in anderen Teilen.</p>
    <h3>4. Anordnen und prüfen</h3>
    <p>Nach der Berechnung kannst du mit „Restflächen füllen“ weitere Exemplare auf den belegten Platten verteilen. Wähle die Bauteile, Mindestmengen, Obergrenzen und Prioritäten aus. Gib auf Wunsch die Größe des Rechtecks an, das frei bleiben soll. Über „Bibliothek“ kannst du 2D-Konturen für weitere Projekte sichern. Zusätzliche Teile tragen ein F und erscheinen türkis. Wähle eine Position in der Hauptliste ab, wenn du sie nur zum Füllen brauchst.</p>
    <p>„Teile anordnen“ berechnet den Plan neu. Fixiere einzelne Positionen vor einer erneuten Suche. Änderungen an Geometrie, Mengen, Bestand oder Plattenmaßen verwerfen den bisherigen Plan samt Fixierungen. Die gründliche Suche vergleicht mehrere Platten, verschiebt Teile und probiert Positionswechsel aus. Unter „Optimieren“ kannst du die Anzahl der Rechenthreads festlegen und eine fortlaufende Suche einschalten. „Beste übernehmen“ beendet die Suche und behält den Zwischenstand. „Abbrechen“ verwirft ihn. Eine optimale Lösung ist nicht garantiert. Die Auslastung teilt die Nettofläche aller platzierten Werkstücke durch die gesamte Plattenfläche.</p>
    <p>Strg + Klick wählt mehrere Teile aus. Rechtsklick öffnet das Menü zum Ausrichten, Positionieren und Optimieren der Auswahl. Beim Verschieben setzt Alt den Fang aus. R dreht, Strg+Z macht die letzte Bearbeitung rückgängig und Strg+Y wiederholt sie.</p>
    <p>Mit „Messen“ wählst du zwei Teile, Plattenkanten oder Sperrflächen. Für Durchmesser und Radius genügt ein Klick auf eine bekannte Kreislinie. „Festhalten“ speichert das Maß im aktuellen Plan. Das Mausrad zoomt, Ziehen auf freier Fläche verschiebt die Ansicht.</p>
    <p>„Holz“ wechselt zur farbigen Ansicht und „Farben“ zurück zur Holzvorschau. Die dargestellte Maserung ist nur eine Ansichtshilfe. Die Lupe filtert die Liste, ohne die Auswahl zu ändern. Mit der Schaltfläche ganz rechts über dem Plan blendest du die Seitenleisten aus. Esc holt sie zurück.</p>
    <h3>5. Werkstatt</h3>
    <p>Über den Namen eines Werkstücks änderst du Material, Stärke, Menge und erlaubte Drehungen. In „Lager“ erfasst du zusätzliche Platten und Sperrflächen. STEP-Tiefen werden der Standardmaterialart zugeordnet. Ergänze für abweichende Stärken das passende Plattenformat. Die Zuordnung ist vorläufig.</p>
    <p>Während der Optimierung kannst du die Suchzeit verlängern oder das beste Zwischenergebnis übernehmen. „Varianten“ zeigt die berechneten Pläne im Vergleich. Unter „Maschinenprofile“ speicherst du Arbeitsraum, Nullpunkte, Werkzeuge, Kosten und Aufspannung. Das Projekt erhält eine eigene Kopie. „CNC“ zeigt den eingerichteten Fräser und Vorschläge für Reihenfolge und Stege. „Ausgabe“ erstellt PDF, QR-Etiketten, Excel und DXF. Kosten und Zeit basieren auf deinen Angaben und sind Schätzungen.</p>
    <p>„+“ öffnet ein weiteres Projekt. „Ansicht“ verwaltet Fenster, Leisten und lokale Sicherungen. Mit Alt erreichst du das Windows-Menü. Vor dem Schließen des Editors die Zeichnung übernehmen.</p>
    <h3>6. Projekt und Ausgabe</h3>
    <p>„Speichern“ sichert eine .cmnest-Datei mit den Zeichnungen, Mengen, Einstellungen und Positionen. „Öffnen“ lädt sie wieder. Das Haus öffnet die Startseite mit den zuletzt verwendeten Dateien und den lokalen Vorlagen. Über den Schalter unten stellst du ein, ob sie beim Start erscheint. Im Export stehen DXF, SVG und CSV bereit.</p>
    <p>„Sperrflächen“ öffnet die Plattenansicht für Äste und Spannmittel. Wähle die Form passend zur Fehlstelle und ergänze bei Bedarf einen zusätzlichen Schutzabstand. X und Y beginnen links oben. Die Höhe misst den Überstand über der Oberfläche. Sie dient der Darstellung. Fahrwege und Z-Freihöhe im CAM separat prüfen.</p>
    <p>„Prüfen“ zeigt geometrische Auffälligkeiten. Über „DXF“ kannst du auch vor der Anordnung einzelne Werkstücke ausgeben. Das Estlcam-Profil legt die Zeichnung in Millimetern an. „Estlcam Plus“ zeigt die geplante Schnittfolge und kann Werkzeug und Tiefe in die Ebenennamen aufnehmen. Diese Angaben musst du im CAM selbst zuweisen. Wähle für eine direkte Übergabe die installierte CAM-Anwendung und einen Speicherort für die DXF. Prüfe beim Import eine bekannte Länge, den Nullpunkt und die Ebenen. Beschriftungen bestehen aus zusätzlichen Gravurlinien.</p>
    <p>Das Komplettpaket enthält vereinfachte Polylinien. Für Kreise und Bögen mit bekannter Geometrie nutze den DXF-Dialog. Dieser exportiert Nennkonturen. Lege Fräserkorrektur, Tiefen, Haltestege und Schnittfolge im CAM fest. Diese Software erzeugt keinen G-Code.</p>
    <p class="muted">Bis zu ${limits.count} Dateien und 500 ausgewählte Exemplare. Maximal 25 MB je Datei und 65 MB pro Projekt an Quelldaten. Texte bitte in Konturen umwandeln.</p>
    <h3>7. Windows-Updates</h3>
    <p>Beim Start sucht die installierte Anwendung nach einer neueren stabilen Version im öffentlichen GitHub-Projekt. Über „Updates“ kannst du manuell prüfen oder einen Download abbrechen. Alt öffnet das Menü. Unter „Hilfe“ kannst du die Startprüfung ein- und ausschalten. Ohne Internet kannst du weiterarbeiten.</p>
    <details><summary>CAD-Module und Lizenzen</summary>${esc(cadCredits)}</details>
    <details><summary>Schriften · DM Sans und DM Mono</summary>${esc(fontLicense)}</details>`,[['Lautsprecherbox',()=>replaceProject(loadDemo)],['DWG & STEP testen',loadMoreExamples],['Schließen',null,'primary']]);
  $('tryZones').onclick=()=>{
    modal.close();
    if(blocked())return;
    activateTab(tabsOpen.length);
    loadDemo();
    $('title').value='Beispiel · Sperrflächen';updateTitle();
    cfg.w=1600;cfg.h=1000;setControls();
    work.baseQty=1;
    work.zones=[
      {type:'Spannvorrichtung',x:640,y:385,w:180,h:130,height:145},
      {type:'Ast',x:1150,y:610,w:112,h:94,height:0}
    ];
    result=null;dirtyPlan=true;resetView();render();calculate();
  };
  $('helpAbout').onclick=()=>{modal.close();showAbout();};
  $('helpChangelog').onclick=()=>{modal.close();showChangelog();};
};
window.addEventListener('beforeunload',e=>{if(unsavedProjects()){e.preventDefault();e.returnValue='';}});
initWorkspace();loadDemo();startPage.init();
