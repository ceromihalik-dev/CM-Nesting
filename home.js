/* Local start page. Native files are reopened by a recent-file handle. For
   browser imports and templates the card explicitly identifies a local copy. */
const startPage=(()=>{
  let page,exampleCard,section='recent',token=0,storing=Promise.resolve();
  const native=window.desktopAPI;
  function transaction(mode,action){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('cm-nesting-home',1);
      req.onupgradeneeded=()=>{
        for(const store of ['cards','copies'])req.result.createObjectStore(store);
      };
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,t=db.transaction(['cards','copies'],mode);
        const value=action(t.objectStore('cards'),t.objectStore('copies'));
        t.oncomplete=()=>{db.close();resolve(value?.result);};
        t.onabort=()=>{db.close();reject(t.error);};
      };
    });
  }
  function cardInfo(title=$('title').value){
    const c=document.createElement('canvas');c.width=510;c.height=238;
    if(current().length)previewPlan(c,result,stockList(),sheet);
    else if(parts.length)previewPlan(c,{sheets:[[{id:0,x:0,y:0,angle:0}]],stockIds:['p']},
      [{id:'p',w:parts[0].w,h:parts[0].h,zones:[]}]);
    return {title,qty:count(),plates:result?.sheets?.length||0,preview:parts.length?c.toDataURL('image/png'):'',machine:machineStatus()};
  }
  function record(info,ref,data,template=false){
    const key=ref?.key||uid(),item={...info,key,template,name:ref?.name||'',disk:!!ref?.disk,time:Date.now()};
    storing=storing.then(()=>transaction('readwrite',(cards,copies)=>{
      cards.put(item,key);
      if(!item.disk)copies.put(data,key);
      const all=cards.getAll();
      all.onsuccess=()=>{
        const extra=all.result.filter(r=>!r.template).sort((a,b)=>b.time-a.time).slice(12);
        for(const row of extra){cards.delete(row.key);copies.delete(row.key);}
      };
    })).then(()=>true).catch(()=>{toast('Vorschau konnte nicht lokal gespeichert werden.');return false;});
    return storing;
  }
  const visible=()=>page&&!page.hidden;
  function hide(){
    if(!visible())return;
    token++;page.hidden=true;
    document.body.classList.remove('showStart');
    if(!worker&&!batch)$('body').inert=$('workspace').inert=false;
  }
  function fresh(){
    hide();
    if(demo&&!changed)newProject();else if(files.length||changed)activateTab(tabsOpen.length);
  }
  async function load(blob,ref,template=false){
    const ok=await loadProject(blob,template,template);
    if(!ok)return;
    if(template){
      $('title').value=(ref.title+' · Kopie').slice(0,70);updateTitle();renderTabs();
      toast('Vorlage als neues Projekt geöffnet.');
    }else{
      const meta=cardInfo();
      await record(meta,ref,ref?.disk?null:await blob.text());
    }
  }
  let choosing=false;
  async function open(key=null,fromStart=false){
    if(choosing||blocked())return;
    if(!native?.openProject){
      $('project').click();return;
    }
    choosing=true;
    try{
      const ref=await native.openProject(key);
      if(!ref||blocked())return;
      const run=()=>load(new Blob([ref.data]),{key:ref.key,name:ref.name,disk:true});
      if(fromStart){fresh();await run();}else replaceProject(run);
    }catch{dialog('Projekt nicht gefunden','Wähle die Projektdatei erneut aus. Sie wurde möglicherweise verschoben oder umbenannt.',[['Schließen'],['Durchsuchen',()=>open(null,fromStart),'primary']]);}
    finally{choosing=false;}
  }
  async function useCard(c){
    if(c.disk)return open(c.key,true);
    try{
      const data=await transaction('readonly',(_,copies)=>copies.get(c.key));
      if(!data||!visible()||blocked())return;
      fresh();
      await load(new Blob([data]),c,c.template);
    }catch{toast('Die lokale Kopie kann nicht geöffnet werden.');}
  }
  function makeCard(c){
    const row=document.createElement('article');
    const label=c.template?'Vorlage':c.disk?c.name:'Lokale Kopie';
    row.innerHTML='<button class="homeCard"><div class="cardPicture"></div><strong class="ellipsis">'+esc(c.title||'Ohne Titel')+
      '</strong><span class="ellipsis">'+esc(label)+'</span><small>'+c.qty+(c.qty===1?' Teil · ':' Teile · ')+c.plates+(c.plates===1?' Platte · ':' Platten · ')+new Date(c.time).toLocaleDateString('de-DE')+'</small></button>'+
      '<button class="icon removeCard" aria-label="'+(c.template?'Vorlage löschen':'Aus Verlauf entfernen')+'">'+icon('x')+'</button>';
    const pic=row.querySelector('.cardPicture');
    if(c.preview?.startsWith('data:image/png;base64,')){
      const img=document.createElement('img');img.alt='';img.src=c.preview;pic.append(img);
    }else pic.innerHTML=icon('layout');
    row.firstChild.title=[c.title,c.name,c.machine].filter(Boolean).join(' · ');
    row.firstChild.onclick=()=>useCard(c);
    row.lastChild.onclick=()=>confirmAction(c.template?'Vorlage löschen?':'Eintrag entfernen?',
      c.template?'Die lokale Vorlage „'+c.title+'“ wird gelöscht. Bestehende Projekte bleiben erhalten.':
      'Nur der Verlaufseintrag'+(c.disk?'':' mit seiner lokalen Kopie')+' wird entfernt. Die Originaldatei bleibt erhalten.',
      'Entfernen',async()=>{
        try{
          if(c.disk)await native?.forgetProject?.(c.key);
          await transaction('readwrite',(cards,copies)=>{cards.delete(c.key);copies.delete(c.key);});
          populate();
        }catch{toast('Eintrag konnte nicht entfernt werden.');}
      });
    return row;
  }
  async function populate(){
    const t=++token;
    for(const b of page.querySelectorAll('[data-list]'))b.setAttribute('aria-pressed',String(b.dataset.list===section));
    const list=$('homeCards');list.replaceChildren();
    const isTemplate=section==='template';
    $('storeTemplate').hidden=!isTemplate;
    $('storeTemplate').disabled=!files.length;
    try{
      await storing;
      const all=await transaction('readonly',cards=>cards.getAll());
      if(t!==token||!visible())return;
      const rows=all.filter(c=>c.template===isTemplate).sort((a,b)=>b.time-a.time);
      for(const row of rows)list.append(makeCard(row));
      if(!rows.length)list.innerHTML='<p class="homeEmpty">'+(isTemplate?
        'Öffne eine Zeichnung und speichere das Projekt hier als wiederverwendbare Vorlage.':
        'Sobald du ein Projekt öffnest oder speicherst, erscheint es hier mit Vorschau.')+'</p>';
      if(!rows.length&&!isTemplate&&exampleCard.preview){
        const demoButton=document.createElement('button');
        demoButton.className='demoHome';demoButton.id='homeSample';
        demoButton.innerHTML='<img alt=""><span><b>Lautsprecherbox</b><small>Beispiel mit 14 Teilen auf einer Platte öffnen</small></span>'+icon('arrow');
        demoButton.querySelector('img').src=exampleCard.preview;
        demoButton.onclick=()=>{hide();if(!demo||changed){activateTab(tabsOpen.length);loadDemo();}};
        list.append(demoButton);
      }
    }catch{if(t===token)list.textContent='Auf diesem Rechner ist der lokale Verlauf nicht verfügbar.';}
  }
  function storeTemplate(){
    if(!files.length||!validateSettings())return;
    dialog('Projektvorlage erstellen',field('templateName','Bezeichnung',$('title').value,'text')+
      '<p class="muted">Die Vorlage enthält die Zeichnungen, das Material, die Maschineneinstellungen und den aktuellen Plan. Sie bleibt auf diesem Rechner.</p>',
      [['Abbrechen'],['Vorlage speichern',async()=>{
        const title=$('templateName').value.trim();
        if(!title)return toast('Bitte einen Namen eingeben.');
        const data=projectJSON();
        if(new Blob([data]).size>limits.project)return toast('Projekt zu groß für eine Vorlage.');
        if(await record(cardInfo(title),null,data,true)){toast('Vorlage gespeichert.');populate();}
      },'primary']]);
  }
  function action(id,symbol,text,detail){
    return '<button id="'+id+'" class="homeAction">'+icon(symbol)+'<span><b>'+text+'</b><small>'+detail+'</small></span>'+icon('arrow')+'</button>';
  }
  function init(){
    native?.onDocument?.(key=>open(key,true));
    exampleCard=cardInfo();
    icons.home='M3 10 12 3 21 10V21H14V14H10V21H3Z';
    const button=document.createElement('button');
    button.id='homeButton';button.className='icon';button.title='Startseite';button.setAttribute('aria-label','Startseite');button.innerHTML=icon('home');
    $('about').after(button);
    button.onclick=()=>visible()?hide():show();
    page=document.createElement('section');page.hidden=true;page.id='startPage';page.className='scroll';
    page.innerHTML='<div class="homeWrap"><div class="homeTop"><h1>Projekte</h1><button id="leaveHome">'+icon('arrow')+'<span></span></button></div>'+
      '<div class="homeGrid"><div><div class="homeActions"><button id="homeNew" class="primary">'+icon('add')+'Neues Projekt</button>'+
      '<button id="homeOpen" class="outline">'+icon('folder')+'Projekt öffnen</button></div>'+
      '<button id="homeDrop">'+icon('import')+'<span><strong>CAD-Dateien hier ablegen</strong><small>DWG · DXF · STEP · STP · SVG</small></span><b>Dateien auswählen</b></button>'+
      '<div class="homeTabs"><button data-list="recent">Zuletzt verwendet</button><button data-list="template">Vorlagen</button>'+
      '<button id="storeTemplate" class="link" hidden>'+icon('add')+'Als Vorlage speichern</button></div><div id="homeCards"></div></div>'+
      '<aside><h3>Werkstatt</h3>'+action('homeMachines','target','Maschinenprofile','Arbeitsraum und Werkzeuge')+
      action('homeParts','library','Bauteilbibliothek','Auftrags- und Füllteile')+action('homeStock','layers','Materiallager','Platten und Reststücke')+
      action('homeMaterials','wood','Materialstamm','Sorten, Stärken und Preise')+
      '<h3>Weitere Funktionen</h3>'+action('homeBackup','rotate','Lokale Sicherungen','Projektstand wiederherstellen')+
      action('homeArchive098','folder','Projektarchiv','Versionen suchen und vergleichen')+
      action('homeHistory','file','Version '+esc(appInfo.version),'Änderungen ansehen')+
      '<button id="homeUpdates" class="link">'+icon('download')+'Nach Updates suchen</button></aside></div>'+
      '<div class="homeFoot"><label><input id="showOnLaunch" type="checkbox">Startseite beim Programmstart anzeigen</label><span id="homeCPU"></span></div></div>';
    document.body.append(page);
    for(const b of page.querySelectorAll('[data-list]'))b.onclick=()=>{section=b.dataset.list;populate();};
    $('storeTemplate').onclick=storeTemplate;
    $('leaveHome').onclick=hide;
    $('homeNew').onclick=fresh;
    $('homeOpen').onclick=()=>open(null,true);
    $('homeDrop').onclick=()=>openCAD();
    $('homeBackup').onclick=()=>{hide();recoverDialog();};
    $('homeArchive098').onclick=()=>{hide();projectHistory098.open(true);};
    $('homeHistory').onclick=showChangelog;
    $('homeUpdates').hidden=!native?.checkUpdates;
    $('homeUpdates').onclick=()=>$('checkUpdates').click();
    $('showOnLaunch').checked=localRead('start',!!native?.openProject)===true;
    $('showOnLaunch').onchange=e=>localWrite('start',e.target.checked);
    for(const [id,fn] of Object.entries({homeParts:openPartsLibrary,homeMachines:openMachines,homeStock:stockDialog,homeMaterials:materialsDialog})){
      $(id).onclick=()=>{hide();if(demo&&!changed)newProject();fn();};
    }
    document.addEventListener('keydown',e=>{
      if(!visible()||document.querySelector('dialog[open]'))return;
      if(e.key==='Escape'){hide();e.preventDefault();}
      e.stopPropagation();
    },true);
    if($('showOnLaunch').checked||location.hash==='#start')show();
  }
  function show(){
    if(blocked())return;
    $('leaveHome').querySelector('span').textContent=demo&&!changed?'Zum Schnittplan':'Zurück zum Projekt';
    $('homeCPU').textContent=cpuCount+' logische Prozessoren · '+cpuModes[cpuPreference().mode];
    $('homeMachines').querySelector('small').textContent=machineStatus()||'Arbeitsraum und Werkzeuge';
    page.hidden=false;document.body.classList.add('showStart');
    $('workspace').inert=$('body').inert=true;
    page.scrollTop=0;populate();
  }
  async function accept(pick){
    if(!pick.length||blocked())return;
    const project=pick.find(f=>/\.cmnest$/i.test(f.name));
    if(project&&pick.length!==1)return toast('Öffne die Projektdatei bitte einzeln.');
    if(project){
      const run=()=>load(project);
      if(visible()){fresh();await run();}else replaceProject(run);
    }else{
      if(visible())fresh();
      importFiles(pick);
    }
  }
  return {init,show,hide,visible,open,accept,record,cardInfo};
})();
