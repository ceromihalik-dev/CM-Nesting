/* Each obstacle uses the plate's upper-left coordinate system. Positive
 * angles turn clockwise, Z measures the protrusion from the upper face. */
const zoneForms={rect:'Rechteck',circle:'Kreis',ellipse:'Ellipse',polygon:'Polygon'};
const zoneDefect=z=>['Ast','Fehlstelle'].includes(z.type);
const zoneHex=z=>zoneDefect(z)?'#ff8065':'#ffd31c';
const zoneGap=z=>(Number.isFinite(cfg.gap)?cfg.gap:0)+(z.clearance||0);
function zonePatterns(prefix,pitch){
  return '<defs>'+['#ffd31c','#ff8065'].map((col,k)=>
    '<pattern id="'+prefix+k+'" width="'+pitch+'" height="'+pitch+'" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">'+
    '<rect width="'+pitch+'" height="'+pitch+'" fill="#191a1b"/><rect width="'+pitch/2+'" height="'+pitch+'" fill="'+col+'"/></pattern>').join('')+'</defs>';
}
function zonePaint(z,i,prefix,unit,editor=false,active=false){
  if(![z.x,z.y,z.w,z.h].every(Number.isFinite)||z.w<.001||z.h<.001||z.w>100000||z.h>100000)return '';
  let ring;
  try{ring=G.zoneRing(z);}catch{return '';}
  if(ring.some(([x,y])=>!Number.isFinite(x+y)))return '';
  const b=G.box(ring),grip=Math.min(unit*11,b.w*.36,b.h*.36);
  const title='S'+code(i)+' · '+z.type+' · '+zoneForms[z.shape||'rect']+' · '+fmt(z.w,3)+' × '+fmt(z.h,3)+' mm · Höhe '+fmt(z.height||0,3)+' mm · Abstand '+fmt(zoneGap(z),3)+' mm';
  const dim='Z '+fmt(z.height||0,2),large=b.w>unit*(dim.length*7+6)&&b.h>unit*21;
  const d=pathD([ring]),x=b.l+b.w/2,y=b.t+b.h/2;
  const stroke=zoneHex(z),gap=zoneGap(z),nodes=active&&z.shape==='polygon';
  return '<g '+(editor?'data-zone':'data-obstacle')+'="'+i+'"><title>'+esc(title+(editor?'':' · Zum Ändern anklicken'))+'</title>'+
    ((editor||z.clearance>0)&&gap>0?'<path d="'+d+'" stroke="'+stroke+'" stroke-opacity=".16" stroke-linejoin="round" stroke-width="'+2*gap+'" fill="none" pointer-events="none"/>':'')+
    '<path class="zoneShape" d="'+d+'" fill="url(#'+prefix+Number(zoneDefect(z))+')" stroke="'+(active?'var(--blue)':stroke)+'" stroke-width="'+unit*(active?2:1)+'" style="cursor:'+(editor?'move':'pointer')+'"/>'+
    (large&&G.inside([x,y],ring)?'<text x="'+x+'" y="'+y+'" dominant-baseline="central" text-anchor="middle" fill="#fff" stroke="#13161d" stroke-width="'+unit*4+'" paint-order="stroke" font-size="'+unit*12+'" font-weight="bold" pointer-events="none">'+dim+'</text>':'')+
    (nodes?ring.map(([x,y],j)=>'<circle class="zonePoint" data-vertex="'+j+'" cx="'+x+'" cy="'+y+'" r="'+unit*4.6+'" stroke-width="'+unit+'" stroke="var(--desk)" fill="var(--blue)"/>').join(''):
      active?'<rect class="zoneGrip" x="'+(b.r-grip)+'" y="'+(b.b-grip)+'" width="'+grip+'" height="'+grip+'" fill="var(--blue)" stroke="var(--desk)" vector-effect="non-scaling-stroke"/>':'')+'</g>';
}
function zoneEditorBody(){
  return `<div id="zones">
    <div class="zoneTools">
      <select id="zoneNewShape" aria-label="Neue Form">${choice(zoneForms,'rect')}</select>
      <button id="addZone">${icon('add')} Sperrfläche</button>
      <button id="zone3D">${icon('layers')} 3D-Vorschau</button>
      <button id="zoneLibrary">Vorlagen</button>
      <span class="spacer"></span><span id="zoneSize"></span>
    </div>
    <div id="zoneTemplates" hidden>
      <div class="zoneTools">
        <input id="zoneName" type="text" maxlength="60" placeholder="Name der neuen Vorlage" aria-label="Name der neuen Vorlage">
        <button id="zoneStore" title="Alle aktuellen Sperrflächen gemeinsam in dieser Vorlage speichern">Anordnung speichern</button>
      </div>
      <div class="zoneTools">
        <select id="zoneSaved" aria-label="Lokale Vorlage"></select>
        <button id="zoneLoad" title="Die gespeicherten Flächen an ihren ursprünglichen Positionen hinzufügen">Einfügen</button>
        <button id="zoneDelete" class="icon" title="Vorlage löschen" aria-label="Vorlage löschen">${icon('trash')}</button>
      </div>
      <small id="zoneFeedback" role="status">Vorlagen bleiben auf diesem Rechner. Einfügen behält die bisherigen Sperrflächen bei.</small>
    </div>
    <div class="zoneLayout">
      <div class="zoneBoard">
        <div id="zoneDraw" class="zoneTools" hidden>
          <button id="zoneFinish">Schließen</button>
          <button id="zoneBack">Punkt zurück</button>
          <button id="zoneCancel">Abbrechen</button>
        </div>
        <svg id="zonePlate" role="img" aria-label="Platte von oben. Form aufziehen oder Polygonpunkte setzen.">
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
        <div id="zoneActions" class="zoneTools">
          <button id="zoneCopy">Duplizieren</button>
          <button id="zoneFlipX" title="Links und rechts auf der Platte spiegeln">Spiegeln ↔</button>
          <button id="zoneFlipY" title="Oben und unten auf der Platte spiegeln">↕</button>
        </div>
      </div>
    </div>
    <div id="zoneError" role="alert"></div>
    <p class="muted" id="zoneHint"></p>
    <p class="muted" id="zoneScope"></p>
  </div>`;
}
function mountZoneEditor(getStock,first=0){
  const svg=$('zonePlate'),select=$('zoneSelect'),submit=$('modalButtons').querySelector('.primary');
  const keys=['x','y','w','h','height','angle','clearance'];
  const labels=['X ab links','Y ab oben','Breite','Länge','Höhe Z','Winkel °','Zugabe'];
  const types=Object.fromEntries(zoneTypes.map(t=>[t,t]));
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  const mm=n=>Math.round(n*1000)/1000;
  let index=first,drag=null,poly=null,unit=1;
  const suggested=new WeakSet();
  const fail=msg=>{$('zoneError').textContent=msg;};
  function paint(cursor){
    const {w,h,zones,qty}=getStock();
    const sheetOK=[w,h].every(n=>Number.isFinite(n)&&n>=1&&n<=100000);
    const bad=zones.findIndex(z=>!validZone(z,w,h));
    const msg=!sheetOK?'Breite und Länge der Platte prüfen.':bad<0?'':
      'Sperrfläche '+(bad+1)+' prüfen. Die Kontur muss auf der Platte liegen, ohne Selbstschnitt. Höhe und Zugabe ab 0 mm.';
    fail(msg);
    $('zoneSize').textContent=sheetOK?fmt(w,3)+' × '+fmt(h,3)+' mm':'';
    $('zoneScope').textContent=(qty===1?'Für diese Einzelplatte. ':'Für alle Platten dieses Formats. ')+
      'X und Y ab linker oberer Ecke der Hüllbox. Z ab Plattenoberseite.'+(qty>1?' Für einzelne Äste eine Platte abtrennen.':'');
    $('zoneHint').textContent=poly?'Eckpunkte anklicken. Zum Abschließen auf den Startpunkt oder „Schließen“ klicken.':
      $('zoneNewShape').value==='polygon'?'Auf der freien Platte Eckpunkte setzen. Zum Anpassen die blauen Punkte verschieben.':
      'Form aufziehen oder verschieben. Gelb markiert Spannmittel, Rot markiert Materialfehler. Alle Maße in mm.';
    submit.disabled=!!msg||!!poly;
    if($('zoneStock'))$('zoneStock').disabled=submit.disabled;
    $('zone3D').disabled=submit.disabled||!zones.length;
    $('zoneStore').disabled=$('zone3D').disabled;
    $('addZone').disabled=!sheetOK||zones.length>=250||bad!==-1||!!poly;
    $('zoneCopy').disabled=$('addZone').disabled;
    $('zoneFlipX').disabled=$('zoneFlipY').disabled=submit.disabled;
    $('zoneDraw').hidden=!poly;
    $('zoneBack').disabled=!poly?.length;
    $('zoneFinish').disabled=!poly||poly.length<3;
    $('zoneNewShape').disabled=$('zoneLibrary').disabled=!!poly;
    $('zoneLoad').disabled=submit.disabled||$('zoneSaved').disabled;
    $('zoneActions').hidden=!zones.length;
    $('zoneFields').inert=!!poly;
    select.disabled=$('zoneRemove').disabled=!zones.length||!!poly;
    const z=zones[index];
    if($('zoneTotal'))$('zoneTotal').textContent='Abstand '+fmt(zoneGap(z),3)+' mm';
    if($('zoneSplit'))$('zoneSplit').disabled=submit.disabled||qty<2||getStock().noSplit;
    svg.style.visibility=sheetOK?'visible':'hidden';
    if(!sheetOK)return;
    unit=Math.max(w/Math.max(1,svg.clientWidth),h/Math.max(1,svg.clientHeight));
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    $('zoneDeck').setAttribute('width',w);$('zoneDeck').setAttribute('height',h);
    const cells=zones.map((z,i)=>zonePaint(z,i,'zoneStripes',unit,true,i===index&&!poly));
    const front=index>=0?cells.splice(index,1):[];
    let preview='';
    if(poly?.length){
      const pts=cursor?[...poly,[cursor.x,cursor.y]]:poly;
      preview='<g pointer-events="none"><polyline points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="var(--blue)" fill-opacity=".12" stroke="var(--blue)" stroke-width="'+unit*1.6+'"/>'+
        poly.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="'+unit*(i?3:6)+'" fill="'+(i?'var(--blue)':'var(--accent)')+'"/>').join('')+'</g>';
    }
    $('zoneOverlay').innerHTML=zonePatterns('zoneStripes',unit*12)+cells.join('')+front.join('')+preview;
  }
  function controls(){
    const {zones}=getStock(),z=zones[index];
    select.innerHTML=z?zones.map((v,i)=>`<option value="${i}">S${code(i)} · ${esc(v.type)}</option>`).join(''):'<option>Keine Sperrflächen</option>';
    if(z)select.value=String(index);
    const circle=z?.shape==='circle';
    $('zoneFields').innerHTML=z?
      '<div class="zoneNumbers">'+choose('zone'+index,'Typ',types,z.type)+choose('shape'+index,'Form',zoneForms,z.shape||'rect')+
      keys.map((key,i)=>field(key+index,circle&&key==='w'?'Durchmesser':labels[i],Number.isFinite(z[key])?mm(z[key]):z[key]===undefined?0:'')).join('')+
      '<output id="zoneTotal" title="Teileabstand plus individuelle Zugabe"></output></div>':
      '<p>Wähle die Form links oben aus. Zeichne auf der Platte oder klicke auf „+ Sperrfläche“.</p>';
    if(!z)return;
    const k=index;
    $('zone'+k).onchange=e=>{
      z.type=e.target.value;
      select.options[k].textContent='S'+code(k)+' · '+z.type;
      if(suggested.has(z)){
        z.height=zoneDefect(z)?0:20;
        $('height'+k).value=z.height;
      }
      paint();
    };
    $('shape'+k).onchange=e=>{
      z.shape=e.target.value;
      if(z.shape==='circle'){z.w=z.h=Math.min(z.w,z.h);z.angle=0;}
      if(z.shape==='polygon')z.points=[[0,0],[1,0],[1,1],[0,1]];
      else delete z.points;
      refresh();
    };
    for(const key of keys){
      const input=$(key+k);
      input.min=key==='angle'?'-360':['w','h'].includes(key)?'.001':'0';
      input.max=key==='angle'?'360':'100000';
      input.disabled=circle&&(key==='angle'||key==='h');
      input.oninput=()=>{
        if(key==='height')suggested.delete(z);
        z[key]=input.valueAsNumber;
        if(circle&&key==='w')$('h'+k).value=z.h=z.w;
        paint();
      };
    }
  }
  function refresh(at=index){
    index=clamp(at,0,getStock().zones.length-1);
    controls();paint();
  }
  function append(z,propose=true){
    const {zones}=getStock();
    if(zones.length>=250)return;
    zones.push(z);
    if(propose)suggested.add(z);
    refresh(zones.length-1);
  }
  function add(center){
    const {w,h,zones}=getStock();
    const shape=$('zoneNewShape').value;
    if($('addZone').disabled)return;
    if(shape==='polygon'){poly=[];paint();return;}
    let width=Math.min(w,Math.max(25,mm(w/10))),length=Math.min(h,Math.max(25,mm(h/10)));
    if(shape==='circle')width=length=Math.min(width,length);
    const x=center?clamp(mm(center.x-width/2),0,w-width):Math.min(w-width,zones.length*(width+2));
    const y=center?clamp(mm(center.y-length/2),0,h-length):0;
    append({x,y,w:width,h:length,height:20,type:'Spannvorrichtung',shape});
  }
  select.onchange=()=>refresh(+select.value);
  $('zoneNewShape').onchange=()=>paint();
  $('zoneRemove').onclick=()=>{getStock().zones.splice(index,1);refresh();};
  $('addZone').onclick=()=>add();
  $('zone3D').onclick=()=>{
    const s=getStock(),m=materialFor(s);
    openBoard3D({...s,material:m.name,kind:m.kind,thickness:m.thickness});
  };
  const cache='fixtureTemplates';
  function templates(){
    const saved=localRead(cache,[]);
    return Array.isArray(saved)?saved.filter(v=>typeof v?.name==='string'&&v.name.length<=60&&Array.isArray(v.zones)&&v.zones.length>0&&v.zones.length<=250&&v.zones.every(z=>validZone(z,1e5,1e5))):[];
  }
  const feedback=msg=>$('zoneFeedback').textContent=msg;
  function showLibrary(id=0){
    const list=templates(),s=$('zoneSaved');
    s.innerHTML=list.length?list.map((v,i)=>'<option value="'+i+'">'+esc(v.name)+' · '+v.zones.length+' Flächen</option>').join(''):'<option>Keine Vorlagen</option>';
    s.selectedIndex=Math.min(id,s.options.length-1);
    $('zoneDelete').disabled=s.disabled=!list.length;
    $('zoneDelete').title='Vorlage löschen';
    paint();
  }
  $('zoneLibrary').onclick=()=>{
    $('zoneTemplates').hidden=!$('zoneTemplates').hidden;
    $('zoneLibrary').classList.toggle('on',!$('zoneTemplates').hidden);showLibrary();
  };
  $('zoneStore').onclick=()=>{
    const name=$('zoneName').value.trim(),list=templates();
    if(!name)return feedback('Bitte zuerst einen Namen für die Vorlage eingeben.');
    if(list.some(v=>v.name===name))return feedback('Dieser Name ist bereits vergeben. Wähle einen anderen Namen.');
    list.push({name,zones:structuredClone(getStock().zones)});
    localWrite(cache,list);
    if(!templates().some(v=>v.name===name))return feedback('Lokaler Speicher ist voll oder gesperrt.');
    $('zoneName').value='';showLibrary(list.length-1);feedback('Anordnung lokal gespeichert.');
  };
  let pendingDelete=null;
  $('zoneSaved').onchange=()=>{
    pendingDelete=null;$('zoneDelete').title='Vorlage löschen';
    feedback('Einfügen ergänzt die vorhandenen Sperrflächen.');
  };
  $('zoneDelete').onclick=()=>{
    const list=templates(),i=$('zoneSaved').selectedIndex,name=list[i]?.name;
    if(!name)return;
    if(pendingDelete!==name){
      pendingDelete=name;$('zoneDelete').title='Löschen bestätigen';
      return feedback('„'+name+'“ löschen? Zum Bestätigen nochmals auf den Papierkorb klicken.');
    }
    list.splice(i,1);localWrite(cache,list);pendingDelete=null;showLibrary(i);
    feedback(templates().some(v=>v.name===name)?'Löschen fehlgeschlagen.':'Vorlage gelöscht.');
  };
  $('zoneLoad').onclick=()=>{
    const s=getStock(),template=templates()[$('zoneSaved').selectedIndex];
    if(!template)return;
    const incoming=template.zones;
    if(incoming.length+s.zones.length>250)return feedback('Höchstens 250 Sperrflächen je Plattenformat.');
    if(incoming.some(z=>!validZone(z,s.w,s.h)))return feedback('Die Vorlage passt nicht auf diese Platte. Es wurde nichts übernommen.');
    const at=s.zones.length;
    s.zones.push(...structuredClone(incoming));
    refresh(at);feedback('Sperrflächen eingefügt. Prüfe Lage und Abstand vor der Übernahme.');
  };
  $('zoneCopy').onclick=()=>{
    const {zones,w,h}=getStock(),z=structuredClone(zones[index]),b=G.box(G.zoneRing(z));
    const dx=b.w+Math.max(3,zoneGap(z)),dy=b.h+Math.max(3,zoneGap(z));
    if(b.r+dx<=w)z.x+=dx;
    else if(b.b+dy<=h)z.y+=dy;
    else if(z.x>=dx)z.x-=dx;
    else if(z.y>=dy)z.y-=dy;
    else{z.x=w-b.r;z.y=h-b.b;}
    z.x=Math.max(0,z.x);z.y=Math.max(0,z.y);
    append(z,false);
  };
  function flip(vertical){
    const {w,h,zones}=getStock(),z=zones[index],b=G.box(G.zoneRing(z));
    if(vertical)z.y=Math.max(0,h-b.b);
    else z.x=Math.max(0,w-b.r);
    z.angle=-(z.angle||0);
    if(z.shape==='polygon')z.points=z.points.map(([x,y])=>vertical?[x,1-y]:[1-x,y]);
    refresh();
  }
  $('zoneFlipX').onclick=()=>flip(false);
  $('zoneFlipY').onclick=()=>flip(true);
  function polygon(pts){
    const {l:x,t:y,w,h}=G.box(pts);
    if(w<.001||h<.001)return;
    return {shape:'polygon',x,y,w,h,angle:0,points:pts.map(([a,b])=>[(a-x)/w,(b-y)/h])};
  }
  function finishPoly(){
    if(!poly||poly.length<3)return;
    const z={type:'Spannvorrichtung',height:20,...polygon(poly)},s=getStock();
    if(!validZone(z,s.w,s.h))return fail('Ungültiges Polygon. Überprüfe, ob sich Kanten überkreuzen oder Punkte doppelt vorkommen.');
    poly=null;append(z);
  }
  $('zoneFinish').onclick=finishPoly;
  $('zoneBack').onclick=()=>{poly.pop();paint();};
  $('zoneCancel').onclick=()=>{poly=null;paint();};
  function local(e){
    const {w,h}=getStock();
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return {x:clamp(mm(p.x),0,w),y:clamp(mm(p.y),0,h)};
  }
  svg.onpointerdown=e=>{
    if(drag||!e.isPrimary||e.button!==0||e.target===svg)return;
    const target=e.target.closest('[data-zone]');
    const start=local(e);
    if(poly||(!target&&$('zoneNewShape').value==='polygon'&&!$('addZone').disabled)){
      e.preventDefault();
      const p=[start.x,start.y];
      poly??=[];
      if(poly.length>2&&G.sq(poly[0],p)<=(unit*9)**2)return finishPoly();
      if(poly.length>=256)return fail('Maximal 256 Eckpunkte. Bitte schließe das Polygon.');
      if(!poly.length||G.sq(p,poly.at(-1))>1e-10)poly.push(p);
      paint();return;
    }
    if(!target&&$('addZone').disabled)return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    const original=index;
    if(target)refresh(+target.dataset.zone);
    const z=target?getStock().zones[index]:null;
    const ring=z&&G.zoneRing(z);
    drag={id:e.pointerId,start,original,z,old:z&&{...z},ring,bounds:ring&&G.box(ring),
      resize:e.target.classList.contains('zoneGrip'),vertex:e.target.dataset.vertex};
  };
  svg.onpointermove=e=>{
    const p=local(e);
    $('zoneXY').textContent='X '+fmt(p.x,1)+' · Y '+fmt(p.y,1);
    if(poly){paint(p);return;}
    if(!drag||drag.id!==e.pointerId)return;
    const {w,h,zones}=getStock(),{start,old,resize,bounds,vertex}=drag;
    const dx=p.x-start.x,dy=p.y-start.y;
    if(!old){
      if(Math.abs(dx)<.001||Math.abs(dy)<.001)return;
      if(!drag.z){
        drag.z={type:'Spannvorrichtung',shape:$('zoneNewShape').value,height:20};
        suggested.add(drag.z);zones.push(drag.z);index=zones.length-1;
        controls();
      }
      let width=mm(Math.abs(dx)),length=mm(Math.abs(dy));
      if(drag.z.shape==='circle')width=length=Math.min(width,length);
      Object.assign(drag.z,{x:dx<0?Math.max(0,start.x-width):start.x,y:dy<0?Math.max(0,start.y-length):start.y,w:width,h:length});
    }else if(vertex!=null){
      const pts=drag.ring.slice();pts[+vertex]=[p.x,p.y];
      const next=polygon(pts);if(next)Object.assign(drag.z,next);
    }else if(resize){
      if(!old.angle&&old.shape!=='circle'){
        drag.z.w=clamp(mm(old.w+dx),.001,w-old.x);
        drag.z.h=clamp(mm(old.h+dy),.001,h-old.y);
      }else{
        const factor=clamp(1+(dx*bounds.w+dy*bounds.h)/(bounds.w**2+bounds.h**2),
          .001/Math.min(old.w,old.h),Math.min((w-old.x)/bounds.w,(h-old.y)/bounds.h));
        drag.z.w=old.w*factor;drag.z.h=old.h*factor;
      }
    }else{
      drag.z.x=clamp(mm(old.x+dx),0,Math.max(0,w-bounds.w));
      drag.z.y=clamp(mm(old.y+dy),0,Math.max(0,h-bounds.h));
    }
    for(const key of ['x','y','w','h','angle'])$(key+index).value=mm(drag.z[key]||0);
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
    poly=null;
    const stock=getStock();
    $('zoneGhost').innerHTML=result&&stock.id===sheetInfo(sheet).id?
      current().map(a=>`<path d="${a.s.svgPath||pathD(a.s.rings)}" fill="var(--blue)" fill-opacity=".12" stroke="var(--dim)" stroke-opacity=".48"
        vector-effect="non-scaling-stroke" fill-rule="evenodd" transform="translate(${a.x} ${a.y})"/>`).join(''):'';
    refresh(at);
  }
  showLibrary();load(first);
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
