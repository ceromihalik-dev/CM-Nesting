/* Editing overlays are stored separately from the original imported source. */
async function previewStep(i){
  const f=files[i],job=startBatch('3D-Modell wird geladen');
  try{return await runCAD(job,f.bytes,true,f.axis||'auto',{preview:true});}
  finally{finishBatch(job);}
}
async function applyStepSelection(i,{faces,visible}){
  const f=files[i],job=startBatch('Ansicht wird projiziert');
  try{
    const next=await prepareFile({name:f.name,bytes:f.bytes,axis:f.axis||'auto',faces,visible,tol:f.tol},job);
    checkBatch(job);files[i]=next;file=i;indexParts();mode='source';resetView();changedPlan();showPane('main');
    toast(next.items.length+' Teile aus der Projektion übernommen.');return true;
  }finally{finishBatch(job);}
}
function editedFile(data){
  const paths=data.edited;
  if(!Array.isArray(paths)||!paths.length||paths.length>50000||paths.some(p=>!['cut','drill','pocket','engrave','guide'].includes(p.operation||'cut')||typeof p.layer!=='string'))throw Error('Ungültige Zeichnung.');
  return makeFile({...data,bytes:data.bytes||(data.binary?fromBase64(data.binary):undefined)},{unit:'mm',paths,warnings:[],details:data.details});
}
function commitDrawing(i,paths,title){
  const f=files[i],name=f?.name||(String(title||'Zeichnung').slice(0,70)+'.svg');
  const next=editedFile({name,text:f?.text??'',bytes:f?.bytes,axis:f?.axis,info:f?.info,faces:f?.faces,visible:f?.visible,details:f?.details,edited:paths,excluded:f?.excluded,ignoreFrame:f?.ignoreFrame,tol:f?.tol||.02});
  fileBudget(files.length+(f?0:1),sizeOf(next)+files.reduce((s,q)=>s+(q===f?0:sizeOf(q)),0));
  if(!next.items.length)throw Error('Die Zeichnung braucht mindestens eine gültige geschlossene Schnittkontur.');
  if(f){
    const used=new Set();
    for(let p of next.items){
      const other=f.items.find(q=>!used.has(q)&&q.layer===p.layer&&Math.abs(q.x-p.x)<.001&&Math.abs(q.y-p.y)<.001&&Math.abs(q.w-p.w)<.001&&Math.abs(q.h-p.h)<.001);
      if(other){used.add(other);for(let key of ['qty','on','name','step','materialId'])p[key]=other[key];}
    }
    files[i]=next;
  }else{
    if(demo&&!changed){files=[];$('title').value=String(title||'Zeichnung').slice(0,70);updateTitle();}
    i=files.length;files.push(next);
  }
  file=i;demo=false;indexParts();mode='source';resetView();changedPlan();showPane('main');
  if(next.warnings.length)toast('Zeichnung übernommen. Bitte die Importhinweise prüfen.');
}
function attachOperations(items,paths,warnings){
  for(const p of items){p.operations=[];p.drills=[];}
  for(const q of paths){
    if(q.operation==='drill'){
      let found=false;
      for(const p of items){
        const index=p.rings.findIndex((r,i)=>i>0&&r.some(([x,y])=>G.sq([x+p.x,y+p.y],q.points[0])<1e-8));
        if(index>0){p.drills.push(index);found=true;break;}
      }
      if(!found)throw Error('Eine Bohrung liegt außerhalb des Werkstücks oder bildet keinen gültigen Durchbruch. Bitte Kontur und Ebene prüfen.');
    }
    if(!['engrave','pocket'].includes(q.operation))continue;
    let found=false;
    for(const p of items){
      const local=q.points.map(([x,y])=>[x-p.x,y-p.y]);
      if(!local.every(([x,y])=>G.contains(p.rings,x,y)))continue;
      let crosses=false;
      const edges=q.closed?local.length:local.length-1;
      for(let j=0;j<edges&&!crosses;j++){
        const a=local[j],b=local[(j+1)%local.length];
        for(let r of p.rings){
          let c=r.at(-1);
          for(let d of r){
            const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
            if((cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)||G.pointSeg(...c,...a,...b)<1e-12){crosses=true;break;}
            c=d;
          }
          if(crosses)break;
        }
      }
      if(crosses)continue;
      if(q.operation==='pocket'&&(!q.closed||local.length<3))continue;
      p.operations.push({points:local,closed:!!q.closed,operation:q.operation});found=true;break;
    }
    if(!found)warnings.push((q.operation==='engrave'?'Gravur':'Tasche')+' ist offen oder keinem Werkstück eindeutig zuzuordnen. Sie fehlt im Export.');
  }
}
function rotationStep(a){return parts[a.id].step||cfg.step;}
function lockPart(){
  if(!focus)return;
  focus.locked=!focus.locked;changed=true;historyStack=[];clearSearch();render();
}
function optimizeSettings(){
  dialog('Optimierung',choose('objective','Ziel',objectives,work.objective)+
    `<div class="grid2">${field('seconds','Zeitlimit in s',work.seconds)}${field('altCount','Varianten bis',work.alternatives)}</div>
     <p>Die Suche bevorzugt vollständige Belegungen. Das Ziel entscheidet bei gleicher Teilezahl. Fixierte Teile bleiben liegen. Mehr Zeit erhöht die Chance auf ein gutes Ergebnis.</p>
     <p class="muted">Materialkosten beziehen sich auf ganze Platten. „Kurze Fahrwege“ schätzt Leerfahrten zwischen den Konturen. Ein großes Reststück ist eine freie rechteckige Fläche.</p>`,
    [['Abbrechen'],['Übernehmen',()=>updateSearch()],['Jetzt suchen',()=>{if(updateSearch())calculate();},'primary']]);
  function updateSearch(){return changeWork(w=>{w.objective=$('objective').value;w.seconds=readNum('seconds');w.alternatives=readNum('altCount');w.advanced=true;},false);}
}
function showVariants(){
  if(!variants.length)return optimizeSettings();
  dialog('Belegungen vergleichen','<p>'+esc(searchInfo)+'</p>'+variants.map((v,i)=>{
    const m=v.metrics;
    return `<button data-variant="${i}" class="lineItem"><span>${i+1} · ${esc(v.method)}<small>${v.sheets.length} Platten · ${v.missing.length} fehlen · ${fmt(m.waste/1e6,3)} m² Verschnitt<br>Rest max. ${fmt(m.remnant/1e6,3)} m² · Wege ${fmt(m.travel/1000)} m</small></span><b>${fmt(m.cost)} €</b></button>`;
  }).join('')+'<p class="muted">Eine Variante anklicken, um sie zu übernehmen. Die Projektdatei enthält den gewählten Plan.</p>',[['Neue Suche',optimizeSettings],['Schließen']]);
  document.querySelectorAll('[data-variant]').forEach(b=>b.onclick=()=>{
    modal.close();result=decodePlan(variants[+b.dataset.variant],parts,cfg);result.remnants=variants[+b.dataset.variant].remnants;sheet=0;selected=-1;historyStack=[];changed=true;setMode('plan');
  });
}
function clearSearch(){variants=[];searchInfo='';}
function runOptions(){
  const locks=[];
  result?.sheets.forEach((list,i)=>list.forEach(a=>{if(a.locked)locks.push({sheet:i,stockId:result.stockIds[i],id:a.id,copy:a.copy,x:a.x,y:a.y,angle:a.angle});}));
  return {...cfg,stocks:stockList(),locks,objective:work.objective,seconds:work.seconds,alternatives:work.alternatives};
}
function overlayShapes(src,L,px){
  if(src)return '';
  let html='';
  const zones=sheetInfo(sheet).zones;
  if(zones.length){
    const step=px(10);
    html+=`<defs><pattern id="plateHazard" width="${step}" height="${step}" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
      <rect width="${step}" height="${step}" fill="#191a1b"/><rect width="${step/2}" height="${step}" fill="#ffcf13"/></pattern></defs>`;
    zones.forEach((z,i)=>{
      html+=`<rect data-obstacle="${i}" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="url(#plateHazard)" stroke="#ffcf13" stroke-width="${px(1)}" style="cursor:pointer">
        <title>S${code(i)} · ${esc(z.type)} · ${fmt(z.w,3)} × ${fmt(z.h,3)} mm · Höhe ${fmt(z.height??0,3)} mm · Zum Ändern anklicken</title></rect>`;
    });
  }
  const r=result?.remnants?.[sheet];
  if(r?.area>0&&r.w>=20&&r.h>=20&&!gesture?.moving)html+=`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#35bb8d" fill-opacity=".10" stroke="#35bb8d" stroke-width="${px(1)}" stroke-dasharray="${px(6)} ${px(4)}"><title>Reststück · ${fmt(r.w)} × ${fmt(r.h)} mm</title></rect>`;
  if(work.showTabs&&!gesture?.moving)for(const e of machining(sheet))for(const [x,y] of e.tabs)html+=`<circle cx="${x}" cy="${y}" r="${px(3.5)}" stroke="#17352b" stroke-width="${px(1)}" fill="#5cfab8" pointer-events="none"/>`;
  return html;
}

