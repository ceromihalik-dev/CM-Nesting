/* One opt-in follow-up pass on existing plates. Store rules on the source
   part, never infer an order quantity from a placement or from a rule. */
function readFillRule(rule){
  if(rule===undefined)return {};
  const {min,max,priority}=rule||{};
  if(!Number.isInteger(max)||max<1||max>500||!Number.isInteger(min)||min<0||min>max||
      !Number.isInteger(priority)||priority<1||priority>3)throw Error('Ungültige Vorgabe für Füllteile.');
  return {fillRule:{min,max,priority}};
}
function fillerCount(plan=result){
  return plan?.sheets.reduce((n,L)=>n+L.filter(a=>a.filler).length,0)||0;
}
function fillUsage(target=-1){
  let area=0,base=0,extra=0;
  result?.sheets.forEach((L,i)=>{
    if(target>=0&&i!==target)return;
    const s=sheetInfo(i);area+=s.w*s.h;
    for(const a of L){
      if(a.filler)extra+=parts[a.id].area;
      else base+=parts[a.id].area;
    }
  });
  const ratio=n=>fmt(area?n*100/area:0,1)+' %';
  return {before:ratio(base),after:ratio(base+extra)};
}
function mountFillButton(){
  const n=fillerCount(),auto=work.fillOptions?.auto===true;
  const holder=document.createElement('div');
  holder.className='floating fillTools';
  holder.innerHTML='<button id="fillSpace" aria-label="Restflächen füllen" title="Restflächen füllen · Zusatzteile verwalten">'+
    icon('nest')+'<span>Restflächen füllen</span>'+(n?'<b>+'+n+' F</b>':auto?'<b>Auto</b>':'')+'</button>';
  if(n){
    const u=fillUsage();
    holder.firstChild.title+=' · Auslastung '+u.before+' → '+u.after;
    holder.insertAdjacentHTML('beforeend','<small title="Auslastung ohne und mit Füllteilen">'+u.before+' → '+u.after+'</small>');
  }
  $('tools').appendChild(holder);
  $('fillSpace').onclick=()=>fillDialog();
}
function fillOptions(){
  const {auto=false,reserveW=0,reserveH=0}=work.fillOptions||{};
  if(typeof auto!=='boolean'||![reserveW,reserveH].every(n=>Number.isFinite(n)&&(n===0||n>=.001)&&n<=100000)||!!reserveW!==!!reserveH)
    throw Error('Vorgabe für das Reststück prüfen.');
  return {auto,reserveW,reserveH};
}
function fillDialog(preselect,draft){
  if(!result?.sheets.length||blocked())return;
  if(result.missing.length)return dialog('Restflächen füllen','<p>Es fehlen noch Teile aus dem Auftrag. Platziere zuerst alle bestellten Teile.</p>',[['Schließen']]);
  if(count()>=500)return dialog('Restflächen füllen','Es sind bereits 500 Werkstücke eingeplant. Die Obergrenze ist erreicht.',[['Schließen']]);
  const all=result.sheets.length>1,extras=fillerCount();
  const options=fillOptions();
  const rows=parts.map(p=>{
    const title=code(p.id)+' · '+p.name;
    return '<div class="fillRow" data-fill-id="'+p.id+'"><label for="allow'+p.id+'">'+
      '<input type="checkbox" id="allow'+p.id+'"><svg viewBox="'+[-p.w*.06,-p.h*.06,p.w*1.12,p.h*1.12].join(' ')+'"><path fill-rule="evenodd" d="'+pathD(p.rings)+'"/></svg>'+
      '<span><strong class="ellipsis">'+esc(title)+'</strong><small class="ellipsis">'+esc(matLabel(materialFor(p)))+' · '+fmt(p.w)+' × '+fmt(p.h)+' mm</small></span></label>'+
      '<span class="fillQuota"></span><input type="number" step="1" min="0" max="500" id="minExtra'+p.id+'" aria-label="Minimale Zusatzmenge für '+esc(title)+'" disabled>'+
      '<input type="number" step="1" min="1" max="500" id="cap'+p.id+'" aria-label="Maximale Zusatzmenge für '+esc(title)+'" disabled>'+
      '<select aria-label="Priorität für '+esc(title)+'" id="fillPrio'+p.id+'">'+
      '<option value="3">Hoch</option><option value="2">Normal</option><option value="1">Niedrig</option></select></div>';
  }).join('');
  const buttons=[['Abbrechen']];
  if(extras)buttons.push(['Füllteile entfernen',()=>replaceExtras(target(),null),'clearExtras']);
  buttons.push(['Vorgaben merken',()=>{store();render();toast('Füllvorgaben im Projekt hinterlegt.');},'saveFillRules']);
  buttons.push(['Flächen füllen',()=>{if(globalScope())store();startExtras(target(),rules,readDimensions());},'primary']);
  dialog('Restflächen füllen','<div id="fillPanel">'+
    '<div class="fillTop"><p>Zusatzmengen je Bauteil. Die Auftragsteile bleiben an ihrer Position.</p><span id="fillUse"></span></div>'+
    '<div class="fillHead"><select aria-label="Zu füllende Platten" id="fillTarget">'+
    (all?'<option value="-1">Alle '+result.sheets.length+' Platten</option>':'')+
    '<option value="'+sheet+'">Platte '+(sheet+1)+'</option></select>'+
    '<input type="search" placeholder="Teil oder Material suchen" aria-label="Teil oder Material suchen" id="fillFilter">'+
    '<button id="fillLibrary">'+icon('folder')+'Aus Bibliothek</button></div>'+
    '<div class="fillColumns"><span>Bauteil</span><span>Auftrag</span><span>Min.</span><span>Max.</span><span>Priorität</span></div>'+
    '<div id="fillRows">'+rows+'<p id="fillNone" hidden>Kein passendes Teil gefunden.</p></div>'+
    '<div class="fillOptions"><div class="reserveFields">Reststück je Platte'+
    '<input type="number" min="0" max="100000" step="any" id="reserveW" value="'+options.reserveW+'" aria-label="Freie Breite in mm">×'+
    '<input type="number" min="0" max="100000" step="any" id="reserveH" value="'+options.reserveH+'" aria-label="Freie Höhe in mm">mm</div>'+
    flag('fillAuto','Nach dem Anordnen automatisch füllen',options.auto)+'</div>'+
    '<div id="fillSummary" aria-live="polite"></div><small id="fillNote"></small></div>',buttons);
  const target=()=>Number($('fillTarget').value),save=$('modalButtons').querySelector('.primary');
  const globalScope=()=>!all||target()===-1;
  const keep=$('modalButtons').querySelector('.saveFillRules');
  const remove=$('modalButtons').querySelector('.clearExtras');
  const list=Array.from($('fillRows').querySelectorAll('.fillRow'),(el,id)=>({
    el,p:parts[id],on:$('allow'+id),cap:$('cap'+id),min:$('minExtra'+id),prio:$('fillPrio'+id),qty:el.querySelector('.fillQuota'),
    key:el.querySelector('label').textContent.toLocaleLowerCase('de-DE')
  }));
  const rules=[];
  let capacity=0,previous=0;
  const readDimensions=()=>({reserveW:readNum('reserveW'),reserveH:readNum('reserveH')});
  function store(){
    work.fillOptions={...readDimensions(),auto:$('fillAuto').checked};
    for(const {p,on} of list){
      if(on.disabled)continue;
      if(on.checked)p.fillRule={...rules[p.id]};
      else delete p.fillRule;
    }
    changed=true;renderTabs();
  }
  function refresh(){
    let total=0,valid=true,low=0;
    for(const {p,on,cap,min,prio} of list){
      cap.disabled=min.disabled=prio.disabled=!on.checked;
      const n=on.checked?cap.valueAsNumber:0,m=on.checked?min.valueAsNumber:0;
      const bad=on.checked&&(!Number.isInteger(n)||n<1||n>500);
      const badMin=on.checked&&(!Number.isInteger(m)||m<0||m>n);
      cap.setAttribute('aria-invalid',String(bad));
      min.setAttribute('aria-invalid',String(badMin));
      if(bad||badMin)valid=false;
      rules[p.id]=on.checked?{min:m,max:n,priority:+prio.value}:null;
      total+=n;low+=m;
    }
    const {reserveW:w,reserveH:h}=readDimensions();
    const badReserve=![w,h].every(n=>Number.isFinite(n)&&(n===0||n>=.001)&&n<=100000)||!!w!==!!h;
    const warn=!valid||badReserve||total>capacity;
    save.disabled=warn||!total;
    keep.disabled=warn||!globalScope()||!total&&$('fillAuto').checked;
    $('fillSummary').classList.toggle('caution',warn);
    $('fillSummary').textContent=!valid?'Ganze Stückzahlen eingeben. Das Minimum darf das Maximum nicht überschreiten.':
      badReserve?'Beide Restmaße eingeben oder mit 0 × 0 mm ausschalten.':
      total>capacity?'Höchstens '+capacity+' weitere Teile möglich. Bitte Stückzahlen reduzieren.':
      'F · Türkis markiert'+(total?' · '+(low?low+' bis ':'bis zu ')+total+' zusätzliche Teile':' · noch kein Teil gewählt');
    $('fillNote').textContent=(previous?'Die '+previous+' bisherigen Füllteile der Auswahl werden neu verteilt. ':'')+
      (!globalScope()?'Automatik und Vorgaben gelten nur für alle Platten. ':
      'Zuerst gelten die Mindestmengen, dann die Prioritäten. ')+
      (w&&h?'Passt das Reststück nicht mehr, bleibt die Platte unverändert.':'0 × 0 mm reserviert keine Fläche.');
  }
  function scope(){
    const scope=target(),materials=new Set(),counts=new Map();
    previous=0;
    result.sheets.forEach((L,i)=>{
      if(scope!==-1&&scope!==i)return;
      materials.add(sheetInfo(i).materialId);
      for(const a of L)if(a.filler){counts.set(a.id,(counts.get(a.id)||0)+1);previous++;}
    });
    const usage=fillUsage(scope);
    $('fillUse').textContent='Auslastung '+usage.before+(previous?' → '+usage.after:'');
    if(remove)remove.disabled=!previous;
    $('fillAuto').disabled=!globalScope();
    capacity=500-count()-extras+previous;
    for(const {p,on,cap,min,prio,el,qty} of list){
      const rule=globalScope()||preselect===p.id?p.fillRule:null;
      on.disabled=!materials.has(p.materialId||work.defaultMat);
      on.checked=!on.disabled&&!!(counts.has(p.id)||rule||preselect===p.id);
      cap.value=rule?.max||counts.get(p.id)||Math.min(capacity,10);
      min.value=rule?.min??0;
      prio.value=rule?.priority??2;
      qty.textContent=on.disabled?'anderes Material':(p.on?p.qty+' ×':'–');
      el.classList.toggle('unavailable',on.disabled);
    }
    refresh();
  }
  $('fillPanel').oninput=refresh;
  $('fillTarget').onchange=scope;
  $('fillLibrary').onclick=()=>{
    // Browsing the catalog is not a request to save changed project rules.
    const snapshot={page:target(),w:$('reserveW').value,h:$('reserveH').value,auto:$('fillAuto').checked,
      rows:list.map(({on,min,cap,prio})=>[on.checked,min.value,cap.value,prio.value])};
    modal.close();openPartsLibrary(id=>fillDialog(id,snapshot));
  };
  $('fillFilter').oninput=e=>{
    const key=e.target.value.trim().toLocaleLowerCase('de-DE');
    let shown=0;for(const {el,key:k} of list){el.hidden=!k.includes(key);if(!el.hidden)shown++;}
    $('fillNone').hidden=!!shown;
  };
  if(draft)$('fillTarget').value=draft.page;
  scope();
  if(draft){
    $('reserveW').value=draft.w;$('reserveH').value=draft.h;$('fillAuto').checked=draft.auto;
    draft.rows.forEach(([picked,low,high,level],i)=>{
      const {on,min,cap,prio}=list[i];on.checked=picked&&!on.disabled;
      min.value=low;cap.value=high;prio.value=level;
    });
    refresh();
  }
  if(Number.isInteger(preselect))$('allow'+preselect)?.scrollIntoView({block:'center'});
}
function autoFillAfterNesting(){
  if(!result?.sheets.length||result.missing.length||work.fillOptions?.auto!==true)return;
  const materials=new Set(result.sheets.map((L,i)=>sheetInfo(i).materialId));
  const rules=parts.map(p=>materials.has(p.materialId||work.defaultMat)?p.fillRule:null);
  if(!rules.some(Boolean))return toast('Keine passenden Füllteile für die verwendeten Platten.');
  startExtras(-1,rules,fillOptions(),true);
}
function startExtras(target,rules,options,automatic=false){
  if(worker||batch||!result?.sheets.length||!validateSettings())return;
  try{
    checkWork(work,cfg);
    const limits=rules.map(rule=>rule?.max||0);
    const max=limits.reduce((a,b)=>a+b,0);
    if(count()+max>500)throw Error('Auftrag und Füllvorgaben überschreiten 500 Teile. Bitte Höchstmengen reduzieren.');
    if(work.protect&&cfg.gap<toolDiameter())throw Error('Der Teileabstand ist kleiner als der Werkzeugdurchmesser. Bitte den Abstand prüfen.');
    const settings=runOptions();
    settings.fillOnly=true;
    settings.fillPage=target;
    settings.fillRules=rules.map((r,i)=>r?{...r,base:parts[i].on?parts[i].qty:0}:null);
    settings.fillReserves=[];
    settings.locks=[];
    result.sheets.forEach((L,i)=>{
      const base=L.filter(a=>!a.filler);
      for(const {id,copy,x,y,angle} of base)
        settings.locks.push({id,copy,x,y,angle,sheet:i,stockId:result.stockIds[i]});
      if((target<0||target===i)&&options.reserveW&&options.reserveH){
        const {reserveW:w,reserveH:h}=options;
        const stock=sheetInfo(i);
        const r=G.remnant({stock,all:base.concat(zoneShapes(stock))},cfg.margin,cfg.gap,w,h);
        if(r.w<w-1e-7||r.h<h-1e-7)throw Error('Auf Platte '+(i+1)+' wurde kein freies Rechteck mit '+fmt(w)+' × '+fmt(h)+' mm gefunden. Der Plan bleibt unverändert.');
        settings.fillReserves[i]={x:r.x+r.w-w,y:r.y+r.h-h,w,h};
      }
    });
    startPacking(settings,true,packingInput(limits),'Freie Flächen werden gefüllt',raw=>{
      const best=raw.plans[0];
      if(!best||best.sheets.length!==result.sheets.length||best.stockIds.some((s,i)=>s!==result.stockIds[i]))
        throw Error('Kein passender Plan gefunden. Die Belegung ist unverändert.');
      const additions=best.sheets.map(L=>L.filter(a=>!a.locked));
      const n=additions.flat().length,placed=parts.map(()=>0);
      for(const a of additions.flat())placed[a.id]++;
      const failures=rules.map((r,i)=>r&&placed[i]<r.min?parts[i].name+' ('+placed[i]+' von '+r.min+')':null).filter(Boolean);
      if(!n||failures.length){
        endWork();
        const reason=failures.length?'Die Mindestmenge wurde nicht erreicht. '+failures.join(', ')+'. ':'';
        if(automatic)return toast(reason+'Keine Füllteile platziert.',5000);
        return dialog('Keine Füllteile platziert',esc(reason)+'Die Belegung bleibt unverändert. Prüfe Größe, Material und Abstand oder erhöhe das Zeitlimit.',[['Schließen'],['Auswahl ändern',()=>fillDialog(),'primary']]);
      }
      replaceExtras(target,additions,automatic);
      endWork();
      const u=fillUsage(target);
      toast(n+' von maximal '+max+' Füllteilen · Auslastung '+u.before+' → '+u.after+(raw.timedOut?' · Zeitlimit erreicht':''),4800);
    });
  }catch(e){if(automatic)toast(e.message,5300);else dialog('Restflächen füllen',esc(e.message),[['Schließen']]);}
}
function replaceExtras(target,additions,automatic=false){
  const next=encodePlan(),relink=dimensions.track(next);
  // Rebuild the additions from verified placements only. Keep the order, lock
  // state and coordinates of every regular item, including other plates.
  const numbers=parts.map(p=>p.on?p.qty:0);
  next.sheets=next.sheets.map((L,i)=>{
    const base=L.filter(a=>!a.filler);
    const add=target<0||target===i?(additions?.[i]||[]).map(({id,x,y,angle})=>({id,x,y,angle,filler:true})):L.filter(a=>a.filler);
    for(const a of add)a.copy=numbers[a.id]++;
    return base.concat(add);
  });
  relink();
  const verified=decodePlan(next,parts,cfg);
  manualClearRedo();
  historyStack.push({sheet,previousPlan:result});
  if(historyStack.length>60)historyStack.shift();
  result=verified;changed=true;dirtyPlan=false;focus=null;selected=-1;
  if(!automatic)clearSearch();
  if(additions&&!additions[sheet].length)sheet=additions.findIndex(L=>L.length);
  render();
  if(!additions)toast('Füllteile entfernt. Die bestellten Teile bleiben unverändert.');
}
