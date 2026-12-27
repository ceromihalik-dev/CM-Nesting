/* CM Nesting 0.2 | Load the original CAD bytes in an isolated offline worker.
   A .cmnest project keeps the source, so changing projection never works from
   an already flattened drawing. */
const cadExtension=name=>String(name).split('.').pop().toLowerCase();
const supported=['dwg','dxf','step','stp','svg'];
const isStep=f=>/\.(stp|step)$/i.test(f.name);
const isBinaryCAD=f=>/\.(stp|step|dwg)$/i.test(f.name);
const limits={count:100,file:25000000,total:65000000,project:145000000};
const axisNames={auto:'Automatisch',xy:'XY · Oben',xz:'XZ · Vorn',yz:'YZ · Seite'};
let batch=null;
function sizeOf(f){return (f.import099?new TextEncoder().encode(JSON.stringify(f.import099)).length:0)+(f.bytes?.byteLength??new TextEncoder().encode(f.text).length)+(f.edited?new TextEncoder().encode(JSON.stringify(f.edited)).length:0);}
function toBase64(bytes){
  let out='';
  for(let i=0;i<bytes.length;i+=24576)out+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
  return out;
}
function fromBase64(s){
  if(typeof s!=='string'||s.length>Math.ceil(limits.file/3)*4)throw Error('Ungültige Quelldaten oder mehr als 25 MB.');
  const raw=atob(s),arr=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);
  return arr;
}
function validateSource(bytes,step){
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>limits.file)throw Error('CAD-Datei fehlt, ist leer oder überschreitet 25 MB.');
  const signature=new TextDecoder().decode(bytes.subarray(0,512));
  if(step){
    if(!/^\s*(?:\/\*[\s\S]*?\*\/\s*)*ISO-10303-21\s*;/i.test(signature))throw Error('Die STEP-Kennung fehlt. Bitte eine unkomprimierte STEP-Datei im Format ISO 10303-21 laden.');
  }else if(!/^AC\d{4}/.test(signature))throw Error('Keine gültige binäre DWG-Datei. Bitte das Ausgangsformat prüfen.');
}
function checkBatch(job){
  if(job.aborted||batch!==job)throw new DOMException('Abgebrochen','AbortError');
}
function startBatch(label){
  if(worker||batch)throw Error('Bitte die aktuelle Berechnung abschließen.');
  batch={aborted:false,cancel:null};
  $('workspace').inert=true;$('body').inert=true;document.querySelector('header').inert=true;
  $('busyText').textContent=label;$('progress').removeAttribute('value');
  $('busy').hidden=false;
  return batch;
}
function finishBatch(job){
  if(batch!==job)return;
  batch=null;$('busy').hidden=true;$('workspace').inert=false;$('body').inert=false;document.querySelector('header').inert=false;
  $('busyText').textContent='Schnittplan wird berechnet';
}
function stopBatch(){
  if(!batch)return;
  const job=batch;job.aborted=true;job.cancel?.();finishBatch(job);
  toast('Import abgebrochen. Das Projekt ist unverändert.');
}
function runCAD(job,bytes,step,axis,opts={}){
  checkBatch(job);
  validateSource(bytes,step);
  if(!Object.hasOwn(axisNames,axis))throw Error('Unbekannte Projektion.');
  const kind=step?'step':'dwg';
  const module=$('worker-'+kind).textContent;
  if(!module.trim())throw Error('Importmodul fehlt.');
  const handle=`
  self.onmessage=async e=>{
    try{
      const data=await ${step?'importStep':'importDwg'}(e.data.bytes,e.data.axis,e.data.opts);
      self.postMessage({done:true,data});
    }catch(err){
      self.postMessage({done:false,err:String(err?.message||err).slice(0,500)});
    }
  };`;
  const url=URL.createObjectURL(new Blob([module,'\n',handle],{type:'text/javascript'}));
  return new Promise((resolve,reject)=>{
    let w,timeout,done=false;
    const end=(error,result)=>{
      if(done)return;
      done=true;clearTimeout(timeout);w?.terminate();URL.revokeObjectURL(url);job.cancel=null;
      if(error)reject(error);else resolve(result);
    };
    job.cancel=()=>end(new DOMException('Abgebrochen','AbortError'));
    try{
      w=new Worker(url,{name:'CM Nesting '+kind.toUpperCase()});
      w.addEventListener('message',e=>{
        if(e.data?.done===true)end(null,e.data.data);
        else if(e.data?.done===false)end(Error(e.data.err||'Diese Datei konnte nicht gelesen werden.'));
      });
      w.onerror=e=>{e.preventDefault();end(Error('Der '+kind.toUpperCase()+'-Import konnte nicht abgeschlossen werden. '+(e.message||'Format und Größe der Datei prüfen.')));};
      w.onmessageerror=()=>end(Error('Die CAD-Daten konnten nicht übertragen werden.'));
      timeout=setTimeout(()=>end(Error('Die Berechnung hat länger als zwei Minuten gedauert. Bitte das Modell vereinfachen.')),120000);
      const copy=bytes.slice();w.postMessage({bytes:copy,axis,opts},[copy.buffer]);
    }catch(err){end(err);}
  });
}
async function prepareFile(data,job){
  checkBatch(job);
  if(data.edited)return editedFile(data);
  if(!isBinaryCAD(data))return makeFile(data);
  const bytes=data.bytes||fromBase64(data.binary),step=isStep(data),axis=data.axis||'auto';
  const converted=await runCAD(job,bytes,step,axis,{faces:data.faces,visible:data.visible});
  checkBatch(job);
  const unit=data.unit||'auto';
  let input;
  if(step){
    if(!Array.isArray(converted.paths)||converted.paths.length>50000)throw Error('Die Anzahl der projizierten Konturen ist zu groß.');
    input={unit:'mm',paths:converted.paths,details:converted.details,warnings:[]};
  }else{
    if(typeof converted.dxf!=='string')throw Error('DWG enthält keine lesbare 2D-Zeichnung.');
    input=readDXF(converted.dxf,unit);
  }
  input.warnings=[...new Set([...(converted.warnings||[]),...input.warnings])];
  const info=String(converted.info||'');
  return makeFile({...data,bytes,axis,version:String(converted.version||''),info},input);
}
function decodeText(name,bytes){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch(e){
    if(cadExtension(name)!=='dxf')throw Error('SVG bitte als UTF-8 speichern.');
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
function sheetSources(list=files){return list.length+list.filter(f=>f.import099?.back).length;}
function fileBudget(number,bytes){
  if(number>limits.count)throw Error('Bis zu '+limits.count+' CAD-Dateien pro Projekt.');
  if(bytes>limits.total)throw Error('Das Projekt überschreitet insgesamt 65 MB an CAD-Quelldaten.');
}
async function importFiles(input,exampleTitle=''){
  if(!input.length||worker||batch)return;
  if(!exampleTitle&&import099.requests(input))return import099.open(input);
  if(input.length===1&&/\.(json|cmnest)$/i.test(input[0].name))return replaceProject(()=>loadProject(input[0]));
  const imported=[],errors=[];
  const job=startBatch('Zeichnungen werden geladen');
  const useDemo=!!exampleTitle;
  let size=0;
  try{
    fileBudget(input.length+(demo||useDemo?0:sheetSources()),0);
    for(const entry of input){
      checkBatch(job);
      $('busyText').textContent=`${imported.length+errors.length+1} / ${input.length} · ${entry.name}`;
      try{
        if(!supported.includes(cadExtension(entry.name)))throw Error('Bitte DWG, DXF, STEP, STP oder SVG laden.');
        if(!entry.size||entry.size>limits.file)throw Error('Datei ist leer oder größer als 25 MB.');
        fileBudget(0,size+entry.size);
        const bytes=new Uint8Array(await entry.arrayBuffer());checkBatch(job);
        const data=isBinaryCAD(entry)?{bytes}:{text:decodeText(entry.name,bytes)};
        const f=await prepareFile({name:entry.name,...data,...(cadExtension(entry.name)==='dxf'?{import099:{map:[]}}:{})},job);
        fileBudget(0,size+sizeOf(f));imported.push(f);size+=sizeOf(f);
      }catch(err){checkBatch(job);errors.push(entry.name+' · '+err.message);}
    }
    checkBatch(job);
  }catch(e){if(!job.aborted)errors.push(e.message);}
  finally{finishBatch(job);}
  if(job.aborted)return;
  if(!useDemo&&!errors.length&&import099.special(imported))return import099.review(imported);
  function commit(keep){
    if(imported.length){
      try{fileBudget(imported.length+(keep?sheetSources():0),size+(keep?files.reduce((s,f)=>s+sizeOf(f),0):0));}
      catch(e){dialog('Import nicht übernommen',esc(e.message));return;}
      if(!keep){files=[];if(useDemo)work=newWork();if($('title').value.startsWith('Beispiel'))$('title').value='Neues Projekt';}
      if(!files.length&&$('title').value==='Neues Projekt')$('title').value=imported[0].name.replace(/\.[^.]+$/,'').slice(0,68);
      if(useDemo){$('title').value=exampleTitle;cfg={...defaults,w:720,h:280,margin:10,gap:6};setControls();}
      updateTitle();demo=useDemo;file=files.length;files.push(...imported);indexParts();mode='source';tool='pick';resetView();changedPlan();showPane('main');
      if(useDemo)changed=false;
      if(!errors.length)toast(imported.length+' Datei'+(imported.length===1?'':'en')+' geladen · '+imported.reduce((n,f)=>n+f.items.length,0)+' Werkstücke erkannt.');
    }
    if(errors.length)dialog('Importhinweise',errors.map(m=>'<p>'+esc(m)+'</p>').join(''),[['Schließen']]);
  }
  if(!useDemo&&demo&&changed&&imported.length)dialog('Beispielteile behalten?','Du hast das Beispiel geändert. Wie sollen die eigenen Zeichnungen geladen werden?',[['Abbrechen'],['Hinzufügen',()=>commit(true)],['Beispiel ersetzen',()=>commit(false),'primary']]);
  else commit(!demo&&!useDemo);
}
async function rereadDrawing(i,options){
  const job=startBatch('Konturen werden neu eingelesen');
  const f=files[i];
  try{
    const updated=await prepareFile({name:f.name,text:f.text,bytes:f.bytes,import099:f.import099,...options},job);checkBatch(job);
    files[i]=updated;indexParts();file=i;mode='source';resetView();changedPlan();showPane('main');
    toast(updated.items.length+' Werkstücke erkannt.');
  }catch(e){if(!job.aborted)dialog('Einlesen fehlgeschlagen',esc(e.message));}
  finally{finishBatch(job);}
}
function axisOptions(current){
  return Object.entries(axisNames).map(([v,n])=>`<option value="${v}" ${v===current?'selected':''}>${n}</option>`).join('');
}
function changeProjection(i,axis){
  const f=files[i];
  if(!isStep(f)||axis===f.axis)return;
  const action=()=>rereadDrawing(i,{axis,unit:'auto',tol:f.tol,excluded:[],ignoreFrame:false});
  if(result||f.items.some(p=>!p.on||p.qty!==1||p.name!==p.originalName)||f.excluded.length){
    if($('axisNow'))$('axisNow').value=f.axis;
    confirmAction('STEP-Ansicht wechseln?','Die neue Projektion ersetzt den Schnittplan und setzt Auswahl, Namen und Stückzahlen dieser Datei zurück.','Neu projizieren',action);
  }else{if($('axisNow'))$('axisNow').value=f.axis;action();}
}
function loadMoreExamples(){
  replaceProject(()=>{
    const input=Object.entries(cadExamples).map(([name,s])=>new File([fromBase64(s)],name));
    importFiles(input,'Beispiel · DWG und STEP');
  });
}
