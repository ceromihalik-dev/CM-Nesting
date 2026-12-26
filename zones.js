/* Plate coordinates are measured from the top left. The optional third
 * dimension is the physical protrusion above the upper face, in mm. */
function zoneEditorBody(){
  return `<div id="zones">
    <div class="zoneTools">
      <button id="addZone">${icon('add')} Sperrfläche</button>
      <button id="zone3D">${icon('layers')} 3D-Vorschau</button>
      <span class="spacer"></span><span id="zoneSize"></span>
    </div>
    <div class="zoneLayout">
      <div class="zoneBoard">
        <svg id="zonePlate" role="img" aria-label="Platte von oben. Zum Anlegen ein Rechteck aufziehen.">
          <defs><pattern id="zoneStripes" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <rect id="zoneBlack" fill="#18191b"/><rect id="zoneYellow" fill="#ffd31c"/>
          </pattern></defs>
          <rect id="zoneDeck" fill="var(--sub)" stroke="var(--line2)" vector-effect="non-scaling-stroke"/>
          <g id="zoneGhost" pointer-events="none"></g><g id="zoneOverlay"></g>
        </svg>
        <div class="zoneFoot"><span>0,0 links oben · X → · Y ↓</span><output id="zoneXY">mm</output></div>
      </div>
      <div class="zoneControls">
        <div class="zoneTools"><select id="zoneSelect" aria-label="Sperrfläche auswählen"></select>
          <button id="zoneRemove" class="icon" title="Sperrfläche löschen" aria-label="Sperrfläche löschen">${icon('trash')}</button>
        </div>
        <div id="zoneFields"></div>
      </div>
    </div>
    <div id="zoneError" role="alert"></div>
    <p class="muted">Rechteck aufziehen, verschieben oder an der Ecke skalieren. Alle Maße in mm. Höhe Z ab Plattenoberseite, 0 für eine flache Sperrfläche.</p>
    <p class="muted" id="zoneScope"></p>
  </div>`;
}

