/* Transactional editing of planned placements. Shapes are shared, placements
   are copied. History belongs to the project tab and expires with its plan. */
const manualRedoStacks=new WeakMap();
let manualPicked=[],manualSnap=localRead('magnet',true)!==false;
function manualSelection(){
  if(!focus||mode!=='plan'||!current().includes(focus))return manualPicked=[];
  if(!manualPicked.includes(focus))return manualPicked=[focus];
  const items=new Set(current());
  return manualPicked=manualPicked.filter(a=>items.has(a));
}
function manualSelect(L){
  manualPicked=L;focus=L.at(-1)||null;selected=focus?.id??-1;
}
function manualCapture(ids=[]){
  const copy={dimensions:result.dimensions?.slice(),...(result.review?{review:true}:{}),sheets:result.sheets.map(L=>L.map(a=>({...a}))),missing:result.missing,stockIds:result.stockIds.slice()};
  return {sheet,previousPlan:copy,selectedIndices:manualSelection().map(a=>current().indexOf(a)),
    quantities:[...new Set(ids)].map(id=>[id,parts[id].qty,parts[id].on])};
}
function manualRedoStack(){
  if(!manualRedoStacks.has(historyStack))manualRedoStacks.set(historyStack,[]);
  return manualRedoStacks.get(historyStack);
}
function manualClearRedo(){manualRedoStack().length=0;}
function manualRemember(previous){
  manualClearRedo();historyStack.push(previous);
  if(historyStack.length>60)historyStack.shift();
  clearSearch();delete result.remnants;changed=true;
}
function manualUndo(redo){
  if(mode!=='plan'||!result||gesture||worker||batch)return;
  const stack=manualRedoStack(),from=redo?stack:historyStack,to=redo?historyStack:stack;
  if(!from.length)return;
  const previous=from.pop();
  to.push(manualCapture(previous.quantities?.map(([id])=>id)));
  for(const [id,qty,on] of previous.quantities||[])Object.assign(parts[id],{qty,on});
  result=previous.previousPlan;
  if(sheet!==previous.sheet)resetView();
  sheet=previous.sheet;
  manualSelect((previous.selectedIndices||[]).map(i=>current()[i]).filter(Boolean));
  changed=true;clearSearch();render();
}
function manualBox(L){
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
  for(const a of L){
    const box=a.s.tr;
    x=Math.min(x,a.x+box.l);y=Math.min(y,a.y+box.t);
    r=Math.max(r,a.x+box.r);b=Math.max(b,a.y+box.b);
  }
  return {x,y,r,b,w:r-x,h:b-y,cx:(x+r)/2,cy:(y+b)/2};
}
function manualValid(L,moved,rigid=false){
  const board=sheetInfo(sheet),picked=new Set(L);
  const items=current().filter(a=>!picked.has(a)).concat(zoneShapes(board));
  const options={...cfg,w:board.w,h:board.h};
  for(const a of moved){
    if(!G.valid(a.s,a.x,a.y,items,options))return false;
    if(!rigid)items.push(a);
  }
  return true;
}
function manualCanEdit(L){
  if(!L.length||worker||batch||gesture)return false;
  if(L.some(a=>a.locked)){toast('Zuerst die Fixierung der Auswahl lösen.');return false;}
  return true;
}
const manualCollision='Die Position verletzt den Rand, einen Abstand oder eine Sperrfläche.';
function manualCommit(L,next){
  if(!manualCanEdit(L))return false;
  if(!manualValid(L,next)){toast(manualCollision);return false;}
  if(next.every((a,i)=>Math.abs(a.x-L[i].x)+Math.abs(a.y-L[i].y)<1e-8&&a.angle===L[i].angle))return true;
  manualRemember(manualCapture());
  next.forEach((a,i)=>Object.assign(L[i],a));render();return true;
}
function manualPointerStart(e,a){
  const list=manualSelection(),extend=e.ctrlKey||e.metaKey;
  if(extend&&list.includes(a)){
    manualSelect(list.filter(q=>q!==a));tools();draw();return;
  }
  const moving=extend||list.includes(a)?list.filter(q=>q!==a).concat(a):[a];
  manualSelect(moving);
  if(!moving.some(q=>q.locked)){
    const old=moving.map(q=>({...q})),others=current().filter(q=>!moving.includes(q)),board=sheetInfo(sheet);
    Object.assign(gesture,{moving:a,members:moving,old,bounds:manualBox(old),board,
      anchors:others.concat(zoneShapes(board)),before:manualCapture()});
  }
  tools();draw();
}
function manualDrag(g,dx,dy,alt){
  const {board,bounds:b,old}=g;
  const lo=cfg.margin;
  dx=Math.max(lo-b.x,Math.min(board.w-lo-b.r,dx));
  dy=Math.max(lo-b.y,Math.min(board.h-lo-b.b,dy));
  const move=(u,v)=>old.map(a=>({...a,x:a.x+u,y:a.y+v}));
  let next=move(dx,dy);
  g.guides=[];
  if(manualSnap&&!alt){
    let x,y;
    const threshold=Math.min(10,6/view.scale);
    const aim=(delta,line,axis)=>{
      if(Math.abs(delta)>threshold)return;
      const best=axis?y:x;
      if(best&&Math.abs(best.delta)<=Math.abs(delta))return;
      if(axis)y={delta,line,axis};else x={delta,line,axis};
    };
    aim(lo-b.x-dx,lo,0);aim(board.w-lo-b.r-dx,board.w-lo,0);
    aim(lo-b.y-dy,lo,1);aim(board.h-lo-b.b-dy,board.h-lo,1);
    const a=manualBox(next);
    for(const c of g.anchors){
      const d=manualBox([c]),gap=cfg.gap+(c.s.clearance||0);
      aim(d.x-a.x,d.x,0);aim(d.r-a.r,d.r,0);aim(d.cx-a.cx,d.cx,0);
      aim(d.x-gap-a.r,d.x-gap,0);aim(d.r+gap-a.x,d.r+gap,0);
      aim(d.y-a.y,d.y,1);aim(d.b-a.b,d.b,1);aim(d.cy-a.cy,d.cy,1);
      aim(d.y-gap-a.b,d.y-gap,1);aim(d.b+gap-a.y,d.b+gap,1);
    }
    const candidates=x&&y?[[x,y],...[x,y].sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)).map(v=>[v])]:x||y?[[x||y]]:[];
    for(const guides of candidates){
      const attempt=move(dx+(guides.includes(x)?x.delta:0),dy+(guides.includes(y)?y.delta:0));
      if(manualValid(g.members,attempt,true)){next=attempt;g.guides=guides;break;}
    }
  }
  g.invalid=!manualValid(g.members,next,true);
  next.forEach((a,i)=>Object.assign(g.members[i],{x:a.x,y:a.y}));
}
function manualOverlay(src,L,px){
  if(src||!gesture?.guides?.length)return '';
  const b=gesture.board;
  return '<g stroke="var(--blue)" stroke-dasharray="'+px(5)+' '+px(3)+'" stroke-width="'+px(1.3)+'" pointer-events="none">'+
    gesture.guides.map(g=>'<path d="'+(g.axis?'M0 '+g.line+' H'+b.w:'M'+g.line+' 0 V'+b.h)+'"/>').join('')+'</g>';
}
function manualEnd(g,cancel){
  if(g.invalid||cancel){
    g.old.forEach((a,i)=>Object.assign(g.members[i],{x:a.x,y:a.y}));
    if(g.invalid&&!cancel)toast('Abstand unterschritten. Auswahl zurückgesetzt.');
  }else if(g.drag&&g.members.some((a,i)=>a.x!==g.old[i].x||a.y!==g.old[i].y))manualRemember(g.before);
}
function manualRotate(){
  const L=manualSelection();
  if(!manualCanEdit(L)||rotationStep(focus)===360)return;
  if(L.length>1){manualPosition(L);return;}
  const a=focus,b=G.shape(parts[a.id],(a.angle+rotationStep(a))%360,cfg.holes);
  const source=manualBox([a]),target=manualBox([{s:b,x:0,y:0}]),board=sheetInfo(sheet);
  const x=source.cx-target.cx,y=source.cy-target.cy;
  const clamp=(v,min,max)=>Math.max(cfg.margin-min,Math.min(max-cfg.margin,v));
  for(let [u,v] of [[clamp(x,target.x,board.w-target.r),clamp(y,target.y,board.h-target.b)],[a.x,a.y]]){
    if(!fits(b,u,v,a))continue;
    return manualCommit(L,[{...a,s:b,x:u,y:v,angle:b.angle}]);
  }
  toast('Zum Drehen fehlt hier der Platz.');
}
function manualLock(){
  const L=manualSelection().filter(a=>!a.filler);
  if(!L.length)return;
  const value=!L.every(a=>a.locked);
  manualRemember(manualCapture());
  for(const a of L)a.locked=value;
  render();
}
function manualPosition(L=manualSelection()){
  if(!manualCanEdit(L))return;
  const b=manualBox(L),group=L.length>1,board=sheetInfo(sheet);
  const a=L[0],digits=x=>Math.round(x*1e4)/1e4;
  dialog(group?'Gruppe positionieren':'Position · '+parts[a.id].name,
    '<div id="positionPane"><div class="manualIntro"><b>'+L.length+' ×</b> <span id="positionSize"></span></div>'+
    '<div class="manualFields">'+field('manualX','X von links (mm)',digits(b.x))+
    field('manualY','Y von oben (mm)',digits(b.y))+field('manualAngle',group?'Drehung um (°)':'Winkel (°)',group?0:digits(a.angle))+'</div>'+
    flag('manualBottom','Y ab Unterkante',false)+
    '<p class="muted">Die Koordinaten beziehen sich auf das umschließende Rechteck. Positive Winkel drehen im Uhrzeigersinn. Drehvorgaben für einzelne Teile und die Maserung bleiben erhalten.</p>'+
    '<p id="manualError" role="status"></p></div>',[['Abbrechen'],['Übernehmen',null,'primary']]);
  const button=$('modalButtons').querySelector('.primary');
  // Keep the full geometric precision of values that were never edited.
  const values={manualX:b.x,manualY:b.y,manualAngle:group?0:a.angle};
  function value(k){return values[k]??readNum(k);}
  function moved(){
    const x=value('manualX'),y=value('manualY'),input=value('manualAngle');
    if(![x,y,input].every(Number.isFinite))throw Error('Bitte alle drei Zahlen eingeben.');
    const delta=input%360-(group?0:a.angle),rad=delta*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
    const rotated=L.map(q=>{
      const angle=Math.round((((q.angle+delta)%360)+360)%360*1e8)/1e8%360;
      const limit=parts[q.id].step||(cfg.step>=180?cfg.step:0);
      if(limit&&angle%limit!==0)throw Error('Teil '+code(q.id)+(limit===360?' ist gegen Drehung gesperrt.':' erlaubt Drehungen in '+limit+'°-Schritten.'));
      const shape=G.shape(parts[q.id],angle,cfg.holes);
      // The first source vertex retains the same index after rotation.
      const u=q.x+q.s.rings[0][0][0]-b.cx,v=q.y+q.s.rings[0][0][1]-b.cy;
      return {...q,angle,s:shape,x:c*u-s*v-shape.rings[0][0][0],y:s*u+c*v-shape.rings[0][0][1]};
    });
    const bb=manualBox(rotated),top=$('manualBottom').checked?board.h-y-bb.h:y;
    $('positionSize').textContent=fmt(bb.w,3)+' × '+fmt(bb.h,3)+' mm · Platte '+(sheet+1);
    return rotated.map(q=>({...q,x:q.x-bb.x+x,y:q.y-bb.y+top}));
  }
  function preview(){
    button.disabled=true;
    try{
      const next=moved();
      if(!manualValid(L,next))throw Error(manualCollision);
      $('manualError').textContent='';button.disabled=false;
      return next;
    }catch(error){$('manualError').textContent=error.message;}
  }
  $('manualBottom').onchange=()=>{
    try{
      const h=manualBox(moved()).h;
      values.manualY=board.h-h-value('manualY');
      $('manualY').value=digits(values.manualY);
    }catch{}
    $('manualY').parentNode.firstChild.textContent=$('manualBottom').checked?'Y von unten (mm)':'Y von oben (mm)';
    preview();
  };
  $('positionPane').oninput=e=>{if(e.target.id!=='manualBottom'){delete values[e.target.id];preview();}};
  button.onclick=()=>{const next=preview();if(next){modal.close();manualCommit(L,next);}};
  preview();$('manualX').select();
}
function manualAlign(){
  const L=manualSelection();
  if(!manualCanEdit(L)||L.length<2)return;
  const b=manualBox(L);
  const options=[
    ['l','Links','M4 3v18M8 5h12v5H8zM8 14h7v5H8z'],
    ['cx','Mittig','M12 2v3M4 5h16v5H4zM12 10v4M7 14h10v5H7zM12 19v3'],
    ['r','Rechts','M20 3v18M4 5h12v5H4zM9 14h7v5H9z'],
    ['t','Oben','M3 4h18M5 8h5v12H5zM14 8h5v7h-5z'],
    ['cy','Mitte','M2 12h3M5 4h5v16H5zM10 12h4M14 7h5v10h-5zM19 12h3'],
    ['b','Unten','M3 20h18M5 4h5v12H5zM14 9h5v7h-5z']
  ];
  dialog('Ausrichten und verteilen','<div id="alignPane"><div class="manualIntro"><b>'+L.length+' Teile</b> '+fmt(b.w,2)+' × '+fmt(b.h,2)+' mm</div>'+
    '<h3>Ausrichten an der Auswahl</h3><div class="alignButtons">'+options.map(([key,label,path])=>'<button data-align="'+key+'"><svg viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+label+'</button>').join('')+
    '</div><h3>Gleiche Abstände</h3><div class="manualGap">'+flag('gapFixed','Abstand vorgeben',L.length===2)+field('gapManual','Abstand in mm',cfg.gap)+'</div>'+
    '<div class="alignButtons alignGap"><button data-align="x">'+icon('gaps')+'Waagerecht</button><button data-align="y">'+icon('gaps')+'Senkrecht</button></div>'+
    '<small class="muted" id="gapHelp"></small><p id="manualError" role="status"></p></div>',[['Schließen']]);
  function sync(){
    const fixed=$('gapFixed').checked;
    $('gapManual').disabled=!fixed;
    $('gapHelp').textContent=fixed?'Das erste Teil bleibt an seiner Position. Die Abstände gelten für die umschließenden Rechtecke.':
      'Die beiden äußeren Teile bleiben an ihrer Position. Die übrigen Teile werden gleichmäßig dazwischen verteilt.';
    $('manualError').textContent='';
  }
  $('gapFixed').disabled=L.length===2;
  $('gapFixed').onchange=sync;sync();
  for(const btn of $('alignPane').querySelectorAll('[data-align]')){
    btn.onclick=()=>{
      const k=btn.dataset.align;
      const next=L.map(q=>({...q}));
      if(k==='x'||k==='y'){
        const size=k==='x'?'w':'h';
        const sorted=next.map(q=>({q,bb:manualBox([q])})).sort((a,b)=>a.bb[k]-b.bb[k]);
        const total=sorted.reduce((sum,a)=>sum+a.bb[size],0);
        const gap=$('gapFixed').checked?readNum('gapManual'):(b[size]-total)/(L.length-1);
        if(!Number.isFinite(gap)||gap<cfg.gap-1e-7){
          $('manualError').textContent='Nicht genügend Platz. Der Abstand muss mindestens '+fmt(cfg.gap,3)+' mm betragen.';return;
        }
        let pos=b[k];for(const {q,bb} of sorted){q[k]+=pos-bb[k];pos+=bb[size]+gap;}
      }else for(const q of next){
        const bb=manualBox([q]);
        const key=k==='l'?'x':k==='t'?'y':k;
        if(k==='l'||k==='r'||k==='cx')q.x+=b[key]-bb[key];
        else q.y+=b[key]-bb[key];
      }
      if(!manualValid(L,next)){$('manualError').textContent=manualCollision;return;}
      modal.close();manualCommit(L,next);
    };
  }
}
function manualTransfer(){
  const L=manualSelection();
  if(!manualCanEdit(L))return;
  const available=result.stockIds.map((id,i)=>i).filter(i=>i!==sheet&&sheetInfo(i).materialId===sheetInfo(sheet).materialId);
  if(!available.length)return toast('Keine weitere belegte Platte mit gleichem Material vorhanden.');
  dialog('Auf andere Platte verschieben',choose('manualTarget','Zielplatte',available.map(i=>{
    const b=sheetInfo(i);
    return [String(i),'Platte '+(i+1)+' · '+fmt(b.w)+' × '+fmt(b.h)+' mm · '+b.material];
  }),String(available[0]))+
    flag('keepCoords','Aktuelle Positionen beibehalten',false)+
    '<p class="muted">Ohne feste Positionen werden die gewählten Teile automatisch auf der Zielplatte verteilt. Die dort liegenden Teile bleiben an ihrem Platz.</p>',
    [['Abbrechen'],['Verschieben',()=>{
      const target=Number($('manualTarget').value);
      if($('keepCoords').checked)manualInstall(L,'move',target,L);
      else manualPack('move',target);
    },'primary']]);
}
function manualRemoveExtras(){
  const L=manualSelection().filter(a=>a.filler);
  if(!L.length)return;
  const prev=manualCapture(),next=encodePlan(),relink=dimensions.track(next);
  next.sheets[sheet]=next.sheets[sheet].filter((a,i)=>!L.includes(current()[i]));
  manualRenumber(next,parts);relink();
  try{
    result=decodePlan(next,parts,cfg);
    manualRemember(prev);manualSelect([]);render();
    toast(L.length===1?'Füllteil entfernt.':L.length+' Füllteile entfernt.');
  }catch(e){toast(e.message);}
}
function manualRenumber(next,items){
  const serial=items.map(p=>p.on?p.qty:0);
  for(const L of next.sheets)for(const a of L)if(a.filler)a.copy=serial[a.id]++;
}
function manualInstall(L,action,target,placed){
  const isCopy=action==='copy',next=encodePlan(),items=parts.map(p=>({...p}));
  const relink=dimensions.track(next);
  const indices=L.map(q=>current().indexOf(q));
  const affected=new Set(),targetList=next.sheets[target];
  const picks=[];
  try{
    if(placed.length!==L.length||indices.includes(-1))throw Error('Die Auswahl hat sich geändert.');
    for(const [j,a] of L.entries()){
      const n=indices[j],orig=next.sheets[sheet][n],{x,y,angle}=placed[j];
      if(!orig||a.id!==placed[j].id)throw Error('Die Zuordnung der Auswahl fehlt.');
      const row=Object.assign(isCopy?{...orig}:orig,{x,y,angle});
      if(isCopy||action==='move'){
        if(isCopy){
          delete row.locked;
          if(!row.filler){affected.add(a.id);row.copy=items[a.id].qty++;}
        }
        picks.push(targetList.length);targetList.push(row);
      }else{
        next.sheets[sheet][n]=row;picks.push(n);
      }
    }
    if(action==='move'){
      next.sheets[sheet]=next.sheets[sheet].filter((a,i)=>!indices.includes(i));
      if(!next.sheets[sheet].length){
        next.sheets.splice(sheet,1);if(next.stockIds)next.stockIds.splice(sheet,1);
        if(target>sheet)target--;
      }else if(next.sheets[sheet].every(a=>a.filler))throw Error('Auf der Ausgangsplatte würden nur Füllteile bleiben. Bitte zuerst die Füllteile entfernen.');
    }
    if(isCopy)manualRenumber(next,items);
    relink(next.sheets.length<result.sheets.length?sheet:-1);
    const verified=decodePlan(next,items,cfg),prev=manualCapture(affected);
    for(const id of affected)parts[id].qty=items[id].qty;
    result=verified;manualRemember(prev);
    if(sheet!==target||action==='move')resetView();
    sheet=target;manualSelect(picks.map(i=>current()[i]));render();
    toast(isCopy?'Duplikate platziert. Stückzahlen aktualisiert.':action==='move'?'Auswahl verschoben.':'Auswahl neu angeordnet. Andere Positionen blieben unverändert.');
  }catch(e){toast(e.message,5000);}
}
// The partial solver sees exactly one physical board. Only movable copies
// become jobs; all other placements, including extras, are temporary locks.
function manualPack(action='optimize',target=sheet){
  const L=manualSelection();
  if(!L.length||worker||batch||gesture)return;
  if(action!=='copy'&&!manualCanEdit(L))return;
  if(action==='copy'&&count()+fillerCount()+L.length>(fillerCount()?groups099.limit:groups099.max))
    return toast(fillerCount()?'Maximal 500 Teile einschließlich Füllteilen.':'Bitte höchstens 5.000 Teile auswählen.');
  if(work.protect&&cfg.gap<toolDiameter())return toast('Der Teileabstand ist kleiner als der Werkzeugdurchmesser.');
  const stock=sheetInfo(target),settings=runOptions();
  settings.seedSheets=[stock.id];settings.fillOnly=true;settings.fillPage=0;
  settings.stocks=[{...stock,qty:1}];settings.locks=[];
  const input=parts.map(p=>({w:p.w,h:p.h,qty:0,rings:[],protect099:p.protect099,envelope099:p.envelope099,curves:p.curves,step:p.step||0,materialId:p.materialId||work.defaultMat}));
  const add=q=>{const p=input[q.id];p.rings=parts[q.id].rings;return p.qty++;};
  for(const q of result.sheets[target]){
    if(action==='optimize'&&L.includes(q))continue;
    settings.locks.push({id:q.id,copy:add(q),sheet:0,stockId:stock.id,x:q.x,y:q.y,angle:q.angle});
  }
  const copies=L.map(add);
  const caption=action==='copy'?'Duplikate werden platziert':action==='move'?'Zielplatte wird belegt':'Auswahl wird optimiert';
  startPacking(settings,true,input,caption,raw=>{
    endWork();
    const best=raw.plans?.find(p=>!p.missing.length&&p.sheets.length===1&&p.stockIds[0]===stock.id);
    if(!best)return toast('Keine vollständige Belegung gefunden. Der Plan bleibt unverändert.',5000);
    const placed=L.map((a,i)=>best.sheets[0].find(v=>v.id===a.id&&v.copy===copies[i]&&!v.locked));
    if(placed.some(q=>!q))return toast('Unvollständige Auswahl. Der Plan bleibt unverändert.');
    manualInstall(L,action,target,placed);
  });
}
icons.manMagnet='M3 4v9a9 9 0 0 0 18 0V4h-5v9a4 4 0 0 1-8 0V4H3M3 8h5m8 0h5';
icons.manCopy='M8 8h12v13H8zM15 5V3H4v13h1';
icons.manDots='M4 12h1m6.5 0h1m6.5 0h1';
icons.manLock='M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3';
icons.manRedo='M15 5l6 6-6 6 6-6H10a6 6 0 0 0-6 6v2';
$('undo').title='Rückgängig · Strg + Z';
$('undo').insertAdjacentHTML('afterend',
  '<button class="icon" id="redo" title="Wiederholen · Strg + Y" aria-label="Wiederholen">'+icon('manRedo')+'</button>'+
  '<button class="icon" id="manualSnap" title="Magnetfang · Alt zum vorübergehenden Deaktivieren" aria-label="Magnetfang">'+icon('manMagnet')+'</button>');
$('redo').onclick=()=>manualUndo(true);
$('manualSnap').onclick=()=>{
  manualSnap=!manualSnap;localWrite('magnet',manualSnap);tools();
  toast(manualSnap?'Magnetfang aktiv. Alt beim Ziehen hebt den Fang vorübergehend auf.':'Magnetfang aus.');
};
function manualQuick(src){
  $('redo').disabled=src||!manualRedoStack().length;
  $('manualSnap').disabled=src;
  $('manualSnap').classList.toggle('on',manualSnap&&!src);
  $('manualSnap').setAttribute('aria-pressed',String(manualSnap));
  manualCloseMenu();
  const L=manualSelection(),q=$('quick');
  q.hidden=!L.length;
  if(!L.length)return;
  const regular=L.filter(a=>!a.filler),locked=L.some(a=>a.locked),allLocked=regular.every(a=>a.locked);
  const title=L.length>1?L.length+' ausgewählt':(focus.filler?'F · ':'')+parts[focus.id].name+' · '+fmt(focus.angle,3)+'°';
  q.innerHTML='<span class="ellipsis" title="'+esc(title)+'">'+esc(title)+'</span>'+
    '<button id="manualPosition" title="Position und Winkel" aria-label="Position und Winkel">'+icon('target')+'<span>Position</span></button>'+
    (L.length>1?'<button id="manualAlign" title="Ausrichten und verteilen" aria-label="Ausrichten und verteilen">'+icon('gaps')+'</button>':'')+
    '<button id="lock" title="'+(allLocked?'Fixierung aufheben':'Position bei neuer Suche beibehalten')+'">'+(allLocked?'Lösen':'Fixieren')+'</button>'+
    '<button id="turn" title="Drehen · R" aria-label="Drehen">'+icon('rotate')+'<span>'+rotationStep(focus)+'°</span></button>'+
    '<button id="manualMore" title="Weitere Aktionen · Rechtsklick" aria-label="Weitere Aktionen" aria-haspopup="menu">'+icon('manDots')+'</button>'+
    '<button id="deselect" title="Auswahl aufheben" aria-label="Auswahl aufheben">'+icon('x')+'</button>';
  $('manualPosition').disabled=locked;$('manualPosition').onclick=()=>manualPosition();
  if($('manualAlign')){$('manualAlign').disabled=locked;$('manualAlign').onclick=manualAlign;}
  $('lock').hidden=!regular.length;$('lock').onclick=manualLock;
  $('turn').hidden=L.length>1;$('turn').disabled=locked||rotationStep(focus)===360;$('turn').onclick=manualRotate;
  $('manualMore').onclick=()=>{
    const r=$('manualMore').getBoundingClientRect();
    manualMenu(r.right-236,r.bottom+4);
  };
  $('deselect').onclick=()=>{manualSelect([]);render();};
}
function manualCloseMenu(){$('manualMenu')?.remove();}
function manualMenu(x,y){
  manualCloseMenu();
  const L=manualSelection();if(!L.length)return;
  const mult=L.length>1,regular=L.filter(a=>!a.filler),hasFiller=L.some(a=>a.filler);
  const locked=L.some(a=>a.locked),p=parts[focus.id];
  const options=[
    ['position','target','Position und Winkel',()=>manualPosition(),locked],
    ['align','gaps','Ausrichten und verteilen',manualAlign,!mult||locked],
    ['optimize','nest','Auswahl optimieren',()=>manualPack(),locked],
    ['move','layers','Auf andere Platte verschieben',manualTransfer,result.sheets.length<2||locked],
    ['copy','manCopy','Duplizieren',()=>manualPack('copy')],
    ['lock','manLock',regular.every(a=>a.locked)?'Fixierung lösen':'Auswahl fixieren',manualLock,!regular.length],
    ['fill','inset','Als Füllteil verwenden',()=>fillDialog(p.id),mult],
    ...(hasFiller?[['remove','trash',mult?'Füllteile entfernen':'Füllteil entfernen',manualRemoveExtras]]:[]),
    ['library','library','In Bibliothek speichern',()=>saveLibraryPart(p.id),mult],
    ['properties','sliders','Eigenschaften',()=>properties(p),mult]
  ];
  const menu=document.createElement('div');
  menu.id='manualMenu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Auswahl bearbeiten');
  menu.innerHTML='<strong class="ellipsis">'+(mult?L.length+' Teile ausgewählt':esc(code(p.id)+' · '+p.name))+'</strong>';
  for(const [key,glyph,title,action,disabled] of options){
    const button=document.createElement('button');button.setAttribute('role','menuitem');
    button.disabled=!!disabled;button.innerHTML=icon(glyph)+title;button.dataset.manual=key;
    button.onclick=()=>{manualCloseMenu();action();};menu.append(button);
  }
  document.body.append(menu);
  menu.style.top=Math.max(6,Math.min(y,innerHeight-menu.offsetHeight-6))+'px';
  menu.style.left=Math.max(6,Math.min(x,innerWidth-menu.offsetWidth-6))+'px';
  const actions=Array.from(menu.querySelectorAll('button:enabled'));
  actions[0]?.focus({preventScroll:true});
  menu.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape'||e.key==='Tab'){manualCloseMenu();$('manualMore')?.focus();return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      actions[(actions.indexOf(document.activeElement)+actions.length+(e.key==='ArrowUp'?-1:1))%actions.length].focus();
    }
  };
}
stage.addEventListener('contextmenu',e=>{
  if(mode!=='plan'||gesture||worker||batch||e.defaultPrevented)return;
  const a=current()[e.target.closest('[data-piece]')?.dataset.piece];
  if(!a)return;
  e.preventDefault();
  if(!manualSelection().includes(a))manualSelect([a]);
  render();manualMenu(e.clientX,e.clientY);
});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#manualMenu'))manualCloseMenu();},true);
window.addEventListener('resize',manualCloseMenu);
window.addEventListener('blur',manualCloseMenu);
function manualKey(e){
  if(mode!=='plan'||!result)return false;
  const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey,L=manualSelection();
  if(ctrl&&k==='a'&&current().length){manualSelect(current().slice());render();}
  else if(!L.length)return false;
  else if(ctrl&&k==='d')manualPack('copy');
  else if(e.key==='Delete'&&L.some(a=>a.filler))manualRemoveExtras();
  else if(k==='f10'&&e.shiftKey)$('manualMore').click();
  else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)&&!ctrl&&!e.target.closest('button')){
    const delta=e.shiftKey?10:(e.altKey?0.1:1);
    const dx=e.key==='ArrowLeft'?-delta:e.key==='ArrowRight'?delta:0;
    const dy=e.key==='ArrowUp'?-delta:e.key==='ArrowDown'?delta:0;
    manualCommit(L,L.map(a=>({...a,x:a.x+dx,y:a.y+dy})));
  }else return false;
  e.preventDefault();return true;
}
