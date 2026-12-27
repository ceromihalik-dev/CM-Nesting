/* Multiple in-memory projects, independent local recovery snapshots and workspace layout. */
let archiveId=uid();
let tabsOpen=[{}],tabNow=0,projectKey='',lastBackup='',backupEnabled=true;
const localRead=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('cm9-'+key))??fallback;}catch{return fallback;}};
function localWrite(key,value){try{localStorage.setItem('cm9-'+key,JSON.stringify(value));}catch{}}
function resetProjectKey(id){archiveId=typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)?id:uid();projectKey=uid();lastBackup='';}
const blocked=()=>document.body.inert||worker||batch||gesture||document.querySelector('dialog[open]');
function unsavedProjects(){return changed||tabsOpen.some((s,j)=>j!==tabNow&&s.changed)||!!$('cadEditor');}
function captureTab(){
  tabsOpen[tabNow]={title:$('title').value,files,parts,cfg,result,work,sheet,file,mode,tool,selected,focus,historyStack,demo,changed,dirtyPlan,variants,searchInfo,projectKey,archiveId,zoom,panX,panY,lastBackup};
}
function activateTab(i){
  if(blocked())return;
  captureTab();tabNow=i;
  if(!tabsOpen[i]){tabsOpen[i]={};return newProject();}
  const s=tabsOpen[i];({files,parts,cfg,result,work,sheet,file,mode,tool,selected,focus,historyStack,demo,changed,dirtyPlan,variants,searchInfo,projectKey,archiveId,zoom,panX,panY,lastBackup}=s);
  $('title').value=s.title;$('filter').value='';updateTitle();setControls();showPane('main');render();
}
function closeTab(i){
  if(blocked())return;
  const close=()=>{
    if(tabsOpen.length===1)return newProject();
    if(i===tabNow)activateTab(i?i-1:1);
    tabsOpen.splice(i,1);if(i<tabNow)tabNow--;renderTabs();
  };
  if(i===tabNow?changed:tabsOpen[i].changed)confirmAction('Reiter schließen?','Ungespeicherte Änderungen gehen verloren.','Schließen',close);else close();
}
function renderTabs(){
  $('projectTabs').innerHTML=tabsOpen.map((s,i)=>`<div class="${i===tabNow?'activeTab':''}"><button data-activate="${i}" class="ellipsis">${(i===tabNow?changed:s.changed)?'• ':''}${esc(i===tabNow?$('title').value:s.title)}</button><button data-unload="${i}" aria-label="Projekt schließen">${icon('x')}</button></div>`).join('');
}
function updateRemnants(){
  if(!result||result.remnants)return;
  result.remnants=result.sheets.map((L,i)=>{
    const stock=sheetInfo(i);
    return G.remnant({stock,all:L.concat(zoneShapes(stock))},cfg.margin,cfg.gap);
  });
}
function refreshWorkspace(){
  if(result?.review){
    try{decodePlan(encodePlan(),parts,cfg);delete result.review;}catch{
      const r=$('report');
      r.innerHTML='<button id="reviewArcs">'+icon('warn')+'Kurvenabstände prüfen · Plan neu anordnen</button>';
      $('reviewArcs').onclick=e=>{e.stopPropagation();showGeometryCheck();};
    }
  }
  if(!result?.sheets?.length)dimensions.close();
  syncOptimization();
  renderTabs();
  $('baseMat').innerHTML=choice(matOptions(),work.defaultMat);
  $('editor').disabled=!files.length;$('properties').disabled=!parts.length;
  $('viewer').disabled=!files.some(isStep);$('board3D').disabled=!current().length&&!sheetInfo(sheet).zones.length;
  $('openReports').disabled=!current().length||!!result?.review;
  $('dxfButton').disabled=!parts.some(p=>p.on&&p.qty);
  $('compare').textContent=variants.length?'Varianten ('+variants.length+')':'Varianten';
  $('compare').disabled=!variants.length;
  $('jobStatus').textContent=current().length?sheetInfo(sheet).material+' · '+fmt(sheetInfo(sheet).thickness,3)+' mm · '+fmt(sheetInfo(sheet).price)+' €':searchInfo||'';
  const available=new Set(stockList().filter(s=>s.qty).map(s=>s.materialId));
  const need=parts.filter(active).filter(p=>!available.has(p.materialId||work.defaultMat));
  const texts=[work.useBase?'Standardbestand · '+work.baseQty:'Standardplatte deaktiviert',work.stocks.length+' weitere Formate · '+objectives[work.objective], 'Fräser · Ø '+fmt(toolDiameter())+' mm'];
  if(count()>groups099.limit&&count()<=groups099.max)texts.push(groups099.size()+' Gruppen · Zeitlimit je Gruppe');
  $('shopInfo').innerHTML='<h3>Planung</h3>'+texts.map(t=>'<p class="muted">'+esc(t)+'</p>').join('')+(need.length?'<button class="link" id="requireStock">Material ergänzen · '+need.length+' Positionen</button>':'')+(work.protect&&cfg.gap<toolDiameter()?'<p class="caution">Abstand kleiner als Fräser-Ø</p>':'');
  if($('requireStock'))$('requireStock').onclick=()=>editStock(work.stocks.length,false,{id:uid(),w:cfg.w,h:cfg.h,materialId:need[0].materialId||work.defaultMat,qty:1,location:'',price:null,rest:false,zones:[]});
  if(typeof machineRefresh==='function')machineRefresh();
  if(need.length&&!result)$('jobStatus').textContent='Passendes Material fehlt · Lager prüfen';
}
function recoveryStore(mode,fn){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('cm9-projects',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('snapshots',{keyPath:'key'});
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result,t=db.transaction('snapshots',mode);
      const r=fn(t.objectStore('snapshots'));
      t.oncomplete=()=>{db.close();resolve(r?.result);};t.onabort=()=>{db.close();reject(t.error);};
    };
  });
}
async function autoSave(){
  if(!backupEnabled||blocked())return;
  captureTab();
  for(let s of tabsOpen.filter(s=>s.changed&&s.files.length&&!cfgError(s.cfg,s.work))){
    try{
      // Do not replace a usable backup with a project that cannot be reopened.
      if(s.parts.reduce((n,p)=>n+(p.on?p.qty:0),0)>groups099.max)continue;
      const data=projectJSON(s);
      if(data===s.lastBackup||new Blob([data]).size>limits.project)continue;
      // Capture the preview before yielding. The tab may be edited during disk IO.
      const meta=projectHistory098.snapshot(s);
      await recoveryStore('readwrite',o=>o.put({key:s.projectKey,title:s.title,time:Date.now(),data}));
      if(!await projectHistory098.auto(meta,data))continue;
      s.lastBackup=data;if(s.projectKey===projectKey)lastBackup=data;
    }catch{toast('Automatische Sicherung fehlgeschlagen. Projekt bitte speichern.');}
  }
}
async function recoverDialog(){
  try{
    const list=(await recoveryStore('readonly',o=>o.getAll())).sort((a,b)=>b.time-a.time);
    dialog('Lokale Sicherungen','<p>Geänderte Projekte werden alle 60 Sekunden lokal gesichert. Eine Sicherung öffnet sich in einem neuen Reiter.</p>'+list.map((s,i)=>`<div class="lineItem"><button data-recover="${i}">${esc(s.title)}<small>${new Date(s.time).toLocaleString('de-DE')}</small></button><button data-removebackup="${i}" title="Sicherung löschen">${icon('trash')}</button></div>`).join('')+(list.length?'':'<p>Noch keine Sicherungen vorhanden.</p>')+flag('autoSaveOn','Automatisch sichern',backupEnabled),
      [['Schließen'],['Jetzt sichern',async()=>{if(!backupEnabled)return toast('Automatische Sicherung einschalten.');await autoSave();recoverDialog();},'primary']]);
    $('autoSaveOn').onchange=e=>{backupEnabled=e.target.checked;localWrite('backup',backupEnabled);};
    document.querySelectorAll('[data-recover]').forEach(b=>b.onclick=()=>{modal.close();activateTab(tabsOpen.length);loadProject(new Blob([list[+b.dataset.recover].data]),true);});
    document.querySelectorAll('[data-removebackup]').forEach(b=>b.onclick=()=>confirmAction('Sicherung löschen?',list[+b.dataset.removebackup].title,'Löschen',async()=>{await recoveryStore('readwrite',o=>o.delete(list[+b.dataset.removebackup].key));recoverDialog();}));
  }catch{toast('Lokale Sicherungen sind nicht verfügbar.');}
}
// Called by the main process right before replacement. Recheck every window
// after the download and block edits until exit or an explicit rollback.
window.cmReadyForUpdate=freeze=>{
  if(unsavedProjects()||blocked()||document.querySelector('#busy:not([hidden])'))return false;
  if(freeze)document.body.inert=true;
  return true;
};
function initWorkspace(){
  if(window.desktopAPI?.checkUpdates){
    const button=$('checkUpdates'),label=button.querySelector('span');
    button.hidden=false;
    button.onclick=()=>window.desktopAPI.checkUpdates().catch(()=>toast('Updateprüfung fehlgeschlagen.'));
    window.desktopAPI.onUpdate(s=>{
      label.textContent=s.phase==='check'?'Prüfe …':s.phase==='download'?s.progress+' %':s.phase==='install'?'Installiere …':'Updates';
      button.classList.toggle('on',s.phase==='download');
      button.disabled=['check','offer','install'].includes(s.phase);
      button.title=s.phase==='download'?'Download abbrechen':'Nach Updates suchen';
    });
  }
  const targetFile=()=>selected>=0?parts[selected]?.fi??file:file;
  $('projectTabs').onclick=e=>{
    const d=e.target.closest('button')?.dataset;if(!d)return;
    if('activate'in d)activateTab(+d.activate);else closeTab(+d.unload);
  };
  $('addProject').onclick=()=>activateTab(tabsOpen.length);
  $('drawNew').onclick=()=>openEditor(-1);$('editor').onclick=()=>openEditor(targetFile());
  $('viewer').onclick=()=>openViewer(isStep(files[targetFile()])?targetFile():files.findIndex(isStep));
  $('board3D').onclick=()=>openBoard3D();
  $('properties').onclick=()=>properties(parts[focus?.id??selected]||files[file]?.items[0]||parts[0]);
  $('materialLibrary').onclick=materialsDialog;$('stock').onclick=stockDialog;
  $('optimize').onclick=optimizeSettings;$('compare').onclick=showVariants;
  $('cnc').onclick=cncDialog;$('openReports').onclick=openReports;
  $('baseMat').onchange=e=>{work.defaultMat=e.target.value;changedPlan();};
  $('layouts').onclick=layoutDialog;
  window.desktopAPI?.onAction(id=>{
    if(id==='help'||id==='handbook'){openHandbook(id==='help');return;}
    if(startPage.visible()&&!blocked()&&['addProject','save','export','layouts'].includes(id))startPage.hide();
    if(id==='save'&&$('cadEditor'))$('ed-commit')?.click();
    else if(!blocked()){
      if(id==='changelog')showChangelog();
      else $(id)?.click();
    }
  });
  backupEnabled=localRead('backup',true);
  setInterval(autoSave,60000);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)autoSave();});
  initPanels();
}

