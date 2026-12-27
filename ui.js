'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>Number(n).toLocaleString(document.documentElement.lang||'de',{maximumFractionDigits:d});
const icons={
  zone:'M3 4h18v16H3zM3 11l7-7M3 18 17 4M8 20 21 7M15 20l6-6',
  inspect:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10l2 2 4-4',
  external:'M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5',
  heart:'M12 21 3.8 12.8C-1 7.8 5.5.2 11 5.5l1 1 1-1C18.5.2 25 7.8 20.2 12.8Z',
  import:'M12 16V3m-5 5 5-5 5 5M3 14v5q0 2 2 2h14q2 0 2-2v-5',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5.5 5.5',
  sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4.3 4.3l1.5 1.5m12.4 12.4 1.5 1.5M4.3 19.7l1.5-1.5M18.2 5.8l1.5-1.5',
  moon:'M21 14A9 9 0 1 1 10 3a8 8 0 0 0 11 11Z',
  wood:'M2 5h20v14H2zM2 10q5-4 10-1t10-1M2 15c7-8 9 7 20-2M7 15l1 .2',
  colors:'M12 3a9 9 0 1 0 0 18c5 0-5-7 5-7 7 0 4-11-5-11ZM7 11h.2M12 7h.2M17 10h.2M7 15h.2',
  expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  shrink:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
  surface:'M3 5h18v14H3zm0 10L13 5M3 10l5-5m-1 14L21 5M12 19l9-9m-4 9 4-4',
  box:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  target:'M12 1v4m0 14v4M1 12h4m14 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M11 12h2',
  inset:'M3 3h18v18H3zM8 8h8v8H8z',
  done:'M20 12v8H4V4h11M8 11l4 4 9-10',
  mouse:'M5 8a7 7 0 1 1 14 0v8a7 7 0 0 1-14 0zM12 5v4',
  chevron:'M6 9l6 6 6-6',

  add:'M12 5v14M5 12h14',minus:'M5 12h14',x:'M5 5l14 14M19 5L5 19',
  edit:'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',new:'M14 2H5v20h14V7l-5-5v5h5M8 14h8m-4-4v8',
  folder:'M3 19V5h7l3 3h7v3M3 19l3-8h16l-3 8z',
  save:'M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-1.6 1-2 1.5-2 3M12 17v.1',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  layout:'M3 4h18v16H3zM12 4v16m0-7h9',lasso:'M6 17c-8-4-3-14 6-14 13 0 13 14 0 15M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M8 20c1 3 7 3 8-2',
  tag:'M3 3h9l9 9-9 9-9-9zM8 8h.1M7 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  ruler:'M2 16L16 2l6 6L8 22zM6 12l3 3m0-6 2 2m1-5 3 3',library:'M3 4h4v16H3zM10 4h3v16h-3zM16 5l3-1 3 15-3 1z',
  undo:'M9 5l-6 6 6 6M3 11h11a6 6 0 0 1 6 6v2',
  fit:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 9h6v6H9z',
  margin:'M2 3h20v18H2zM7 8h10v8H7z',gaps:'M6 4H2v16h4M18 4h4v16h-4M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3',
  swap:'M3 7h17l-4-4M21 17H4l4 4',nest:'M3 3h11v10H3zM18 3h3v10h-3zM3 17h7v4H3zM14 17h7v4h-7z',
  layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  sliders:'M3 7h4m4 0h10M3 17h11m4 0h3M7 4h4v6H7zM14 14h4v6h-4z',
  file:'M14 2H5v20h14V7l-5-5v5h5M8 17l3-5 5 5z',
  arrow:'M4 12h15m-5-5 5 5-5 5',pointer:'M4 3l5 17 3-7 8-3zM12 13l7 7',
  pan:'M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8c0 8-10 8-13 3l-4-7q1-3 3-1l2 2',
  rotate:'M20 3v6h-6M20 9a8.5 8.5 0 1 0 0 7',warn:'M12 3L1 21h22zM12 9v5m0 3v.2',
  check:'M4 12l6 6L20 6',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  auto:'M3 18L15 6l3 3L6 21zM12 9l3 3M6 3v5M3.5 5.5h5M19 14v6m-3-3h6'
};
const icon=(name)=>`<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]||''}"/></svg>`;
document.querySelectorAll('i[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));
const G=makeGeometry();
const defaults={w:1200,h:800,gap:8,margin:12,step:90,holes:true,multi:true,thorough:true};
const palette=[['#a7c7eb','#306394'],['#8ad6c9','#08776e'],['#f5c27b','#9c570d'],['#bcb7e5','#5c549b'],['#ffa98d','#a5422c'],['#e3b2d8','#864579'],['#a5cf94','#376922'],['#87c6db','#195e79']];
const stage=$('stage'),modal=$('modal'),code=i=>String(i+1).padStart(2,'0');
let wood=true,expanded=false;
let files=[],parts=[],cfg={...defaults},result=null,sheet=0,file=0,mode='plan',tool='pick',labels=true,selected=-1,focus=null,historyStack=[],demo=false,changed=false;
let zoom=1,panX=0,panY=0,view={scale:1,x:0,y:0},gesture=null,worker=null,toastID,dirtyPlan=false;
const count=()=>parts.reduce((n,p)=>n+(p.on?p.qty:0),0);
const current=()=>result?.sheets[sheet]||[];
const active=p=>p.on&&p.qty>0;
const configKeys=Object.keys(defaults);
function toast(msg,delay=3300){$('toast').hidden=false;$('toast').textContent=msg;clearTimeout(toastID);toastID=setTimeout(()=>$('toast').hidden=true,delay);}
function dialog(title,body,buttons=[]){
  $('modalTitle').textContent=title;$('modalBody').innerHTML=body;
  $('modalButtons').replaceChildren();
  for(const [caption,action,style=''] of buttons){
    const btn=document.createElement('button');btn.className=style;btn.textContent=caption;
    btn.onclick=()=>{modal.close();action?.();};$('modalButtons').appendChild(btn);
  }
  modal.showModal();$('modalBody').scrollTop=0;
}
function confirmAction(title,text,label,action){dialog(title,`<p>${esc(text)}</p>`,[['Abbrechen'],[label,action,'primary']]);}
$('close').onclick=()=>modal.close();
function showPane(pane){
  $('body').className=pane==='main'?'':pane;
  document.querySelectorAll('[data-pane]').forEach(el=>el.classList.toggle('on',el.dataset.pane===pane));
  requestAnimationFrame(draw);
}
document.querySelectorAll('[data-pane]').forEach(b=>b.onclick=()=>showPane(b.dataset.pane));
function resetView(){zoom=1;panX=panY=0;gesture=null;}
function setMode(m){mode=m;focus=null;tool='pick';resetView();render();}
function changedPlan(keepList=false){
  clearSearch();changed=true;result=null;historyStack=[];focus=null;sheet=0;dirtyPlan=true;
  render(keepList);
}
function updateFormat(){
  const fmtKey=cfg.w+'x'+cfg.h;
  units.hint();
  $('format').value=[...$('format').options].some(o=>o.value===fmtKey)?fmtKey:'custom';
}
function setControls(){
  for(const key of configKeys){
    if(units.isField(key))units.put(key,cfg[key]);
    else if(typeof defaults[key]==='boolean')$(key).checked=cfg[key];
    else $(key).value=cfg[key];
  }
  updateFormat();
}
function cfgError(c,w=null){
  if(![c.w,c.h,c.margin,c.gap,c.step].every(Number.isFinite)||c.w<1||c.h<1||c.w>100000||c.h>100000)return 'Breite und Höhe müssen zwischen 1 und 100.000 mm liegen.';
  if(c.margin<0||2*c.margin>=Math.min(c.w,c.h))return 'Bitte den Rand verkleinern. Die Nutzfläche muss positiv sein.';
  if(c.gap<.01||c.gap>100000)return 'Teileabstand von 0,01 bis 100.000 mm eingeben.';
  if(!rotations.includes(c.step))return 'Ungültige Drehung.';
  if(!['holes','multi','thorough'].every(k=>typeof c[k]==='boolean'))return 'Ungültige Einstellungen.';
  if(w?.useBase&&w.zones.some(z=>!validZone(z,c.w,c.h)))return 'Sperrfläche außerhalb der Platte. Größe oder Position unter „Sperrflächen“ anpassen.';
  return '';
}
function validateSettings(){
  $('surface').textContent=cfgError(cfg)?'–':fmt(cfg.w*cfg.h/1e6,4)+' m²';
  const issue=cfgError(cfg,work)||(count()>groups099.max?'Bitte höchstens 5.000 Teile auswählen.':'');
  $('invalid').textContent=issue;
  $('run').disabled=!!issue||!count();$('save').disabled=!!issue||!files.length;
  return !issue;
}
function readSettings(){
  for(const k of configKeys){
    if(units.isField(k))cfg[k]=units.read(k);
    else cfg[k]=typeof defaults[k]==='boolean'?$(k).checked:Number($(k).value);
  }
  if(mode==='plan')resetView();
  updateFormat();changedPlan();
}
for(let k of configKeys)$(k).addEventListener('input',readSettings);
$('swap').onclick=()=>{units.put('w',cfg.h);units.put('h',cfg.w);readSettings();};
$('format').onchange=()=>{
  if($('format').value==='custom'){$('w').select();return;}
  const [w,h]=$('format').value.split('x').map(Number);
  units.put('w',w);units.put('h',h);readSettings();
};
$('title').oninput=()=>{changed=true;updateTitle();renderTabs();};
function updateTitle(){
  $('title').style.width=Math.max(55,Math.min(290,$('title').value.length*6.65+14))+'px';
  document.title=($('title').value.trim()||'Neues Projekt')+' · CM Nesting';
}
function makeFile(data,decoded=null,backRaw=null){
  const name=String(data.name).slice(0,200),ext=name.split('.').pop().toLowerCase();
  if(!supported.includes(ext))throw Error('Bitte eine DWG-, DXF-, STEP-, STP- oder SVG-Datei wählen.');
  if(!decoded&&(typeof data.text!=='string'||data.text.length>limits.file||isBinaryCAD(data)))throw Error('Datei fehlt oder ist größer als 25 MB.');
  const unit=data.unit||'auto',tol=data.tol??.02;
  if(!['auto','mm','cm','m','in'].includes(unit)||![.001,.02,.1,.5].includes(tol))throw Error('Unbekannte Einheit oder Toleranz.');
  const raw=decoded||(ext==='svg'?readSVG:readDXF)(data.text,unit);
  const input=data.import099&&!data.edited?import099.marked(raw,data.import099.map):raw;
  if(!input.paths.length)throw Error(input.warnings.join(' ')||'Keine 2D-Kontur gefunden.');
  let layers=[...new Set(input.paths.map(p=>p.layer))];
  const excluded=Array.isArray(data.excluded)?data.excluded.filter(x=>layers.includes(x)):[];
  let paths=input.paths.filter(q=>!excluded.includes(q.layer));
  if(!paths.length)throw Error('Mindestens eine Ebene muss ausgewählt bleiben.');
  if(paths.some(p=>!Array.isArray(p.points)||p.points.length<2||p.points.some(([x,y])=>!Number.isFinite(x+y)||Math.abs(x)>1e8||Math.abs(y)>1e8)))throw Error('Koordinaten außerhalb des Arbeitsbereichs.');
  const detected=G.detect(paths.filter(q=>!q.operation||q.operation==="cut"||q.operation==="drill"),tol,data.ignoreFrame===true);
  const items=detected.parts.map((p,i)=>{
    const stored=data.items?.[i],layer=p.layer&&p.layer!=='0'?p.layer:'Teil '+code(i);
    const qty=stored?.qty??1;
    if(!Number.isInteger(qty)||qty<1||qty>groups099.max)throw Error('Ungültige Stückzahl.');
    const meta=input.details?.find(x=>x.layer===p.layer);
    const title=meta&&input.details.length===1&&/^Körper [0-9]+$/.test(layer)?name.replace(/\.[^.]+$/,''):layer;
    return {...p,...(typeof readFillRule==="function"?readFillRule(stored?.fillRule):{}),materialId:stored?.materialId||"",step:stored?.step||0,depth:meta?.depth,plane:meta?.plane,originalName:String(title).slice(0,72),on:stored?.on!==false,qty,name:String(stored?.name||title).slice(0,72),file:name};
  });
  const warnings=[...input.warnings,...detected.warnings];
  attachOperations(items,paths,warnings,!!data.import099);
  Exports.trackCurves?.(items,paths);
  if(!items.length)warnings.push('Keine geschlossenen Werkstücke erkannt.');
  let bb={l:Infinity,t:Infinity,r:-Infinity,b:-Infinity};
  for(let path of paths)for(let [x,y] of path.points){bb.l=Math.min(bb.l,x);bb.r=Math.max(bb.r,x);bb.t=Math.min(bb.t,y);bb.b=Math.max(bb.b,y);}
  bb.w=Math.max(.1,bb.r-bb.l);bb.h=Math.max(.1,bb.b-bb.t);
  const f={import099:data.import099,drawingPaths:input.paths,edited:data.edited,faces:data.faces,visible:data.visible,details:input.details,name,text:data.text,bytes:data.bytes,axis:data.axis,info:data.info,version:data.version,unit,tol,excluded,items,bb,open:detected.open,layers,warnings,sourceUnit:input.unit,hasFrame:detected.hasFrame,ignoreFrame:data.ignoreFrame===true};
  if(data.import099)import099.connectBack(f,data.import099.back,backRaw);
  return f;
}
function indexParts(){
  parts=files.flatMap((f,fi)=>f.items.map(p=>{p.fi=fi;return p;}));
  parts.forEach((p,i)=>{assignMaterial(p);p.id=i;p.color=palette[i%palette.length];});
  file=Math.max(0,Math.min(files.length-1,file));selected=-1;
  if($('filter'))$('filter').value='';
}
function warnings(){
  return files.map((f,i)=>f.warnings.length?`<h3>${esc(f.name)}</h3><ul>${f.warnings.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'').join('');
}
function showWarnings(){dialog('Import prüfen',warnings(),[['Verstanden',null,'primary']]);}
function settingsFile(i){
  const f=files[i];
  if(f.edited)return dialog('Bearbeitete Zeichnung','Die Originaldatei bleibt bei der Bearbeitung erhalten. Beim Zurücksetzen gehen 2D-Änderungen an dieser Datei verloren.',[['Abbrechen'],...(f.bytes||f.text?[['Original herstellen',()=>rereadDrawing(i,{axis:f.axis,unit:f.unit,tol:f.tol})]]:[]),['Editor öffnen',()=>openEditor(i),'primary']]);
  const opts=(obj,cur)=>Object.entries(obj).map(([v,n])=>`<option value="${v}" ${String(cur)===v?'selected':''}>${n}</option>`).join('');
  const step=isStep(f);
  const info=[f.version,f.info].filter(Boolean).join(' · ');
  dialog('Importeinstellungen',`<p><strong>${esc(f.name)}</strong></p>
    ${info?`<p class="muted">${esc(info)}</p>`:''}
    ${step?`<label>Ansicht für den Zuschnitt<select id="inputAxis">${axisOptions(f.axis)}</select></label>
       <p class="muted">Die Projektion zeigt den Umriss und durchgehende Öffnungen. Maße in mm. Kontrolliere die Ansicht und die Materialstärke vor dem Zuschnitt.</p>`:
    `<p class="muted">Erkannte Einheit · ${esc(f.sourceUnit)}. Kontrolliere die Werkstückmaße vor dem Zuschnitt.</p>
    <label>Zeichnungseinheit<select id="inputUnit">${opts({auto:'Automatisch',mm:'Millimeter',cm:'Zentimeter',m:'Meter',in:'Zoll'},f.unit)}</select></label>`}
    ${!step?`<label>Endpunkte verbinden bis<select id="tol">${opts({'.001':'0,001 mm','.02':'0,02 mm','.1':'0,1 mm','.5':'0,5 mm'},f.tol.toString().replace(/^0/,''))}</select></label>`:''}
    ${f.hasFrame&&!step?`<label class="choice"><input type="checkbox" id="ignoreFrame" ${f.ignoreFrame?'checked':''}><span><strong>Äußersten Rahmen ignorieren</strong><small>Nur wählen, wenn die äußerste Linie ein Zeichnungsrahmen ist.</small></span></label>`:''}
    <h3>${step?'Bauteile übernehmen':'Ebenen übernehmen'}</h3>
    ${f.layers.map((l,k)=>`<label class="choice"><input class="incl" type="checkbox" value="${k}" ${f.excluded.includes(l)?'':'checked'}>${esc(l)}</label>`).join('')}
    <p class="muted">Erneutes Einlesen setzt Auswahl, Namen und Stückzahlen dieser Datei zurück.</p>`,[['Abbrechen'],['Neu einlesen',()=>{
      rereadDrawing(i,{unit:$('inputUnit')?.value||'auto',axis:$('inputAxis')?.value||'auto',tol:+($('tol')?.value||f.tol),ignoreFrame:!!$('ignoreFrame')?.checked,excluded:[...document.querySelectorAll('.incl:not(:checked)')].map(e=>f.layers[+e.value])});
    },'primary']]);
}
function selectFile(i){file=i;selected=-1;setMode('source');showPane('main');}
function removeFile(i){
  confirmAction('Datei entfernen?',files[i].name+' und alle zugehörigen Teile aus diesem Projekt entfernen?','Entfernen',()=>{
    files.splice(i,1);indexParts();file=Math.min(file,Math.max(0,files.length-1));resetView();changedPlan();
  });
}
function editName(p){
  dialog('Werkstück umbenennen',`<label>Bezeichnung<input id="rename" maxlength="72" value="${esc(p.name)}"></label>`,[['Abbrechen'],['Übernehmen',()=>{p.name=$('rename').value.trim()||p.name;changed=true;render();},'primary']]);
  $('rename').select();
}
function togglePart(p,val){
  p.on=val;selected=p.id;if(file!==p.fi)resetView();file=p.fi;changedPlan();
}
function setQty(p,n){
  if(!Number.isInteger(n)||n<1||n>groups099.max){toast('Bitte 1 bis 5.000 Stück angeben.');renderList();return;}
  p.qty=n;p.on=true;selected=p.id;changedPlan();
}
function renderList(keepList=false){
  const scroll=$('files').scrollTop;
  const n=count(),act=parts.filter(active).length;
  $('partCount').textContent=n+(n===1?' Teil':' Teile');
  $('selectionText').textContent=act+' von '+parts.length+' gewählt';
  $('all').disabled=!parts.length;$('none').disabled=!parts.length;
  if(keepList)return;
  $('files').innerHTML=files.length?files.map((f,i)=>`<div class="fileGroup" data-group="${i}"><div class="fileRow ${mode==='source'&&file===i?'currentFile':''}">
    <button class="fileName" data-file="${i}" title="${esc(f.name)} in der CAD-Auswahl öffnen"><span class="ext ext-${cadExtension(f.name)}">${esc(cadExtension(f.name).toUpperCase())}</span><span class="ellipsis">${esc(f.name)}</span>${f.import099?.back?'<span class="ixLinked" translate="no" title="'+esc(f.import099.back.name)+'">↩</span>':''}</button>
    <button class="icon" data-settings="${i}" title="Importeinstellungen und Projektion" aria-label="Importeinstellungen">${icon('sliders')}</button>
    <button class="icon" data-remove="${i}" title="Datei entfernen" aria-label="Datei entfernen">${icon('x')}</button></div>
    ${f.items.map(p=>`<div class="partRow ${p.on?'':'off'} ${selected===p.id?'selected':''}" data-row="${p.id}" title="Teil ${code(p.id)} · ${esc(p.name)} · ${units.size(p.w,p.h)}${p.plane?` · ${esc(p.plane)} · Projektionstiefe ${units.length(p.depth)}`:''}">
      <input type="checkbox" data-enable="${p.id}" aria-label="${esc(p.name)} auswählen" ${p.on?'checked':''}>
      <svg class="thumb" viewBox="${-p.w*.07} ${-p.h*.07} ${p.w*1.14} ${p.h*1.14}"><path fill-rule="evenodd" d="${pathD(p.rings)}" fill="${p.color[0]}" stroke="${p.color[1]}" stroke-width=".85" vector-effect="non-scaling-stroke"/></svg>
      <div class="pname"><b class="ellipsis" data-rename="${p.id}" title="Eigenschaften und Material bearbeiten"><span class="pcode">${code(p.id)} </span>${esc(p.name)}</b><small title="${esc(matLabel(materialFor(p)))}">${units.size(p.w,p.h,1,p.plane?p.depth:null)}</small></div>
      <div class="qty"><button data-dec="${p.id}" title="Ein Stück weniger" ${p.qty===1?'disabled':''}>−</button><input data-count="${p.id}" min="1" max="${groups099.max}" type="number" aria-label="Anzahl ${esc(p.name)}" value="${p.qty}"><button data-inc="${p.id}" title="Ein Stück mehr">+</button></div>
    </div>`).join('')}</div>`).join(''):'<p class="muted" style="padding:16px 21px">Hier erscheinen deine Werkstücke mit Maßen und Stückzahlen.</p>';
  filterParts();$('files').scrollTop=scroll;
  const issues=files.reduce((s,f)=>s+f.warnings.length,0);
  $('issues').innerHTML=issues?`<button>${icon('warn')}${issues} Importhinweis${issues===1?'':'e'} ansehen</button>`:'';
}
$('files').onclick=e=>{
  const el=e.target.closest('button,input,[data-rename],.partRow');if(!el)return;
  const d=el.dataset;
  if('file'in d)selectFile(+d.file);
  if('settings'in d)settingsFile(+d.settings);
  if('remove'in d)removeFile(+d.remove);
  if('enable'in d)togglePart(parts[d.enable],el.checked);
  if('rename'in d)properties(parts[d.rename]);
  if('dec'in d)setQty(parts[d.dec],parts[d.dec].qty-1);
  if('inc'in d)setQty(parts[d.inc],parts[d.inc].qty+1);
  if('row'in d){
    const p=parts[d.row];selected=p.id;
    if(mode==='source'||!result||!p.on){mode='source';tool='pick';file=p.fi;focus=null;}
    else{
      const k=result.sheets.findIndex(L=>L.some(a=>a.id===p.id));
      if(k>=0){sheet=k;focus=current().find(a=>a.id===p.id);}
      else{focus=null;file=p.fi;mode='source';tool='pick';}
    }
    resetView();render();showPane('main');
  }
};
$('files').oninput=e=>{
  const id=e.target.dataset.count;if(id===undefined)return;
  const p=parts[id],n=+e.target.value,row=e.target.closest('.partRow');
  if(!Number.isInteger(n)||n<1||n>groups099.max)return;
  p.qty=n;p.on=true;
  row.classList.remove('off');row.querySelector('[data-enable]').checked=true;
  row.querySelector('[data-dec]').disabled=n===1;changedPlan(true);
};
$('files').addEventListener('focusout',e=>{
  const id=e.target.dataset.count;
  if(id===undefined||!parts[id])return;
  if(+e.target.value!==parts[id].qty)toast('Bitte 1 bis 5.000 Stück angeben. Die letzte gültige Menge bleibt erhalten.');
  e.target.value=parts[id].qty;
});
$('issues').onclick=showWarnings;
function selectAll(on){parts.forEach(p=>p.on=on);selected=-1;changedPlan();}
$('all').onclick=()=>selectAll(true);$('none').onclick=()=>selectAll(false);