function mountZoneEditor(getStock,first=0){
  const svg=$('zonePlate'),select=$('zoneSelect'),submit=$('modalButtons').querySelector('.primary');
  const keys=['x','y','w','h','height'];
  const labels=['X ab links','Y ab oben','Breite X','Länge Y','Höhe Z'];
  const types=Object.fromEntries(zoneTypes.map(t=>[t,t]));
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  const mm=n=>Math.round(n*1000)/1000;
  let index=first,drag=null;
  function paint(){
    const {w,h,zones,qty}=getStock();
    const sheetOK=[w,h].every(n=>Number.isFinite(n)&&n>=1&&n<=100000);
    const bad=zones.findIndex(z=>!validZone(z,w,h));
    const msg=!sheetOK?'Breite und Länge der Platte prüfen.':bad<0?'':
      'Sperrfläche '+(bad+1)+' prüfen. Die Grundfläche muss vollständig auf der Platte liegen. Höhe Z von 0 bis 100.000 mm.';
    $('zoneError').textContent=msg;
    $('zoneSize').textContent=sheetOK?fmt(w,3)+' × '+fmt(h,3)+' mm':'';
    $('zoneScope').textContent=(qty===1?'Für diese Einzelplatte. ':'Für alle Platten dieses Formats. ')+
      'Abstand wie zwischen den Teilen.'+(qty>1?' Für einzelne Äste eine Platte abtrennen.':'');
    submit.disabled=!!msg;
    if($('zoneStock'))$('zoneStock').disabled=!!msg;
    $('zone3D').disabled=!!msg||!zones.length;
    $('addZone').disabled=!sheetOK||zones.length>=250||bad!==-1;
    if($('zoneSplit'))$('zoneSplit').disabled=!!msg||qty<2||getStock().noSplit;
    svg.style.visibility=sheetOK?'visible':'hidden';
    if(!sheetOK)return;
    const unit=Math.max(w/Math.max(1,svg.clientWidth),h/Math.max(1,svg.clientHeight));
    const pitch=unit*12;
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    for(const [id,width,height] of [['zoneDeck',w,h],['zoneStripes',pitch,pitch],['zoneBlack',pitch,pitch],['zoneYellow',pitch/2,pitch]]){
      $(id).setAttribute('width',width);$(id).setAttribute('height',height);
    }
    const cells=zones.map((z,i)=>{
      if(![z.x,z.y,z.w,z.h].every(Number.isFinite)||z.w<=0||z.h<=0)return '';
      const active=i===index,grip=Math.min(unit*11,z.w*.36,z.h*.36);
      const large=z.w>unit*35&&z.h>unit*22;
      const gap=Number.isFinite(cfg.gap)?cfg.gap:0;
      return `<g data-zone="${i}"><title>S${code(i)} · ${esc(z.type)} · ${fmt(z.w)} × ${fmt(z.h)} × ${fmt(z.height??0)} mm</title>
        <rect x="${z.x-gap}" y="${z.y-gap}" width="${z.w+2*gap}" height="${z.h+2*gap}" rx="${gap}"
          fill="none" stroke="var(--muted)" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" pointer-events="none"/>
        <rect class="zoneShape" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="url(#zoneStripes)"
          stroke="${active?'var(--blue)':'#ffd31c'}" stroke-width="${active?2:1}" vector-effect="non-scaling-stroke"/>
        ${large?`<text x="${z.x+z.w/2}" y="${z.y+z.h/2}" dominant-baseline="central" text-anchor="middle" fill="#fff" stroke="#13161d"
          stroke-width="${unit*4}" paint-order="stroke" font-size="${unit*12}" font-weight="bold" pointer-events="none">S${code(i)}</text>`:''}
        ${active?`<rect class="zoneGrip" x="${z.x+z.w-grip}" y="${z.y+z.h-grip}" width="${grip}" height="${grip}" fill="var(--blue)"
          stroke="var(--desk)" vector-effect="non-scaling-stroke"/>`:''}
      </g>`;
    });
    const front=index>=0?cells.splice(index,1):[];
    $('zoneOverlay').innerHTML=cells.join('')+front.join('');
  }
  function controls(){
    const {zones}=getStock(),z=zones[index];
    $('zoneRemove').disabled=select.disabled=!z;
    select.innerHTML=z?zones.map((v,i)=>`<option value="${i}">S${code(i)} · ${esc(v.type)}</option>`).join(''):'<option>Keine Sperrflächen</option>';
    if(z)select.value=String(index);
    $('zoneFields').innerHTML=z?
      choose('zone'+index,'Typ',types,z.type)+
      `<div class="zoneNumbers">${keys.map((key,i)=>field(key+index,labels[i],Number.isFinite(z[key])?z[key]:z[key]===undefined?0:'')).join('')}</div>`:
      '<p>Zeichne die erste Sperrfläche auf der Platte oder klicke auf „+ Sperrfläche“.</p>';
    if(!z)return;
    const k=index;
    $('zone'+k).onchange=e=>{
      z.type=e.target.value;
      select.options[k].textContent='S'+code(k)+' · '+z.type;
      if(suggested.has(z)){
        z.height=['Ast','Fehlstelle'].includes(z.type)?0:20;
        $('height'+k).value=z.height;
      }
      paint();
    };
    for(const key of keys){
      const input=$(key+k);
      input.min=['w','h'].includes(key)?'.001':'0';
      input.max='100000';
      input.oninput=()=>{if(key==='height')suggested.delete(z);z[key]=input.valueAsNumber;paint();};
    }
  }
  function refresh(at=index){
    const s=getStock();
    index=clamp(at,0,s.zones.length-1);
    controls();paint();
  }
  const suggested=new WeakSet();
  function add(center){
    const {w,h,zones}=getStock();
    if($('addZone').disabled)return;
    const width=Math.min(w,Math.max(25,mm(w/10))),length=Math.min(h,Math.max(25,mm(h/10)));
    const x=center?clamp(mm(center.x-width/2),0,w-width):Math.min(w-width,zones.length*(width+2));
    const y=center?clamp(mm(center.y-length/2),0,h-length):0;
    zones.push({x,y,w:width,h:length,height:20,type:'Spannvorrichtung'});
    suggested.add(zones.at(-1));
    refresh(zones.length-1);
  }
  select.onchange=()=>refresh(+select.value);
  $('zoneRemove').onclick=()=>{getStock().zones.splice(index,1);refresh();};
  $('addZone').onclick=()=>add();
  $('zone3D').onclick=()=>{
    const s=getStock(),m=materialFor(s);
    openBoard3D({...s,material:m.name,kind:m.kind,thickness:m.thickness});
  };
  function local(e){
    const {w,h}=getStock();
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return {x:clamp(mm(p.x),0,w),y:clamp(mm(p.y),0,h)};
  }
  svg.onpointerdown=e=>{
    if(drag||!e.isPrimary||e.button!==0||e.target===svg)return;
    const target=e.target.closest('[data-zone]');
    if(!target&&$('addZone').disabled)return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    const start=local(e);
    const original=index;
    if(target)refresh(+target.dataset.zone);
    const z=target?getStock().zones[index]:null;
    drag={id:e.pointerId,start,original,z,old:z&&{...z},resize:e.target.classList.contains('zoneGrip')};
  };
  svg.onpointermove=e=>{
    const p=local(e);
    $('zoneXY').textContent='X '+fmt(p.x,1)+' · Y '+fmt(p.y,1);
    if(!drag||drag.id!==e.pointerId)return;
    const {w,h,zones}=getStock(),{start,old,resize}=drag;
    const dx=p.x-start.x,dy=p.y-start.y;
    if(!old){
      if(Math.abs(dx)<.001||Math.abs(dy)<.001)return;
      if(!drag.z){
        drag.z={type:'Spannvorrichtung',height:20};
        suggested.add(drag.z);
        zones.push(drag.z);index=zones.length-1;
        controls();
      }
      const x=Math.min(p.x,start.x),y=Math.min(p.y,start.y);
      Object.assign(drag.z,{x,y,w:Math.min(w-x,mm(Math.abs(dx))),h:Math.min(h-y,mm(Math.abs(dy)))});
    }else if(resize){
      drag.z.w=clamp(mm(old.w+dx),.001,w-old.x);
      drag.z.h=clamp(mm(old.h+dy),.001,h-old.y);
    }else{
      drag.z.x=clamp(mm(old.x+dx),0,Math.max(0,w-old.w));
      drag.z.y=clamp(mm(old.y+dy),0,Math.max(0,h-old.h));
    }
    for(const key of ['x','y','w','h'])$(key+index).value=drag.z[key];
    paint();
  };
  svg.onpointerleave=()=>{$('zoneXY').textContent='mm';};
  svg.onpointerup=svg.onlostpointercapture=svg.onpointercancel=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag;drag=null;
    if(e.type==='pointerup'){
      if(!d.z)add(d.start);
    }else{
      if(d.old)Object.assign(d.z,d.old);
      else if(d.z)getStock().zones.pop();
      refresh(d.original);
    }
  };
  function load(at=0){
    const stock=getStock();
    $('zoneGhost').innerHTML=result&&stock.id===sheetInfo(sheet).id?
      current().map(a=>`<path d="${a.s.svgPath||pathD(a.s.rings)}" fill="var(--blue)" fill-opacity=".12" stroke="var(--dim)" stroke-opacity=".48"
        vector-effect="non-scaling-stroke" fill-rule="evenodd" transform="translate(${a.x} ${a.y})"/>`).join(''):'';
    refresh(at);
  }
  load(first);
  return load;
}