let layout=localRead('panels',{swap:false,left:null,right:null});
function arrangePanels(){
  const compact=innerWidth<950;
  document.body.classList.toggle('swapPanels',!compact&&layout.swap);
  for(const name of ['left','right']){
    const el=$(name),box=compact?null:layout[name];
    const btn=$('dock-'+name);
    el.classList.toggle('floatingPane',!!box);
    btn.title=box?'Leiste andocken':'Leiste lösen';btn.innerHTML=icon(box?'shrink':'expand');
    el.style.cssText='';
    if(box){
      const w=Math.min(innerWidth*.85,Math.max(250,box.w)),h=Math.min(innerHeight*.85,Math.max(300,box.h));
      Object.assign(el.style,{left:Math.min(innerWidth-w,Math.max(0,box.x))+'px',top:Math.min(innerHeight-h,Math.max(0,box.y))+'px',width:w+'px',height:h+'px'});
    }
    const key='--'+name;
    if(box)document.documentElement.style.setProperty(key,'0px');else document.documentElement.style.removeProperty(key);
  }
  localWrite('panels',layout);requestAnimationFrame(draw);
}
function initPanels(){
  for(const name of ['left','right']){
    const el=$(name),h=el.querySelector('h2'),b=document.createElement('button');b.id='dock-'+name;b.className='icon dockBtn';
    h.parentElement.appendChild(b);
    b.onclick=()=>{
      const r=el.getBoundingClientRect();
      layout[name]=layout[name]?null:{x:r.left+(r.left<50?26:-26),y:r.top+10,w:Math.max(285,r.width),h:r.height-40};
      arrangePanels();
    };
    h.ondblclick=()=>{if(innerWidth>=950)b.click();};
    h.onpointerdown=e=>{
      if(!el.classList.contains('floatingPane')||e.button!==0)return;
      e.preventDefault();h.setPointerCapture(e.pointerId);
      const ox=el.offsetLeft-e.clientX,oy=el.offsetTop-e.clientY;
      h.onpointermove=m=>{el.style.left=Math.max(0,Math.min(innerWidth-el.offsetWidth,m.clientX+ox))+'px';el.style.top=Math.max(0,Math.min(innerHeight-el.offsetHeight,m.clientY+oy))+'px';};
      h.onlostpointercapture=()=>{h.onpointermove=null;saveBox();};
    };
    function saveBox(){
      if(!el.classList.contains('floatingPane')||el.offsetWidth===0)return;
      layout[name]={x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight};localWrite('panels',layout);
    }
    el.addEventListener('pointerup',saveBox);new ResizeObserver(saveBox).observe(el);
  }
  window.addEventListener('resize',arrangePanels);arrangePanels();
}
function layoutDialog(){
  dialog('Arbeitsbereich',`<p>Am Symbol neben der Überschrift löst du eine Leiste ab. Ziehe sie an der Überschrift oder ändere ihre Größe unten rechts. Ein Doppelklick dockt sie wieder an.</p>
  <div class="grid2"><button class="outline" id="defaultLayout">Standard</button><button class="outline" id="mirrorLayout">Seiten tauschen</button><button class="outline" id="focusLayout">Großer Plan</button><button class="outline" id="saveLayout">Layout merken</button><button class="outline" id="recallLayout">Layout laden</button>
  ${window.desktopAPI?'<button class="outline" id="newWindow">Neues Fenster</button>':''}</div>
  <p class="muted">Ein neues Fenster öffnet sich bei mehreren Monitoren auf dem nächsten Bildschirm mit einem eigenen Projekt. Im Windows-Menü unter Ansicht kannst du die Skalierung anpassen.</p>`,[['Lokale Sicherungen',recoverDialog],['Fertig',null,'primary']]);
  const act=(id,fn)=>{if($(id))$(id).onclick=()=>{modal.close();fn();arrangePanels();};};
  act('defaultLayout',()=>{layout={left:null,right:null,swap:false};wide(false);});
  act('mirrorLayout',()=>{layout.swap=!layout.swap;wide(false);});
  act('focusLayout',()=>wide(true));
  act('saveLayout',()=>{localWrite('layoutPreset',{layout,expanded});toast('Layout gespeichert.');});
  act('recallLayout',()=>{const p=localRead('layoutPreset',null);if(!p)return toast('Noch kein gespeichertes Layout.');layout=p.layout;wide(p.expanded);});
  act('newWindow',()=>window.desktopAPI.newWindow());
}

