/* Interactive plan and drawing view. All pointer coordinates are converted to mm. */
const round=n=>Math.round(n*1e5)/1e5;
const pathD=rings=>rings.map(r=>'M'+r.map(([x,y])=>round(x)+' '+round(y)).join('L')+'Z').join('');
const srcCache=new WeakMap();
function labelAnchor(o,rings,w,h){
  if(srcCache.has(o))return srcCache.get(o);
  let best=[w*.5,h*.5],dist=-1;
  for(let i=0;i<9;i++)for(let j=0;j<9;j++){
    const x=(i+.5)*w/9,y=(j+.5)*h/9;
    if(!G.contains(rings,x,y))continue;
    let d=Infinity;
    for(const r of rings){let a=r.at(-1);for(let p of r){d=Math.min(d,G.pointSeg(x,y,...a,...p));a=p;}}
    const q=d*(1-.45*((x/w-.5)**2+(y/h-.5)**2));
    if(q>dist){best=[x,y,Math.sqrt(d)];dist=q;}
  }
  srcCache.set(o,best);return best;
}
function draw(){
  const W=stage.clientWidth,H=stage.clientHeight;
  if(!W||!H)return;
  const src=mode==='source',f=files[file],L=current();
  const bb=src?f?.bb:{l:0,t:0,w:sheetInfo(sheet).w,h:sheetInfo(sheet).h};
  stage.setAttribute('viewBox',`0 0 ${W} ${H}`);
  let canShow=src?!!f:!!(result&&L.length);
  $('empty').hidden=canShow;
  stage.classList.toggle('lasso',src&&tool==='lasso');stage.classList.toggle('pan',src&&tool==='pan');
  $('pct').textContent=fmt(zoom*100,0)+' %';
  $('zoom').hidden=!canShow;$('hint').hidden=!canShow;
  if(!canShow){
    stage.replaceChildren();
    const [title,msg,action,btn]=!files.length?['CAD-Dateien laden','Lade DWG, DXF, STEP, STP oder SVG oder ziehe die Dateien hierher.',openCAD,'Dateien auswählen']:
      !count()?['Werkstücke auswählen','Markiere die gewünschten Teile in der Zeichnung oder in der Teileliste.',()=>setMode('source'),'Zur CAD-Auswahl']:
      !validateSettings()?['Eingaben prüfen',$('invalid').textContent,()=>showPane('right'),'Platte bearbeiten']:
      result?['Kein Teil platziert','Kontrolliere die Werkstückmaße, Drehung und den Randabstand.',()=>showPane('right'),'Platte prüfen']:
      ['Schnittplan berechnen',count()+' Stück für '+fmt(cfg.w)+' × '+fmt(cfg.h)+' mm ausgewählt.',calculate,'Teile anordnen'];
    $('empty').innerHTML=`<h2>${title}</h2><p>${esc(msg)}</p><button class="primary" id="emptyAction">${btn}</button>${!files.length?'<button class="link" id="sample">Beispiel laden</button>':''}`;
    $('emptyAction').onclick=action;if($('sample'))$('sample').onclick=loadDemo;
    return;
  }
  const compact=W<500,edge=compact?33:51,top=compact?88:95,bottom=compact?71:78;
  const offset=src&&isBinaryCAD(f)?39:0;
  const scale=zoom*Math.min(Math.max(32,W-edge-18)/bb.w,Math.max(28,H-top-bottom-offset)/bb.h);
  let ox=(W-bb.w*scale+edge-18)/2+panX,oy=(H-bb.h*scale+top+offset-bottom)/2+panY;
  view={scale,x:ox-bb.l*scale,y:oy-bb.t*scale};
  const px=n=>n/scale,sw=bb.w*scale,sh=bb.h*scale;
  const font=compact?10.5:12,d=compact?14:22,tx=ox-d,ty=oy-d;
  let markup=boardDefs()+`<g fill="none" stroke="var(--measure)" stroke-width="1">
    <path d="M${ox} ${ty-5}v${d+1} M${ox+sw} ${ty-5}v${d+1} M${ox} ${ty}h${sw} M${tx-5} ${oy}h${d+1} M${tx-5} ${oy+sh}h${d+1} M${tx} ${oy}v${sh}"/>
    <path d="M${ox-3} ${ty+3}l6 -6 M${ox+sw-3} ${ty+3}l6 -6 M${tx-3} ${oy+3}l6 -6 M${tx-3} ${oy+sh+3}l6 -6"/>
   </g><g font-size="${font}" fill="var(--dim)" text-anchor="middle" font-family="Mono" stroke="var(--desk)" stroke-width="6" paint-order="stroke" stroke-linejoin="round">
    <text x="${ox+sw/2}" y="${ty+4}">${fmt(bb.w)} mm</text>
    <text transform="translate(${tx+4} ${oy+sh/2}) rotate(-90)">${fmt(bb.h)} mm</text></g>`;
  if(!src){
    markup+=`<rect x="${ox+2}" y="${oy+3}" width="${sw}" height="${sh}" fill="#000" opacity=".22"/>
      <rect x="${ox}" y="${oy}" width="${sw}" height="${sh}" fill="url(#scrap)" stroke="var(--edge)" stroke-width="1.25"/>`;
    const inset=cfg.margin*scale;
    if(inset>=2)markup+=`<rect x="${ox+inset}" y="${oy+inset}" width="${sw-2*inset}" height="${sh-2*inset}" fill="none" stroke="var(--rim)" stroke-dasharray="4 3"/>`;
  }
  markup+=`<g transform="translate(${view.x} ${view.y}) scale(${scale})">`;
  const list=src?f.items:L;
  let i=0;
  for(const a of list){
    const p=src?a:parts[a.id],o=src?p:a.s;
    const chosen=src?selected===p.id:focus===a;
    const enabled=!src||p.on,invalid=!src&&gesture?.moving===a&&gesture.invalid;
    const extra=!src&&a.filler,board=wood&&!src&&!extra;
    const fill=invalid?'#ff8e86':!enabled?'var(--inactive)':extra?'#26DCC3':board?'url(#grain)':p.color[0];
    const stroke=invalid?'#fd3a37':chosen?'#ff8024':!enabled?'var(--measure)':extra?'#08655d':board?'#c7965d':p.color[1];
    const labelColor=!enabled?'var(--muted)':extra?'#093536':board?'#553417':p.color[1];
    if(!o.svgPath)o.svgPath=pathD(o.rings);
    const title=(extra?'Füllteil F':'')+code(p.id)+' · '+p.name+' · '+fmt(o.w)+' × '+fmt(o.h)+' mm'+(src?'':' · '+a.angle+'°');
    markup+=`<g data-piece="${i++}" class="piece" ${extra?'data-filler="true"':''} transform="translate(${a.x} ${a.y})"><title>${esc(title)}</title>
      <path d="${o.svgPath}" fill-rule="evenodd" fill="${fill}" stroke="${stroke}" stroke-width="${px(chosen?3:1.1)}" stroke-linejoin="round"/>`;
    for(const t of src?p.operations:(o.operations||[]))markup+=`<polyline points="${t.points.map(q=>q.join(',')).join(' ')}${t.closed?' '+t.points[0].join(','):''}" fill="none" stroke="${t.operation==='pocket'?'#9d54ef':'#027194'}" stroke-width="${px(1.7)}" pointer-events="none"/>`;
    if(!src&&a.locked)markup+=`<circle cx="${o.w/2}" cy="${o.h/2}" r="${px(10)}" fill="none" stroke="#009872" stroke-width="${px(2.5)}" pointer-events="none"/>`;
    if(labels&&o.w*scale>24&&o.h*scale>18){
      const [x,y,r]=labelAnchor(o,o.rings,o.w,o.h);
      const size=Math.min(13,r*scale*1.14);
      if(size>=8)markup+=`<text x="${x}" y="${y}" dominant-baseline="central" text-anchor="middle" fill="${labelColor}" font-family="Mono" font-size="${px(size)}" pointer-events="none">${extra?'F':''}${code(p.id)}</text>`;
    }
    markup+='</g>';
  }
  if(src)for(const r of f.open)markup+=`<polyline points="${r.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#c73329" stroke-dasharray="${px(5)} ${px(3)}" stroke-width="${px(1.7)}" pointer-events="none"/>`;
  if(gesture?.line)markup+=`<path d="M${gesture.line.map(p=>p.join(' ')).join('L')}Z" stroke="var(--accent)" stroke-width="${px(2)}" fill="var(--accent)" fill-opacity=".12" stroke-dasharray="${px(5)} ${px(3)}" pointer-events="none"/>`;
  stage.innerHTML=markup+overlayShapes(src,L,px)+'</g>';
}
function tools(){
  const src=mode==='source',f=files[file];
  projectionTools(f,src);
  $('plan').classList.toggle('tab',!src);$('source').classList.toggle('tab',src);
  $('labels').classList.toggle('on',labels);$('undo').disabled=src||!historyStack.length;
  const tabs=[['pick','pointer','Auswählen'],['lasso','lasso','Lasso'],['pan','pan','Verschieben']];
  const ns=result?.sheets.length||0;
  $('tools').innerHTML=src&&f?`<select aria-label="CAD-Datei" id="sourceFile">${files.map((v,i)=>`<option value="${i}" ${file===i?'selected':''}>${esc(v.name)}</option>`).join('')}</select>
    <div class="floating">${tabs.map(([k,key,text])=>`<button data-tool="${k}" class="${tool===k?'on':''}" title="${text}" aria-label="${text}">${icon(key)}${k==='pan'?'':`<span>${text}</span>`}</button>`).join('')}</div>
    <div class="floating"><button id="recognize" title="Alle erkannten Teile dieser Datei auswählen" aria-label="Alle erkannten Teile auswählen">${icon('auto')}<span>Alle</span></button></div>`:
    ns&&!src?(ns===1?`<div class="floating static">${icon('layers')}Platte 1 von 1</div>`:`<select aria-label="Platte" id="which">${result.sheets.map((v,i)=>`<option value="${i}" ${sheet===i?'selected':''}>Platte ${i+1} von ${ns}</option>`).join('')}</select>`):'';
  if(ns&&!src)mountFillButton();
  if($('which'))$('which').onchange=e=>{sheet=+e.target.value;selected=-1;focus=null;resetView();render();};
  if($('sourceFile'))$('sourceFile').onchange=e=>selectFile(+e.target.value);
  if($('recognize'))$('recognize').onclick=()=>{f.items.forEach(p=>p.on=true);changedPlan();toast(f.items.length+' Werkstücke erkannt und ausgewählt.');};
  $('tools').querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{tool=b.dataset.tool;tools();draw();});
  $('hint').textContent=src?(tool==='lasso'?'Ganz umfahren · Umschalt fügt hinzu':tool==='pan'?'Ziehen zum Verschieben':'Klick wählt ein Teil an oder ab'):'Ziehen verschiebt Teile · Mausrad zoomt';
  if(!src)plainHint();else $('hint').classList.remove('coordinates');
  $('quick').hidden=!focus||src;
  if(focus&&!src){
    $('quick').innerHTML=`<span class="ellipsis">${focus.filler?'Füllteil · ':''}${esc(parts[focus.id].name)} · ${focus.angle}°</span><button id="lock" title="Position bei neuer Suche beibehalten">${focus.locked?'Lösen':'Fixieren'}</button><button id="turn" title="Drehen" ${focus.locked||rotationStep(focus)===360?'disabled':''}>${icon('rotate')}${rotationStep(focus)===360?'':rotationStep(focus)+'°'}</button><button id="deselect" title="Auswahl aufheben">${icon('x')}</button>`;
    $('lock').hidden=!!focus.filler;$('lock').onclick=lockPart;$('turn').onclick=rotateFocused;$('deselect').onclick=()=>{selected=-1;focus=null;render();};
  }
}
function stats(){
  const list=result?.sheets||[],placed=list.flat().length,used=list.flat().reduce((s,a)=>s+parts[a.id].area,0),total=list.reduce((s,L,i)=>{const b=sheetInfo(i);return s+b.w*b.h;},0);
  let nested=0;for(let L of list)for(let a of L)if(G.host(a,L))nested++;
  const percent=total?used*100/total:0;
  const extras=fillerCount();
  $('stats').innerHTML=statBox('Auslastung',total?fmt(percent,1)+' %':'–',ring(percent))
      +statBox('Platziert',(placed-extras)+' / '+count()+(extras?' <span class="extraCount">+'+extras+' F</span>':''),icon('done'))
      +statBox('In Ausschnitten',nested,icon('inset'))
      +statBox('Platten',list.length,icon('layers'));
  $('export').disabled=!placed;
  const missing=result?.missing||[];
  $('report').innerHTML=missing.length?`<button>${icon('warn')}${missing.length} Teile nicht platziert · Details anzeigen</button>`:'';
}
function render(keepList=false){updateRemnants();validateSettings();renderList(keepList===true);tools();draw();stats();refreshWorkspace();}
$('report').onclick=()=>{
  if(result?.missing.length)dialog('Nicht platzierte Teile','<ul>'+result.missing.map(a=>`<li>${esc(parts[a.id].name)} · ${a.oversize?'zu groß für die nutzbare Fläche':({material:'passendes Material fehlt',stock:'Bestand erschöpft',timeout:'Zeitlimit erreicht'}[a.reason]||'kein Platz auf der Platte gefunden')}</li>`).join('')+'</ul><p>Prüfe Maße, erlaubte Drehungen und zusätzliche Platten. Es werden nur platzierte Teile exportiert.</p>');
};
$('plan').onclick=()=>setMode('plan');$('source').onclick=()=>setMode('source');
$('labels').onclick=()=>{labels=!labels;tools();draw();};
function zoomAt(factor,x=stage.clientWidth/2,y=stage.clientHeight/2){
  if(gesture)return;
  let old=zoom;zoom=Math.max(.35,Math.min(30,zoom*factor));
  const cx=stage.clientWidth/2+(stage.clientWidth<500?7.5:16.5),cy=stage.clientHeight/2+8.5+(mode==='source'&&files[file]&&isBinaryCAD(files[file])?19.5:0);
  panX=(panX+cx-x)*zoom/old+x-cx;panY=(panY+cy-y)*zoom/old+y-cy;draw();
}
$('minus').onclick=()=>zoomAt(1/1.2);$('plus').onclick=()=>zoomAt(1.2);$('fit').onclick=()=>{resetView();draw();};
stage.addEventListener('wheel',e=>{e.preventDefault();const r=stage.getBoundingClientRect();zoomAt(e.deltaY<0?1.15:1/1.15,e.clientX-r.left,e.clientY-r.top);},{passive:false});
new ResizeObserver(draw).observe(stage);
function point(e){
  const r=stage.getBoundingClientRect();return [(e.clientX-r.left-view.x)/view.scale,(e.clientY-r.top-view.y)/view.scale];
}
function remember(a,x,y,s){
  clearSearch();delete result.remnants;historyStack.push({a,x,y,s,sheet});if(historyStack.length>60)historyStack.shift();
  changed=true;
}
function undo(){
  if(!historyStack.length||mode==='source')return;
  delete result.remnants;const last=historyStack.pop();sheet=last.sheet;
  if(last.previousPlan){result=last.previousPlan;focus=null;selected=-1;changed=true;clearSearch();render();return;}
  focus=last.a;
  Object.assign(focus,{x:last.x,y:last.y,s:last.s,angle:last.s.angle});selected=focus.id;changed=true;render();
}
$('undo').onclick=undo;
function rotateFocused(){
  if(!focus||focus.locked||rotationStep(focus)===360||gesture)return;
  const a=focus,b=G.shape(parts[a.id],(a.angle+rotationStep(a))%360,cfg.holes);
  const x=a.x+(a.s.w-b.w)/2,y=a.y+(a.s.h-b.h)/2;
  const clamp=(v,n)=>Math.max(cfg.margin,Math.min(n-cfg.margin,v));
  for(let [u,v] of [[clamp(x,sheetInfo(sheet).w-b.w),clamp(y,sheetInfo(sheet).h-b.h)],[a.x,a.y]]){
    if(!fits(b,u,v,a))continue;
    remember(a,a.x,a.y,a.s);Object.assign(a,{s:b,x:u,y:v,angle:b.angle});render();return;
  }
  toast('Zum Drehen fehlt hier der Platz.');
}
stage.onpointerdown=e=>{
  if(gesture||e.button>1||!$('empty').hidden)return;
  const zone=e.target.closest('[data-obstacle]');
  if(zone&&e.button===0){e.preventDefault();openZones(+zone.dataset.obstacle);return;}
  if(document.activeElement?.tagName==='INPUT')document.activeElement.blur();
  e.preventDefault();stage.setPointerCapture(e.pointerId);
  let el=e.target.closest('[data-piece]'),src=mode==='source',a=el?(src?files[file].items:current())[+el.dataset.piece]:null;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,u:panX,v:panY,start:point(e)};
  if(src&&tool==='lasso'&&e.button===0){gesture.line=[gesture.start];gesture.add=e.shiftKey;return;}
  if(!a||e.button===1||(src&&tool==='pan')){gesture.pan=true;return;}
  if(src)gesture.pick=a;
  else{selected=a.id;focus=a;if(!a.locked)Object.assign(gesture,{moving:a,oldX:a.x,oldY:a.y});tools();draw();}
};
stage.onpointermove=e=>{
  const g=gesture;if(!g||g.id!==e.pointerId)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(Math.abs(dx)+Math.abs(dy)>3)g.drag=true;
  if(g.line){let p=point(e);if(G.sq(g.line.at(-1),p)*view.scale**2>=4)g.line.push(p);}
  else if(g.pan){panX=g.u+dx;panY=g.v+dy;}
  else if(g.moving&&g.drag){
    const a=g.moving;
    a.x=Math.max(cfg.margin,Math.min(sheetInfo(sheet).w-cfg.margin-a.s.w,g.oldX+dx/view.scale));
    a.y=Math.max(cfg.margin,Math.min(sheetInfo(sheet).h-cfg.margin-a.s.h,g.oldY+dy/view.scale));
    g.invalid=!fits(a.s,a.x,a.y,a);
  }
  draw();
};
function finishGesture(e,cancel=false){
  const g=gesture;if(!g||e.pointerId!==g.id)return;
  gesture=null;
  if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
  if(g.moving){
    if(g.invalid||cancel){g.moving.x=g.oldX;g.moving.y=g.oldY;if(g.invalid&&!cancel)toast('Abstand unterschritten. Teil wurde zurückgesetzt.');}
    else if(g.drag)remember(g.moving,g.oldX,g.oldY,g.moving.s);
  }
  if(!cancel){
    if(g.pick&&!g.drag){togglePart(g.pick,!g.pick.on);return;}
    if(g.line&&g.line.length>2){
      const hitTest=G.lasso(g.line);let n=0;
      for(let p of files[file].items){
        const hit=hitTest(p);
        if(hit)n++;
        p.on=hit||g.add&&p.on;
      }
      selected=-1;changedPlan();toast(n+' vollständig umschlossen.');return;
    }
    if(g.pan&&!g.drag){selected=-1;focus=null;}
  }
  render();
}
stage.onpointerup=e=>finishGesture(e);stage.onpointercancel=e=>finishGesture(e,true);
document.addEventListener('keydown',e=>{
  if(document.querySelector("dialog[open]")||worker||batch||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||gesture)return;
  if(e.key==='Escape'){focus=null;selected=-1;render();}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!$('save').disabled)saveProject();}
  if(!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==='r')rotateFocused();
});
