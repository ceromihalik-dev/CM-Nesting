/* Project-scoped material library, stock, tools and shop settings. */
const kinds=['Multiplex','Sperrholz','MDF','Massivholz','Kunststoff','Metall','Sonstiges'];
const objectives={waste:'Wenig Verschnitt',sheets:'Wenige Platten',remnant:'Großes Reststück',travel:'Kurze Fahrwege',cost:'Geringe Materialkosten'};
const rotations=[360,180,90,45,30,15,10,5,2,1];
function newWork(){
  return {materials:[['Birke',18,42],['Pappel',6,16],['MDF natur',19,21],['Eiche',20,90],['Acrylglas',5,52],['Aluminium',3,65]].map(([name,thickness,rate],i)=>({id:'m'+i,name,kind:kinds[i],thickness,rate})),
    defaultMat:'m0',useBase:true,baseQty:500,zones:[],stocks:[],autoThickness:true,objective:'waste',seconds:6,alternatives:3,
    tools:[{name:'Schaftfräser 6',d:6,feed:2400,pass:4},{name:'Schaftfräser 3',d:3,feed:1400,pass:2},{name:'Schaftfräser 8',d:8,feed:3000,pass:5}],tool:0,tab:5,hourly:65,rapid:5000,showTabs:false,protect:false};
}
let work=newWork(),variants=[],searchInfo='';
const uid=()=>crypto.randomUUID();
const choice=(obj,cur)=>(Array.isArray(obj)?obj:Object.entries(obj)).map(([v,n])=>`<option value="${esc(v)}" ${String(cur)===v?'selected':''}>${esc(n)}</option>`).join('');
const field=(key,label,value,type='number')=>`<label>${esc(label)}<input id="${key}" type="${type}" ${type==='number'?'step="any"':'maxlength="72"'} value="${esc(value)}"></label>`;
const flag=(id,name,on)=>`<label class="toggle">${esc(name)}<input id="${id}" type="checkbox" role="switch" ${on?'checked':''}></label>`;
const choose=(id,name,options,cur)=>`<label>${esc(name)}<select id="${id}">${choice(options,cur)}</select></label>`;
const readNum=k=>$(k).valueAsNumber;
const matLabel=m=>m.kind+' · '+m.name+' · '+fmt(m.thickness,3)+' mm';
// Sort a view, retaining project IDs and the original index for edit/delete.
// Entry pairs also preserve the order of numeric IDs from older projects.
const materialOrder=new Intl.Collator('de-DE',{numeric:true,sensitivity:'accent'});
function sortedMaterials(){
  const {compare}=materialOrder;
  return work.materials.map((m,i)=>({m,i})).sort(({m:a},{m:b})=>
    compare(a.kind,b.kind)||compare(a.name.trim(),b.name.trim())||a.thickness-b.thickness);
}
const matOptions=()=>sortedMaterials().map(({m})=>[m.id,matLabel(m)]);
function materialFor(p,w=work){return w.materials.find(m=>m.id===(p.materialId||w.defaultMat));}
function assignMaterial(p,w=work){
  if(p.materialId||!w.autoThickness||!(p.depth>0))return;
  const src=materialFor({},w),thickness=Math.round(p.depth*1000)/1000;
  if(thickness<=0||thickness>100000)return;
  let m=w.materials.find(m=>m.kind===src.kind&&m.name===src.name&&Math.abs(m.thickness-thickness)<.001);
  if(!m){m={...src,id:uid(),thickness};w.materials.push(m);}
  p.materialId=m.id;
}
function toolDiameter(){return work.tools[work.tool].d;}
function stockList(c=cfg,w=work){
  let base=w.useBase?[{id:'base',materialId:w.defaultMat,w:c.w,h:c.h,qty:w.baseQty,zones:w.zones,location:'Standardplatte'}]:[];
  return [...base,...w.stocks].map(s=>{const m=materialFor(s,w);return {...s,...(s.offcut?{preferRest:inventory098.enabled()&&inventory098.preferred()}:{}),origin:w.machine?.origin||'bl',price:s.price??m.rate*s.w*s.h/1e6,kind:m.kind,material:m.name,thickness:m.thickness};});
}
function sheetInfo(i){return stockList().find(s=>s.id===(result?.stockIds?.[i]||'base'))||{...cfg,location:'',material:'',zones:[],price:0,thickness:0};}
function zoneShapes(s){
  return s.zones.map(z=>G.zone(z,s.w,s.h));
}
function fits(s,x,y,a){const b=sheetInfo(sheet);return G.valid(s,x,y,[...current(),...zoneShapes(b)],{...cfg,w:b.w,h:b.h},a);}
const zoneTypes=['Spannvorrichtung','Ast','Fehlstelle','Spannpratze','Schraube','Sperrfläche'];
function validZone(z,w,h){
  if(!z||!zoneTypes.includes(z.type))return false;
  try{G.zone(z,w,h);return true;}catch{return false;}
}
function checkWork(w,c,checkBase=true){
  if(w.machine!==undefined)checkMachine(w.machine);
  const valid=(n,min=.001,max=1e6)=>Number.isFinite(n)&&n>=min&&n<=max;
  const qty=n=>Number.isInteger(n)&&valid(n,0,500);
  const title=n=>typeof n==='string'&&n.trim().length&&n.length<=100;
  const idOk=n=>typeof n==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(n);
  if(!Array.isArray(w.materials)||!w.materials.length||w.materials.length>1500||new Set(w.materials.map(m=>m.id)).size!==w.materials.length||
    w.materials.some(m=>!idOk(m.id)||!title(m.name)||!kinds.includes(m.kind)||!valid(m.rate,0)||!valid(m.thickness,.001,100000))||!materialFor({},w))throw Error('Material, Stärke oder Quadratmeterpreis prüfen.');
  if(!Array.isArray(w.zones)||!Array.isArray(w.stocks)||w.stocks.length>500||!qty(w.baseQty)||new Set(['base',...w.stocks.map(s=>s.id)]).size!==w.stocks.length+1)throw Error('Bestand prüfen. Je Format sind 0 bis 500 Platten möglich.');
  if(w.zones.length>250||w.zones.some(z=>!validZone(z,100000,100000)))throw Error('Ungültige Sperrfläche auf der Standardplatte.');
  for(let s of [...w.stocks,...(checkBase&&w.useBase?[{...c,id:'base',materialId:w.defaultMat,qty:w.baseQty,zones:w.zones}]:[])]){
    if(!idOk(s.id)||!materialFor(s,w)||!s.materialId||!qty(s.qty)||!valid(s.w,1,1e5)||!valid(s.h,1,1e5)||(s.price!=null&&!valid(s.price,0,1e9)))throw Error('Ungültiges Plattenformat, Material, Preis oder Stückzahl.');
    if(s.offcut!==undefined&&(typeof s.offcut!=='string'||!/^R-[0-9]{6,12}$/.test(s.offcut)||typeof s.reservation!=='string'||!idOk(s.reservation)||s.qty!==1||!s.rest))throw Error('Reststückzuordnung prüfen.');
    if(!Array.isArray(s.zones)||s.zones.length>250||s.zones.some(z=>!validZone(z,s.w,s.h)))throw Error('Sperrflächen müssen innerhalb der Platte liegen und eine gültige Höhe haben.');
  }
  if(!Object.hasOwn(objectives,w.objective)||!valid(w.seconds,.1,3600)||!Number.isInteger(w.alternatives)||!valid(w.alternatives,1,12))throw Error('Suchzeit 0,1 bis 3600 s und 1 bis 12 Varianten angeben.');
  if(!Array.isArray(w.tools)||!Number.isInteger(w.tool)||!w.tools[w.tool]||w.tools.some(t=>!title(t.name)||!valid(t.d)||!valid(t.feed)||!valid(t.pass))||!valid(w.tab)||!valid(w.hourly,0)||!valid(w.rapid))throw Error('Werkzeugmaße und Geschwindigkeiten müssen positiv sein. Stundensatz prüfen.');
}
function changeWork(fn,reset=true){
  try{
    let next=structuredClone(work);fn(next);checkWork(next,cfg);work=next;
    if(reset)changedPlan();else{changed=true;render();}
    return true;
  }catch(e){dialog('Eingaben prüfen',esc(e.message),[['Zurück',()=>{}]]);return false;}
}
function properties(p){
  if(!p)return toast('Zuerst ein Werkstück wählen.');
  dialog('Eigenschaften · '+code(p.id),`<p>${fmt(p.w)} × ${fmt(p.h)} mm · ${p.rings.length-1} Ausschnitte${p.depth?' · STEP-Tiefe '+fmt(p.depth,3)+' mm':''}</p>
   ${field('rename','Bezeichnung',p.name,'text')}
   ${choose('partMat','Material und Stärke',[['','Wie Standardplatte'],...matOptions()],p.materialId||'')}
   <div class="grid2">${field('partQty','Stückzahl',p.qty)}${choose('partRotation','Drehschritt',{'0':'Wie Projekt',...Object.fromEntries(rotations.map(n=>[n,n===360?'Gesperrt':n+'°']))},p.step||0)}</div>
   ${flag('sameFile','Material für alle Teile dieser Datei',false)}<p class="muted">Bei gerichteter Maserung 180° oder gesperrt wählen. Abweichende STEP-Tiefen vor dem Zuschnitt prüfen.</p>`,[['Abbrechen'],['Übernehmen',()=>{
    const qty=readNum('partQty'),mat=$('partMat').value,st=+$('partRotation').value;
    if(!Number.isInteger(qty)||qty<1||qty>groups099.max)return toast('Bitte 1 bis 5.000 Stück angeben.');
    const reset=qty!==p.qty||mat!==(p.materialId||'')||st!==(p.step||0)||$('sameFile').checked;
    Object.assign(p,{name:$('rename').value.trim()||p.name,qty,materialId:mat,step:st});
    if($('sameFile').checked)files[p.fi].items.forEach(q=>q.materialId=mat);
    changed=true;if(reset)changedPlan();else render();
  },'primary']]);
}
function materialsDialog(){
  dialog('Materialbibliothek',`<p class="muted">Preise in €/m² sind Beispielwerte. Die STEP-Tiefe ist ein Vorschlag für die Stärke. Bitte Werkstoff und Preis zuordnen.</p>
   ${sortedMaterials().map(({m,i},n,list)=>
     (m.kind!==list[n-1]?.m.kind?`<h3 class="materialGroup">${esc(m.kind)}</h3>`:'')+
     `<button class="lineItem" data-mat="${i}"><span>${esc(m.name)} · ${fmt(m.thickness,3)} mm${m.id===work.defaultMat?' · Standard':''}</span><b>${fmt(m.rate)} €</b>${icon('edit')}</button>`).join('')}
   ${flag('autoThick','Stärke bei STEP-Import übernehmen',work.autoThickness)}
   ${flag('useAll','Standardmaterial allen Teilen zuweisen',false)}`,
   [['Neu',()=>editMaterial(-1)],['Schließen'],['Übernehmen',()=>{
    work.autoThickness=$('autoThick').checked;changed=true;
    if($('useAll').checked){parts.forEach(p=>p.materialId='');changedPlan();}else render();
   },'primary']]);
  document.querySelectorAll('[data-mat]').forEach(b=>b.onclick=()=>editMaterial(+b.dataset.mat));
}
function editMaterial(i){
  const m=work.materials[i]||{id:uid(),name:'',kind:kinds[0],thickness:18,rate:0};
  const used=work.defaultMat===m.id||work.stocks.some(s=>s.materialId===m.id)||parts.some(p=>p.materialId===m.id);
  dialog('Werkstoff',field('mName','Bezeichnung',m.name,'text')+choose('kind','Gruppe',[...kinds].sort(materialOrder.compare).map(k=>[k,k]),m.kind)+
    `<div class="grid2">${field('thick','Stärke in mm',m.thickness)}${field('rate','Preis in €/m²',m.rate)}</div>`+flag('isBase','Als Standard verwenden',m.id===work.defaultMat),
    [['Zurück',materialsDialog],...(!used&&i>=0?[['Löschen',()=>{work.materials.splice(i,1);changed=true;render();materialsDialog();}]]:[]),['Speichern',()=>{
     if(changeWork(w=>{w.materials[i<0?w.materials.length:i]={id:m.id,name:$('mName').value.trim(),kind:$('kind').value,thickness:readNum('thick'),rate:readNum('rate')};
     const revised=w.materials[i];
     if(w.stocks.some(s=>s.offcut&&s.materialId===m.id)&&['name','kind','thickness'].some(k=>m[k]!==revised[k]))throw Error('Zuerst das reservierte Reststück freigeben.');
     if($('isBase').checked)w.defaultMat=m.id;}))materialsDialog();
    },'primary']]);
}
function stockDialog(){
  const row=(s,i)=>`<button class="lineItem" data-stock="${i}"><span>${s.qty} × ${fmt(s.w)} × ${fmt(s.h)} mm · ${esc(s.location)}<small>${esc(matLabel(materialFor(s)))} · ${s.zones.length} Sperrflächen</small></span>${icon('edit')}</button>`;
  dialog('Platten und Reststücke',`<p>Der Bestand gilt für dieses Projekt. Die Planung reserviert die benötigten Platten. Mengen werden beim Neuberechnen nicht abgezogen.</p>
    ${inventory098.enabled()?'<button id="manageOffcuts">'+icon('library')+'Reststückverwaltung</button>':''}
    ${row({qty:work.useBase?work.baseQty:0,w:cfg.w,h:cfg.h,location:'Standard',zones:work.zones},-1)}
    ${work.stocks.map(row).join('')}
    <p class="muted">Unter „Standard“ kannst du die Hauptplatte sperren, ihre Menge begrenzen oder Sperrflächen eintragen. Je Format sind bis zu 500 Platten möglich.</p>`,
    [['Vorlage',inventoryDialog],['Format hinzufügen',()=>editStock(work.stocks.length)],['Reststück',()=>editStock(work.stocks.length,true)],['Fertig',null,'primary']]);
  if($('manageOffcuts'))$('manageOffcuts').onclick=inventory098.open;
  document.querySelectorAll('[data-stock]').forEach(b=>b.onclick=()=>editStock(+b.dataset.stock));
}
function editStock(i,rest=false,seed=null){
  const base=i===-1,s=base?{w:cfg.w,h:cfg.h,materialId:work.defaultMat,qty:work.baseQty,zones:work.zones}:work.stocks[i]||seed||{id:uid(),materialId:work.defaultMat,w:cfg.w,h:cfg.h,qty:1,location:'',zones:[],rest,price:rest?0:null};
  if(s.offcut)return inventory098.enabled()?inventory098.open():inventory098.removeLocal(s);
  const zones=structuredClone(s.zones);
  dialog(base?'Standardplatte':s.rest?'Reststück':'Plattenformat',
   choose('sMaterial','Material',matOptions(),s.materialId)+(base?flag('baseOn','Standardformat verwenden',work.useBase):`<div class="grid2">${field('sW','Breite in mm',s.w)}${field('sH','Höhe in mm',s.h)}</div>${field('sLocation','Lagerort',s.location,'text')}`)+
   `<div class="grid2">${field('sQty','Bestand',s.qty)}${base?'':field('sPrice','€/Stück · leer für m²-Preis',s.price??'')}</div><h3>Sperrflächen</h3>`+zoneEditorBody(),
   [['Zurück',stockDialog],...(!base&&work.stocks[i]?[['Entfernen',()=>{work.stocks.splice(i,1);changedPlan();stockDialog();}]]:[]),
   ['Übernehmen',()=>{
     if(changeWork(w=>{
       if(base){w.useBase=$('baseOn').checked;w.baseQty=readNum('sQty');w.defaultMat=$('sMaterial').value;w.zones=zones;}
       else w.stocks[i]={...s,materialId:$('sMaterial').value,w:readNum('sW'),h:readNum('sH'),qty:readNum('sQty'),location:$('sLocation').value.trim(),zones,price:$('sPrice').value===''?null:readNum('sPrice')};
     }))stockDialog();
   },'primary']]);
  const update=mountZoneEditor(()=>({...s,zones,materialId:$('sMaterial').value,qty:readNum('sQty'),
    w:base?s.w:readNum('sW'),h:base?s.h:readNum('sH'),id:base?'base':s.id}));
  for(const key of ['sW','sH','sQty'])if($(key))$(key).oninput=()=>update();
}

