/* Only the second pass can add extras. The original quantities remain untouched. */
function fillerCount(plan=result){
  return plan?.sheets.reduce((n,L)=>n+L.filter(a=>a.filler).length,0)||0;
}
function mountFillButton(){
  const n=fillerCount();
  const holder=document.createElement('div');
  holder.className='floating fillTools';
  holder.innerHTML='<button id="fillSpace" title="Restflächen füllen · Zusatzteile verwalten">'+
    icon('nest')+'<span>Restflächen füllen</span>'+(n?'<b>+'+n+' F</b>':'')+'</button>';
  $('tools').appendChild(holder);
  $('fillSpace').onclick=fillDialog;
}
function fillDialog(){
  if(!result?.sheets.length||blocked())return;
  if(result.missing.length)return dialog('Restflächen füllen','<p>Es fehlen noch Teile aus dem Auftrag. Platziere zuerst alle bestellten Teile.</p>',[['Schließen']]);
  if(count()>=500)return dialog('Restflächen füllen','Es sind bereits 500 Werkstücke eingeplant. Die Obergrenze ist erreicht.',[['Schließen']]);
  const all=result.sheets.length>1,extras=fillerCount();
  const rows=parts.map(p=>{
    const title=code(p.id)+' · '+p.name;
    return '<div class="fillRow" data-fill-id="'+p.id+'"><label for="allow'+p.id+'">'+
      '<input type="checkbox" id="allow'+p.id+'"><svg viewBox="'+[-p.w*.06,-p.h*.06,p.w*1.12,p.h*1.12].join(' ')+'"><path fill-rule="evenodd" d="'+pathD(p.rings)+'"/></svg>'+
      '<span><strong class="ellipsis">'+esc(title)+'</strong><small class="ellipsis">'+esc(matLabel(materialFor(p)))+' · '+fmt(p.w)+' × '+fmt(p.h)+' mm</small></span></label>'+
      '<span class="fillQuota"></span><input type="number" step="1" min="1" max="500" id="cap'+p.id+'" aria-label="Maximale Zusatzmenge für '+esc(title)+'" disabled></div>';
  }).join('');
  const buttons=[['Abbrechen']];
  if(extras)buttons.push(['Füllteile entfernen',()=>replaceExtras(target(),null),'clearExtras']);
  buttons.push(['Flächen füllen',()=>startExtras(target(),limits),'primary']);
  dialog('Restflächen füllen','<div id="fillPanel">'+
    '<p>Wähle die Bauteile aus und gib an, wie viele Exemplare du <b>zusätzlich</b> brauchst. Die bestellten Teile bleiben liegen. Es kommt keine neue Platte hinzu.</p>'+
    '<div class="fillHead"><select aria-label="Zu füllende Platten" id="fillTarget">'+
    (all?'<option value="-1">Alle '+result.sheets.length+' Platten</option>':'')+
    '<option value="'+sheet+'">Platte '+(sheet+1)+'</option></select>'+
    '<input type="search" placeholder="Teil oder Material suchen" aria-label="Teil oder Material suchen" id="fillFilter"></div>'+
    '<div class="fillColumns"><span>Bauteil</span><span>Auftrag</span><span>Max. extra</span></div>'+
    '<div id="fillRows">'+rows+'<p id="fillNone" hidden>Kein passendes Teil gefunden.</p></div>'+
    '<div id="fillSummary" aria-live="polite"></div><small id="fillNote"></small></div>',buttons);
  const target=()=>Number($('fillTarget').value),save=$('modalButtons').querySelector('.primary');
  const remove=$('modalButtons').querySelector('.clearExtras');
  const list=Array.from($('fillRows').querySelectorAll('.fillRow'),(el,id)=>({
    el,p:parts[id],on:$('allow'+id),cap:$('cap'+id),qty:el.querySelector('.fillQuota'),
    key:el.querySelector('label').textContent.toLocaleLowerCase('de-DE')
  }));
  const limits=[];
  let capacity=0,previous=0;
  function refresh(){
    let total=0,valid=true;
    for(const {el,p,on,cap} of list){
      cap.disabled=!on.checked;
      const n=on.checked?cap.valueAsNumber:0;
      const bad=on.checked&&(!Number.isInteger(n)||n<1||n>500);
      cap.setAttribute('aria-invalid',String(bad));
      if(bad)valid=false;
      limits[p.id]=n;total+=n;
    }
    const warn=!valid||total>capacity;
    save.disabled=warn||!total;
    $('fillSummary').classList.toggle('caution',warn);
    $('fillSummary').textContent=!valid?'Eine ganze Zahl von 1 bis 500 eingeben.':
      total>capacity?'Höchstens '+capacity+' weitere Teile möglich. Bitte Stückzahlen reduzieren.':
      'F · Türkis markiert'+(total?' · bis zu '+total+' zusätzliche Teile':' · noch kein Teil gewählt');
    $('fillNote').textContent=(previous?'Die '+previous+' bisherigen Füllteile der Auswahl werden neu verteilt. ':'')+
      'Die Berechnung nutzt nur passendes Material und berücksichtigt Abstände und Sperrflächen.';
  }
  function scope(){
    const scope=target(),materials=new Set(),counts=new Map();
    previous=0;
    result.sheets.forEach((L,i)=>{
      if(scope!==-1&&scope!==i)return;
      materials.add(sheetInfo(i).materialId);
      for(const a of L)if(a.filler){counts.set(a.id,(counts.get(a.id)||0)+1);previous++;}
    });
    if(remove)remove.disabled=!previous;
    capacity=500-count()-extras+previous;
    for(const {p,on,cap,el,qty} of list){
      on.disabled=!materials.has(p.materialId||work.defaultMat);
      on.checked=counts.has(p.id);
      cap.value=counts.get(p.id)||Math.min(capacity,10);
      qty.textContent=on.disabled?'anderes Material':(p.on?p.qty+' ×':'–');
      el.classList.toggle('unavailable',on.disabled);
    }
    refresh();
  }
  $('fillRows').oninput=refresh;
  $('fillTarget').onchange=scope;
  $('fillFilter').oninput=e=>{
    const key=e.target.value.trim().toLocaleLowerCase('de-DE');
    let shown=0;for(const {el,key:k} of list){el.hidden=!k.includes(key);if(!el.hidden)shown++;}
    $('fillNone').hidden=!!shown;
  };
  scope();
}
function startExtras(target,limits){
  if(worker||batch||!result?.sheets.length||!validateSettings())return;
  try{
    checkWork(work,cfg);
    if(work.protect&&cfg.gap<toolDiameter())throw Error('Der Teileabstand ist kleiner als der Werkzeugdurchmesser. Bitte den Abstand prüfen.');
    const settings=runOptions();
    settings.fillOnly=true;
    settings.fillPage=target;
    settings.locks=[];
    result.sheets.forEach((L,i)=>{
      for(const {id,copy,x,y,angle,filler} of L)if(!filler)
        settings.locks.push({id,copy,x,y,angle,sheet:i,stockId:result.stockIds[i]});
    });
    startPacking(settings,true,packingInput(limits),'Freie Flächen werden gefüllt',raw=>{
      const best=raw.plans[0];
      if(!best||best.sheets.length!==result.sheets.length||best.stockIds.some((s,i)=>s!==result.stockIds[i]))
        throw Error('Kein passender Plan gefunden. Die Belegung ist unverändert.');
      const additions=best.sheets.map(L=>L.filter(a=>!a.locked));
      const n=additions.flat().length,max=limits.reduce((a,b)=>a+b,0);
      if(!n){
        endWork();
        return dialog('Keine Füllteile platziert','Die Belegung bleibt unverändert. Prüfe Größe, Material und Abstand oder erhöhe das Zeitlimit.',[['Schließen'],['Auswahl ändern',fillDialog,'primary']]);
      }
      replaceExtras(target,additions);
      endWork();
      toast(n+' von maximal '+max+' Füllteilen platziert'+(raw.timedOut?' · Zeitlimit erreicht':''),4800);
    });
  }catch(e){dialog('Restflächen füllen',esc(e.message),[['Schließen']]);}
}
function replaceExtras(target,additions){
  const next=encodePlan();
  // Rebuild the additions from verified placements only. Keep the order, lock
  // state and coordinates of every regular item, including other plates.
  const numbers=parts.map(p=>p.on?p.qty:0);
  next.sheets=next.sheets.map((L,i)=>{
    const base=L.filter(a=>!a.filler);
    const add=target<0||target===i?(additions?.[i]||[]):L.filter(a=>a.filler);
    return base.concat(add.map(({id,x,y,angle})=>({id,x,y,angle,copy:numbers[id]++,filler:true})));
  });
  const verified=decodePlan(next,parts,cfg);
  historyStack.push({sheet,previousPlan:result});
  if(historyStack.length>60)historyStack.shift();
  result=verified;changed=true;dirtyPlan=false;focus=null;selected=-1;clearSearch();
  if(additions&&!additions[sheet].length)sheet=additions.findIndex(L=>L.length);
  render();
  if(!additions)toast('Füllteile entfernt. Die bestellten Teile bleiben unverändert.');
}