function openZones(first=0){
  const next=structuredClone(work);
  let rows=stockList(cfg,next);
  if(!rows.length)return stockDialog();
  let active=rows.find(s=>s.id===sheetInfo(sheet).id)||rows[0];
  const apply=()=>{
    try{
      checkWork(next,cfg);
      if(JSON.stringify(next)===JSON.stringify(work))return;
      // Preserve placements, including locks, if the changed footprint fits.
      // Undo records and search variants may point into the new obstacles.
      let keep=true;
      if(result)try{decodePlan(encodePlan(),parts,cfg,next);}catch{keep=false;}
      work=next;
      if(!keep){
        changedPlan();
        toast('Der bisherige Plan passt nicht mehr. Bitte die Teile neu anordnen.');
      }else{
        if(result)delete result.remnants;
        clearSearch();historyStack=[];changed=true;render();
      }
    }catch(e){dialog('Eingaben prüfen',esc(e.message),[['Zurück',()=>openZones(first)]]);}
  };
  dialog('Sperrflächen',`<div class="zoneTools zoneStock">
    <select id="zoneStock" aria-label="Plattenformat"></select>
    <button id="zoneSplit" title="Eine Platte mit den eingegebenen Flächen vom Bestand trennen. Die übrigen Platten behalten ihren bisherigen Zustand.">Einzelplatte abtrennen</button>
    </div>${zoneEditorBody()}
    <p class="muted" id="zoneNotice" role="status">${result?'Wenn der Plan nicht mehr passt, musst du die Teile nach der Übernahme neu anordnen.':''}</p>`,
    [['Abbrechen'],['Übernehmen',apply,'primary']]);
  const stock=$('zoneStock');
  function options(){
    stock.innerHTML=rows.map((s,i)=>`<option value="${i}">${s.qty} × ${esc(s.location||'Format '+(i+1))} · ${esc(s.material)} ${fmt(s.thickness)} mm · ${fmt(s.w)} × ${fmt(s.h)} mm</option>`).join('');
    stock.value=String(rows.indexOf(active));
    active.noSplit=next.stocks.length>=500;
  }
  options();
  const load=mountZoneEditor(()=>active,first);
  stock.onchange=()=>{
    active=rows[+stock.value];options();load();
  };
  $('zoneSplit').onclick=()=>{
    if(active.qty<2||next.stocks.length>=500)return;
    const base=active.id==='base';
    const original=base?work:work.stocks.find(s=>s.id===active.id);
    const rest=base?next:next.stocks.find(s=>s.id===active.id);
    const one=base?{materialId:active.materialId,w:active.w,h:active.h,price:null}:structuredClone(rest);
    const id=uid();
    next.stocks.push({...one,id,qty:1,location:'Einzelplatte '+(next.stocks.length+1),zones:active.zones});
    // A one-off defect may have been drawn before pressing "abtrennen".
    // Move the entire draft to the new stock and restore the old footprint.
    rest.zones=structuredClone(original.zones);
    if(base)next.baseQty--;else rest.qty--;
    rows=stockList(cfg,next);
    active=rows.find(s=>s.id===id);
    options();load();
    $('zoneNotice').textContent='Die Einzelplatte hat Bestand 1. Die übrigen Platten behalten ihre bisherigen Sperrflächen. Welche Platten verwendet werden, entscheidet die Optimierung.';
  };
}
$('zonesButton').onclick=()=>openZones();