/* Optional templates for the next job, kept apart from the current project's bill. */
function inventoryDialog(){
  if(work.stocks.some(s=>s.offcut))return dialog('Lager für Folgeprojekte','Reservierte Reste gehören nur zu diesem Projekt. Bitte zuerst die Verweise im Lager entfernen oder die Reservierungen freigeben.',[['Zurück',stockDialog]]);
  const profile=localRead('catalog',null);
  const leftovers=(result?.remnants||[]).flatMap((r,i)=>r.w>=1&&r.h>=1?[{...r,i}]:[]);
  dialog('Lager für Folgeprojekte',`<p>Speichere Material, Werkzeuge, Standardformat und Lager als lokale Vorlage. Ein neues, leeres Projekt lädt diese Vorlage automatisch. Geöffnete Projekte behalten ihre eigenen Daten.</p>
    ${profile?'<p>Gespeichert am '+esc(new Date(profile.saved).toLocaleString('de-DE'))+'</p>':''}
    ${result?.sheets?.length?flag('deduct','Geplante Platten vom Vorlagenbestand abziehen',false):''}
    ${leftovers.length?'<h3>Rechteckige Reststücke vormerken</h3><p class="muted">Nur nach tatsächlichem Zuschnitt auswählen. Nutzfläche und Maße am Reststück prüfen. Die Software rundet die Maße ab und zieht die verbrauchten Platten in der Vorlage ab.</p>'+leftovers.map(r=>flag('rem'+r.i,'Platte '+(r.i+1)+' · '+Math.floor(r.w)+' × '+Math.floor(r.h)+' mm',false)).join(''):''}
    <p class="muted">Als Standard eingestellte 500 Platten sind ein Planungsbudget. Beim Speichern wird eine bestehende lokale Vorlage ersetzt.</p>`,
    [['Zurück',stockDialog],...(profile?[['Vorlage löschen',()=>{localWrite('catalog',null);toast('Lokale Vorlage entfernt.');}]]:[]),['Vorlage speichern',()=>{
      try{
        const model=structuredClone(work),rests=leftovers.filter(r=>$('rem'+r.i).checked);
        if($('deduct')?.checked||rests.length)for(const id of result.stockIds){
          if(id==='base')model.baseQty--;
          else model.stocks.find(s=>s.id===id).qty--;
        }
        for(const r of rests)model.stocks.push({id:uid(),w:Math.floor(r.w),h:Math.floor(r.h),materialId:sheetInfo(r.i).materialId,qty:1,rest:true,price:0,location:'Rest · Platte '+(r.i+1),zones:[]});
        checkWork(model,cfg);
        localStorage.setItem('cm9-catalog',JSON.stringify({model,cfg,saved:Date.now()}));
        toast('Vorlage gespeichert. Sie gilt ab dem nächsten leeren Projekt.');
      }catch(e){dialog('Vorlage nicht gespeichert',esc(e.message));}
    },'primary']]);
}
function fromCatalog(){
  const data=localRead('catalog',null);
  if(data)try{
    if(cfgError(data.cfg))throw Error();
    checkWork(data.model,data.cfg);work=data.model;cfg=data.cfg;
  }catch{toast('Die gespeicherte Vorlage ist ungültig. Standardwerte geladen.');}
}

