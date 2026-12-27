/* A profile is a template. Projects own their copy so moving or removing
 * the local catalog cannot alter a saved plan or its tools and fixtures. */
const machineOrigins={bl:'Links unten',br:'Rechts unten',tl:'Links oben',tr:'Rechts oben',center:'Mitte'};
const machineZOrigins={top:'Plattenoberseite',bottom:'Plattenunterseite'};
const machineSizes=m=>[m.x,m.y,m.z].map(n=>fmt(n,3)).join(' × ')+' mm';
const machineHardware=z=>!zoneDefect(z);
function machineZero(key,w,h){
  if(key==='center')return [w/2,h/2];
  return [key.endsWith('r')?w:0,key.startsWith('b')?h:0];
}
function checkMachine(m,withTools=false){
  const valid=(n,min=.001,max=1e6)=>Number.isFinite(n)&&n>=min&&n<=max;
  const title=n=>typeof n==='string'&&n.trim().length&&n.length<=100;
  if(!m||typeof m.id!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(m.id)||!title(m.name))
    throw Error('Bitte einen Namen für die Maschine eingeben.');
  if(!valid(m.x,1,1e5)||!valid(m.y,1,1e5)||!valid(m.z,.001,1e5))
    throw Error('Arbeitsraum prüfen. X und Y ab 1 mm, Z größer als 0 mm.');
  if(![m.origin,m.machineOrigin,m.zOrigin].every(s=>typeof s==='string')||
     !Object.hasOwn(machineOrigins,m.origin)||!Object.hasOwn(machineOrigins,m.machineOrigin)||!Object.hasOwn(machineZOrigins,m.zOrigin))
    throw Error('Nullpunkte für Maschine und Werkstück wählen.');
  if(!Array.isArray(m.fixtures)||m.fixtures.length>250||m.fixtures.some(z=>!validZone(z,m.x,m.y)||!machineHardware(z)))
    throw Error('Spannmittel müssen im Arbeitsraum liegen. Äste und Fehlstellen gehören zur Platte.');
  if(m.fixtures.some(z=>(z.height||0)>m.z))
    throw Error('Ein Spannmittel überragt den Z-Arbeitsraum.');
  if(withTools&&(!Array.isArray(m.tools)||!m.tools.length||!Number.isInteger(m.tool)||!m.tools[m.tool]||
     m.tools.some(t=>!t||!title(t.name)||!valid(t.d)||!valid(t.feed)||!valid(t.pass))||
     !valid(m.hourly,0)||!valid(m.rapid)))
    throw Error('Werkzeug, Durchmesser, Vorschub, Zustellung, Eilgang und Stundensatz prüfen.');
}
function machineConflict(s,m=work.machine){
  if(!m)return '';
  const required=s.thickness+s.zones.reduce((h,z)=>Math.max(h,z.height||0),0);
  const errors=[];
  if(s.w>m.x+1e-7)errors.push('X '+fmt(s.w,3)+' > '+fmt(m.x,3)+' mm');
  if(s.h>m.y+1e-7)errors.push('Y '+fmt(s.h,3)+' > '+fmt(m.y,3)+' mm');
  if(required>m.z+1e-7)errors.push('Z mit Aufspannung '+fmt(required,3)+' > '+fmt(m.z,3)+' mm');
  return errors.join(' · ');
}
function machineStocks(stocks){
  // Suppress unavailable formats for this calculation only. Do not remove
  // stock records from the project or change the saved sheet references.
  return work.machine?stocks.filter(s=>!machineConflict(s)):stocks;
}
function machineIssues(index){
  if(!work.machine)return [];
  const all=stockList(),selected=result?.stockIds;
  const issues=[];
  for(const s of all){
    if(selected?.length?(index===undefined?!selected.includes(s.id):selected[index]!==s.id):!s.qty)continue;
    const problem=machineConflict(s);
    if(problem)issues.push((s.location||fmt(s.w)+' × '+fmt(s.h)+' mm')+' · '+problem);
  }
  return issues;
}
function machineCanNest(){
  if(!work.machine)return true;
  const all=stockList().filter(s=>s.qty),ok=machineStocks(all);
  const missingLock=result?.sheets.some((L,i)=>L.some(a=>a.locked)&&!ok.some(s=>s.id===result.stockIds[i]));
  const stocked=new Set(all.map(s=>s.materialId)),usable=new Set(ok.map(s=>s.materialId));
  const blockedMaterial=parts.some(p=>{
    const id=p.materialId||work.defaultMat;
    return active(p)&&stocked.has(id)&&!usable.has(id);
  });
  if(!missingLock&&!blockedMaterial&&(!all.length||ok.length))return true;
  const reason=missingLock?'Eine Fixierung liegt auf einer ungeeigneten Platte.':'Für das Material ist keine passende Platte im Arbeitsraum verfügbar.';
  dialog('Arbeitsraum prüfen','<p>'+reason+'</p>'+all.filter(s=>machineConflict(s)).slice(0,8).map(s=>'<p class="caution">'+esc((s.location||s.material)+' · '+machineConflict(s))+'</p>').join(''),
    [['Schließen'],['Lager',stockDialog],['Maschinenprofil',openMachines,'primary']]);
  return false;
}
function machineStatus(){return work.machine?.name||'';}
function machineRefresh(){
  const m=work.machine,button=document.createElement('button');
  button.id='machineSelect';button.type='button';
  button.innerHTML=icon('target')+'<span class="ellipsis">'+esc(m?m.name:'Maschinenprofil wählen')+'</span>'+icon('chevron');
  button.title=m?m.name+' · '+machineSizes(m):'Maschinenprofile öffnen';
  button.onclick=()=>openMachines();
  const host=$('shopInfo');
  host.querySelector('h3').after(button);
  if(!m)return;
  const warnings=stockList().filter(s=>s.qty&&machineConflict(s));
  const msg=warnings.length===1?'Ein Format liegt außerhalb des Arbeitsraums und wird ausgelassen.':
    warnings.length?warnings.length+' Formate liegen außerhalb des Arbeitsraums und werden ausgelassen.':'';
  button.insertAdjacentHTML('afterend','<p class="muted">'+esc(machineSizes(m))+'</p>'+(msg?'<p class="caution">'+esc(msg)+'</p>':''));
}
function machineOnOpen(restored){
  if(!restored&&!blocked()&&localRead('askMachine',false)===true)openMachines();
}
const machineLibrary=(()=>{
  const storage='cm9-machine-profiles';
  // Reject stale edits across windows instead of replacing a changed catalog.
  function read(){
    const raw=localStorage.getItem(storage);
    const list=raw===null?[]:JSON.parse(raw);
    if(!Array.isArray(list)||list.length>100||new Set(list.map(m=>m.id)).size!==list.length)
      throw Error('Die lokale Maschinenliste ist ungültig.');
    for(const entry of list)checkMachine(entry,true);
    return {raw,list};
  }
  function write(snapshot,items){
    if(items.length>100)throw Error('Höchstens 100 Maschinenprofile pro Rechner.');
    if(snapshot.raw!==localStorage.getItem(storage))throw Error('Profile in einem anderen Fenster geändert. Bitte erneut öffnen.');
    localStorage.setItem(storage,JSON.stringify(items));
  }
  function strip(z){
    const {type,shape,x,y,w,h,height,angle,clearance,points}=z;
    return {type,shape:shape||'rect',x,y,w,h,height:height||0,angle:angle||0,clearance:clearance||0,...(shape==='polygon'?{points:structuredClone(points)}:{})};
  }
  const key=z=>JSON.stringify(strip(z));
  function capture(){
    const m=work.machine;
    const {tools,tool,rapid,hourly}=work;
    return {id:uid(),name:m?m.name+' · Projekt':'Meine CNC',x:m?.x??cfg.w,y:m?.y??cfg.h,z:m?.z??100,
      origin:m?.origin??'bl',machineOrigin:m?.machineOrigin??'bl',zOrigin:m?.zOrigin??'top',
      tools:structuredClone(tools),tool,rapid,hourly,fixtures:work.zones.filter(machineHardware).map(strip)};
  }
  function resolve(m,resize,install){
    const next=structuredClone(work),c={...cfg};
    // Remove only previously installed, still unchanged fixtures. Material
    // defects, user-added clamps and manual edits must survive a profile swap.
    const old=next.machine,used=new Set();
    if(old){
      const initial=new Set(old.fixtures.map(key));
      next.zones=next.zones.filter(z=>{
        if(z.fromMachine!==old.id||used.has(key(z))||!initial.has(key(z)))return true;
        used.add(key(z));return false;
      });
    }
    if(m){
      checkMachine(m,true);
      if(resize){c.w=m.x;c.h=m.y;}
      const {tools,tool,rapid,hourly,...profile}=structuredClone(m);
      Object.assign(next,{machine:profile,tools,tool,rapid,hourly});
      if(install){
        const present=new Set(next.zones.map(key));
        for(const z of m.fixtures){
          if(!validZone(z,c.w,c.h))throw Error('Ein Spannmittel liegt außerhalb der Standardplatte. Format anpassen oder die Übernahme der Spannmittel abwählen.');
          if(!present.has(key(z)))next.zones.push({...strip(z),fromMachine:m.id});
          present.add(key(z));
        }
      }
    }else delete next.machine;
    const invalid=cfgError(c,next);
    if(invalid)throw Error(invalid);
    checkWork(next,c);
    return {next,c};
  }
  function updateDimensions(next){
    if(!result?.dimensions?.length)return;
    const positions=new Map(next.zones.map((z,i)=>[key(z),i]));
    // Replacing fixtures changes obstacle indices, even for an untouched
    // knot on the same board. A removed obstacle cannot keep a dimension.
    result.dimensions=result.dimensions.flatMap(d=>{
      if(result.stockIds[d.page]!=='base')return [d];
      const out={...d};
      for(const k of ['from','to']){
        if(typeof d[k]!=='string'||!d[k].startsWith('z'))continue;
        const old=work.zones[+d[k].slice(1)];
        const i=old&&positions.get(key(old));
        if(i===undefined)return [];
        out[k]='z'+i;
      }
      return [out];
    });
  }
  function apply(m,resize,install){
    const {next,c}=resolve(m,resize,install);
    let valid=true;
    if(result)try{decodePlan(encodePlan(),parts,c,next);}catch{valid=false;}
    const commit=()=>{
      dimensions.close();
      if(valid)updateDimensions(next);
      work=next;cfg=c;setControls();clearSearch();historyStack=[];
      if(files.length)changed=true;
      if(resize)resetView();
      if(!valid)changedPlan();
      else{if(result)delete result.remnants;render();}
      toast(!m?'Maschinenprofil gelöst.':valid?'Maschinenprofil übernommen.':'Maschinenprofil übernommen. Bitte die Teile neu anordnen.');
    };
    modal.close();
    if(!valid)confirmAction('Plan neu anordnen?', 'Die neue Aufspannung oder das Plattenformat passt nicht zur bisherigen Belegung. Beim Übernehmen werden Plan und Fixierungen entfernt.', 'Profil übernehmen',commit);
    else commit();
  }
  function sketch(m,s){
    const W=Math.max(m.x,s.w||0),H=Math.max(m.y,s.h||0),u=Math.max(W/355,H/178);
    const [x,y]=machineZero(m.machineOrigin,m.x,m.y),[a,b]=machineZero(m.origin,s.w,s.h);
    const zones=m.fixtures.map((z,i)=>zonePaint(z,i,'machineMark',u)).join('');
    return '<svg class="machineBed" role="img" aria-label="Maschinentisch mit Standardplatte, Nullpunkten und Profilspannmitteln" viewBox="'+[-10*u,-10*u,W+20*u,H+20*u].join(' ')+'">'+
      zonePatterns('machineMark',11*u)+
      '<rect width="'+m.x+'" height="'+m.y+'" stroke="var(--blue)" fill="var(--blue)" fill-opacity=".08" stroke-width="'+1.8*u+'"/>'+
      '<rect width="'+s.w+'" height="'+s.h+'" stroke="var(--green)" stroke-width="'+1.3*u+'" stroke-dasharray="'+4*u+' '+3*u+'" fill="var(--green)" fill-opacity=".1"/>'+zones+
      '<rect x="'+(x-7*u)+'" y="'+(y-7*u)+'" width="'+14*u+'" height="'+14*u+'" fill="var(--desk)" stroke="var(--blue)" stroke-width="'+2*u+'"/>'+
      '<circle cx="'+a+'" cy="'+b+'" r="'+4*u+'" fill="var(--green)" stroke="var(--desk)" stroke-width="'+u+'"/></svg>'+
      '<div class="machineLegend"><span>□ Maschinennullpunkt</span><span>● Werkstücknullpunkt</span></div>'+
      '<p class="muted">Platte links oben angelegt · Versatz X '+fmt(a-x,3)+' mm · Y '+fmt(y-b,3)+' mm</p>';
  }
  function open(preferred){
    let snapshot;
    try{snapshot=read();}catch(e){dialog('Maschinenprofile',esc(e.message),[['Schließen']]);return;}
    const {list}=snapshot,m=work.machine;
    const first=list.find(q=>q.id===(preferred||m?.id))||list[0];
    const label=m?'Projekt · '+m.name:'Noch kein Profil im Projekt';
    dialog('Maschinenprofile','<div id="machineManager">'+
      '<div class="machineProject"><b>'+esc(label)+'</b><button id="machineCapture" class="link">Aus Projekt erstellen</button></div>'+
      '<div class="machineBar"><select aria-label="Lokales Maschinenprofil" id="machineList">'+
      (list.length?choice(list.map(q=>[q.id,q.name]),first.id):'<option value="">Noch keine Maschine gespeichert</option>')+'</select>'+
      '<button class="on" id="machineNew">'+icon('add')+'Neu</button><button id="machineEdit">Bearbeiten</button>'+
      '<button id="machineCopy">Kopieren</button><button class="icon" title="Profil löschen" aria-label="Profil löschen" id="machineDelete">'+icon('trash')+'</button></div>'+
      '<div id="machineSummary"></div><p id="machineProblem" role="alert"></p>'+
      flag('machineAsk','Beim Öffnen einer Projektdatei die Profilwahl anzeigen',localRead('askMachine',false)===true)+
      '<p class="muted">Lokale Profile dienen als Vorlagen. Beim Übernehmen erhält das Projekt eine eigene Kopie mit Werkzeugen, Vorschüben und Stundensatz.</p></div>',
      [...(m?[['Profil lösen',()=>confirmAction('Profil lösen?','Unveränderte Profilspannmittel werden von der Standardplatte entfernt. Eigene Sperrflächen, Werkzeuge und Stundensatz bleiben erhalten.','Lösen',()=>{
        try{apply(null,false,false);}
        catch(e){dialog('Eingaben prüfen',esc(e.message),[['Schließen']]);}
      })]]:[]),
      ['Schließen'],['Im Projekt verwenden',null,'primary']]);
    const pick=()=>list.find(x=>x.id===$('machineList').value);
    const submit=$('modalButtons').querySelector('.primary');
    const problem=err=>{$('machineProblem').textContent=err.message;};
    $('machineAsk').onchange=e=>localWrite('askMachine',e.target.checked);
    $('machineNew').onclick=()=>edit({...capture(),name:'Neue Maschine',fixtures:[]},snapshot);
    $('machineCapture').onclick=()=>edit(capture(),snapshot);
    $('machineCopy').onclick=()=>edit({...structuredClone(pick()),id:uid(),name:pick().name.slice(0,61)+' · Kopie'},snapshot);
    $('machineEdit').onclick=()=>edit(structuredClone(pick()),snapshot);
    $('machineDelete').onclick=()=>{
      const q=pick();
      confirmAction('Profil löschen?',q.name+' aus den lokalen Vorlagen entfernen? Gespeicherte Projekte bleiben unverändert.','Löschen',()=>{
        try{write(snapshot,list.filter(p=>p.id!==q.id));open();}
        catch(e){dialog('Profil nicht gelöscht',esc(e.message),[['Schließen']]);}
      });
    };
    function update(){
      const q=pick();
      $('machineProblem').textContent='';
      for(const id of ['machineList','machineCopy','machineEdit','machineDelete'])$(id).disabled=!q;
      submit.disabled=!q;
      if(!q){
        $('machineSummary').innerHTML='<div class="machineEmpty">'+icon('target')+'<b>Erste Maschine einrichten</b><p>Lege unter „Neu“ Arbeitsraum, Nullpunkte, Fräser und Aufspannung fest. „Aus Projekt erstellen“ übernimmt auch vorhandene Spannmittel der Standardplatte.</p></div>';
        return;
      }
      const t=q.tools[q.tool];
      $('machineSummary').innerHTML='<div class="machineColumns"><div id="machinePreview"></div><div><h3>'+esc(machineSizes(q))+'</h3>'+
        '<p>Maschine · '+machineOrigins[q.machineOrigin]+'<br>Werkstück · '+machineOrigins[q.origin]+'<br>Z · '+machineZOrigins[q.zOrigin]+'</p>'+
        '<p><b>'+esc(t.name)+' · Ø '+fmt(t.d,3)+' mm</b><br>'+fmt(t.feed)+' mm/min · '+fmt(t.pass,3)+' mm je Durchgang<br>'+fmt(q.hourly)+' €/h · '+q.tools.length+' Werkzeuge</p>'+
        flag('machineResize','Standardplatte auf Arbeitsraum setzen',false)+
        (q.fixtures.length?flag('machineFixtures',q.fixtures.length+' Spannmittel auf Standardplatte übernehmen',true):'')+
        '</div></div><div id="machineCheck"></div>';
      const check=()=>{
        let state,notice='';
        submit.disabled=false;
        try{
          const {next,c}=resolve(q,$('machineResize').checked,$('machineFixtures')?.checked);
          state=c;
          const all=stockList(c,next).filter(s=>s.qty),failed=all.filter(s=>machineConflict(s,q));
          if(failed.length)notice=(failed.length===1?'Ein Format passt nicht. ':failed.length+' Formate passen nicht. ')+machineConflict(failed[0],q)+'.';
          if(!next.useBase&&q.fixtures.length)notice+=' Die Standardplatte ist deaktiviert.';
          if(next.stocks.length&&q.fixtures.length)notice+=' Weitere Lagerformate behalten ihre eigene Aufspannung.';
        }catch(e){notice=e.message;submit.disabled=true;}
        $('machineCheck').textContent=notice.trim();
        $('machinePreview').innerHTML=sketch(q,state||{w:q.x,h:q.y});
      };
      $('machineResize').onchange=check;
      if($('machineFixtures'))$('machineFixtures').onchange=check;
      check();
    }
    $('machineList').onchange=update;
    submit.onclick=()=>{
      try{apply(pick(),$('machineResize').checked,$('machineFixtures')?.checked);}
      catch(e){problem(e);}
    };
    update();
  }
  function edit(m,snapshot,tab='base'){
    const existing=snapshot.list.some(v=>v.id===m.id);
    dialog(existing?'Maschine bearbeiten':'Maschine anlegen','<div id="machineEditor">'+
      '<div class="machineTabs"><button data-machine-page="base">'+icon('sliders')+'Maschine</button>'+
      '<button data-machine-page="tools">'+icon('target')+'Werkzeuge</button>'+
      '<button data-machine-page="setup">'+icon('zone')+'Aufspannung</button></div>'+
      '<div data-machine-panel="base">'+field('machineName','Bezeichnung',m.name,'text')+
      '<h3>Arbeitsraum in mm</h3><div class="machineGrid">'+
      field('machineX','X · Breite',m.x)+field('machineY','Y · Länge',m.y)+field('machineZ','Z · Nutzhöhe ab Tisch',m.z)+'</div>'+
      '<h3>Nullpunkte</h3><div class="machineGrid">'+
      choose('machineOrigin','Maschine · XY',machineOrigins,m.machineOrigin)+choose('machinePart','Werkstück · XY',machineOrigins,m.origin)+choose('machineZOrigin','Werkstück · Z',machineZOrigins,m.zOrigin)+'</div>'+
      '<div class="grid2">'+field('machineRapid','Eilgang in mm/min',m.rapid)+field('machineRate','Maschinenstunde in €',m.hourly)+'</div>'+
      '<p class="muted">Die Höhenprüfung vergleicht Materialstärke plus höchsten Überstand mit dem Z-Raum. Werkzeughalter und Verfahrwege zusätzlich im CAM prüfen.</p></div>'+
      '<div data-machine-panel="tools"><p class="muted">Wähle den Standardfräser für diese Maschine. Überprüfe die Beispielwerte vor der Verwendung.</p>'+
      '<div id="machineTools"></div><button class="on" id="machineAddTool">'+icon('add')+'Werkzeug hinzufügen</button></div>'+
      '<div data-machine-panel="setup"><div class="machineColumns"><div id="machineSetupView"></div><div>'+
      '<h3>'+m.fixtures.length+' Spannmittel</h3><p class="muted">Die Positionen gelten ab links oben auf der Standardplatte. Schrauben und Pratzen werden als Sperrflächen berücksichtigt.</p>'+
      '<button id="machineSetup" class="on">'+icon('zone')+'Spannmittel bearbeiten</button>'+
      '<p id="machineSetupInfo" class="muted"></p></div></div></div>'+
      '<p id="machineProblem" role="alert"></p></div>',
      [['Abbrechen',()=>open(m.id)],['Profil speichern',null,'primary']]);
    function readForm(){
      m.name=$('machineName').value.trim();
      m.x=readNum('machineX');m.y=readNum('machineY');m.z=readNum('machineZ');
      m.origin=$('machinePart').value;m.machineOrigin=$('machineOrigin').value;m.zOrigin=$('machineZOrigin').value;
      m.rapid=readNum('machineRapid');m.hourly=readNum('machineRate');
      m.tools=m.tools.map((v,i)=>({name:$('machineTool'+i).value.trim(),d:readNum('machineD'+i),feed:readNum('machineFeed'+i),pass:readNum('machinePass'+i)}));
    }
    function tools(){
      $('machineTools').innerHTML=m.tools.map((t,i)=>'<div class="machineTool">'+
        '<label class="machineRadio"><input type="radio" name="machineDefault" aria-label="Werkzeug '+(i+1)+' als Standard" value="'+i+'" '+(m.tool===i?'checked':'')+'></label>'+
        field('machineTool'+i,'Fräser',t.name,'text')+field('machineD'+i,'Ø in mm',t.d)+field('machineFeed'+i,'mm/min',t.feed)+field('machinePass'+i,'Zustellung (mm)',t.pass)+
        '<button class="icon" data-tool-remove="'+i+'" title="Werkzeug entfernen" aria-label="Werkzeug '+(i+1)+' entfernen" '+(m.tools.length===1?'disabled':'')+'>'+icon('trash')+'</button></div>').join('');
      document.querySelectorAll('[name=machineDefault]').forEach(r=>r.onchange=()=>{m.tool=+r.value;});
      document.querySelectorAll('[data-tool-remove]').forEach(b=>b.onclick=()=>{
        readForm();
        const i=+b.dataset.toolRemove;
        m.tools.splice(i,1);
        if(m.tool>i)m.tool--;
        else if(m.tool===i)m.tool=0;
        tools();
      });
    }
    $('machineAddTool').onclick=()=>{
      readForm();m.tools.push({name:'Neuer Fräser',d:4,feed:1500,pass:2});
      tools();$('machineTool'+(m.tools.length-1)).select();
    };
    tools();
    function show(which){
      document.querySelectorAll('[data-machine-page]').forEach(b=>{
        b.classList.toggle('on',b.dataset.machinePage===which);b.setAttribute('aria-pressed',String(b.classList.contains('on')));
      });
      document.querySelectorAll('[data-machine-panel]').forEach(n=>n.hidden=n.dataset.machinePanel!==which);
      if(which==='setup'){
        readForm();
        const valid=[m.x,m.y].every(n=>Number.isFinite(n)&&n>=1&&n<=1e5);
        $('machineSetup').disabled=!valid;
        $('machineSetupView').innerHTML=valid?sketch(m,{w:m.x,h:m.y}):'';
        $('machineSetupInfo').textContent=valid?'Arbeitsraum · '+machineSizes(m):'Bitte zuerst X und Y prüfen.';
      }
    }
    document.querySelectorAll('[data-machine-page]').forEach(b=>b.onclick=()=>show(b.dataset.machinePage));
    show(tab);
    $('machineSetup').onclick=()=>{readForm();fixtures(m,snapshot);};
    $('modalButtons').querySelector('.primary').onclick=()=>{
      readForm();
      try{
        checkMachine(m,true);
        const items=snapshot.list.slice();
        if(items.some(p=>p.id!==m.id&&materialOrder.compare(p.name,m.name)===0))throw Error('Diese Bezeichnung ist bereits vergeben.');
        if(existing)items[items.findIndex(v=>v.id===m.id)]=m;else items.push(m);
        items.sort((a,b)=>materialOrder.compare(a.name,b.name));
        write(snapshot,items);
        open(m.id);
      }catch(e){$('machineProblem').textContent=e.message;$('machineProblem').scrollIntoView({block:'nearest'});}
    };
  }
  function fixtures(m,snapshot){
    const stock={w:m.x,h:m.y,zones:structuredClone(m.fixtures),materialId:work.defaultMat,id:'fixture-plan',qty:1};
    const back=()=>edit(m,snapshot,'setup');
    dialog('Aufspannung · '+m.name,'<div class="zoneTools zoneStock"><button id="machineClamp">+ Spannpratze</button><button id="machineScrew">+ Schraube</button>'+
      '<small>Spannmittel ab linker oberer Ecke platzieren. Schraubenmaße auf den Kopf beziehen.</small></div>'+zoneEditorBody(),[['Zurück',back],['In Profil übernehmen',null,'primary']]);
    const redraw=mountZoneEditor(()=>stock);
    $('zoneScope').hidden=true;
    const add=(type,shape,size,height)=>{
      if($('addZone').disabled)return;
      const d=Math.min(m.x,m.y,size),n=stock.zones.length,w=shape==='rect'?Math.min(m.x,2*d):d;
      stock.zones.push({type,shape,w,h:d,x:Math.min(m.x-w,(w+2)*n),y:0,height});
      redraw(n);
    };
    $('machineClamp').onclick=()=>add('Spannpratze','rect',30,20);
    $('machineScrew').onclick=()=>add('Schraube','circle',12,4);
    $('modalButtons').querySelector('.primary').onclick=()=>{
      if(stock.zones.some(z=>!machineHardware(z)))return $('zoneError').textContent='Äste und Fehlstellen im Projekt hinterlegen. Hier nur Spannmittel und Schrauben auswählen.';
      m.fixtures=stock.zones.map(strip);back();
    };
  }
  return {open};
})();
function openMachines(){machineLibrary.open();}
