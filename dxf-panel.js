/* One DXF renderer supplies both the preview and the file that goes to disk. */
const openDxfPanel=(()=>{
  'use strict';
  const labels={AUSSEN:'Außen',INNEN:'Innen',BOHRUNG:'Bohrung',TASCHE:'Tasche',GRAVUR:'Gravur',PLATTE:'Platte',TEXT:'Beschriftung'};
  const origins={bl:'Links unten',br:'Rechts unten',tl:'Links oben',tr:'Rechts oben',center:'Mitte'};
  const storageKey='dxf-settings-v1';
  function preset(estlcam=false){
    return {version:estlcam?'R12':'R2000',origin:'bl',spacing:50,outline:false,numbers:false,
      names:false,labelHeight:5,curves:true,layers:structuredClone(Exports.layerDefaults)};
  }
  function aci(n){
    // ACI is indexed. Use a dark plotting background including for light mode.
    const basic=['','#ff4444','#ffe300','#39ed61','#24e6fa','#718dff','#ff67f8','#ffffff','#909090','#c6c6c6'];
    if(n<10)return basic[n];
    if(n>=250)return ['#404040','#656565','#808080','#aaa','#d6d6d6','#fff'][n-250];
    const value=[100,65,50,30,15][Math.floor(n%10/2)],sat=n%2?.5:1;
    const light=value*(1-sat/2);
    return 'hsl('+((Math.floor(n/10)-1)*15)+' '+(light===100?0:(value-light)/Math.min(light,100-light)*100)+'% '+light+'%)';
  }
  function preview(canvas){
    const c=canvas.getContext('2d');
    let display=null,selected=null,zoom=1,dx=0,dy=0,down=null,onPick=null,press=null;
    function draw(){
      if(!canvas.isConnected||!modal.open)return;
      const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(devicePixelRatio||1,2);
      if(!w||!h)return;
      canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
      c.setTransform(r,0,0,r,0,0);
      if(!display)return;
      const {entities,bounds:{minX,minY,maxX,maxY}}=display;
      const k=zoom*Math.min((w-52)/Math.max(.001,maxX-minX),(h-52)/Math.max(.001,maxY-minY));
      const x=u=>w/2+dx+(u-(maxX+minX)/2)*k,y=v=>h/2+dy-(v-(maxY+minY)/2)*k;
      if(display.guides){
        c.save();c.setLineDash([4,4]);c.strokeStyle='#8194a9';c.lineWidth=1;
        for(const guide of display.guides){
          c.beginPath();
          for(const [u,v] of guide)c.lineTo(x(u),y(v));
          c.closePath();c.stroke();
        }
        c.restore();
      }
      c.lineJoin='round';c.lineWidth=1.35;
      for(const [i,e] of entities.entries()){
        if(selected){
          const current=i>=selected.start&&i<selected.end&&e.key!=='PLATTE';
          c.globalAlpha=current?1:(i<selected.start ? .65 : .28);
          c.lineWidth=current?3:1.35;
          c.strokeStyle=current?'#ffbf6a':i<selected.start?aci(e.color):'#c1cbd9';
        }else c.strokeStyle=aci(e.color);
        if(!e.points?.length&&e.type!=='CIRCLE'&&e.type!=='ARC')continue;
        c.beginPath();
        if(e.type==="CIRCLE")c.arc(x(e.cx),y(e.cy),k*e.r,0,Math.PI*2);
        else if(e.type==="ARC")c.arc(x(e.cx),y(e.cy),k*e.r,-e.start*Math.PI/180,-e.end*Math.PI/180,true);
        else for(const [u,v] of e.points)c.lineTo(x(u),y(v));
        if(e.closed)c.closePath();c.stroke();
      }
      c.globalAlpha=1;
      if(selected){
        const p=entities[selected.start].points[0];
        c.beginPath();c.arc(x(p[0]),y(p[1]),5,0,Math.PI*2);c.fillStyle='#ffbf6a';c.fill();
        c.lineWidth=1.5;c.strokeStyle='#13171c';c.stroke();
      }
      c.lineWidth=1.5;c.strokeStyle='#ffae52';c.beginPath();
      c.moveTo(x(0)-9,y(0));c.lineTo(x(0)+9,y(0));c.moveTo(x(0),y(0)-9);c.lineTo(x(0),y(0)+9);
      c.stroke();c.beginPath();c.arc(x(0),y(0),4,0,Math.PI*2);c.stroke();
    }
    function fit(){zoom=1;dx=0;dy=0;draw();}
    function scale(f,u=0,v=0){
      const next=Math.max(.5,Math.min(150,zoom*f));
      dx=u+(dx-u)*next/zoom;dy=v+(dy-v)*next/zoom;zoom=next;draw();
    }
    canvas.onwheel=e=>{e.preventDefault();scale(e.deltaY<0?1.25:.8,e.offsetX-canvas.clientWidth/2,e.offsetY-canvas.clientHeight/2);};
    canvas.onpointerdown=e=>{press=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);down=[e.clientX-dx,e.clientY-dy];};
    canvas.onpointermove=e=>{if(down){dx=e.clientX-down[0];dy=e.clientY-down[1];draw();}};
    canvas.onlostpointercapture=()=>{down=null;press=null;};
    // Hit-test only a short click, not a pan. Work in the same DXF frame
    // as the preview, including its origin, zoom and sheet offsets.
    canvas.onpointerup=e=>{
      if(!press||!display||!onPick||$('dxPro').hidden||e.button!==0||
        Math.hypot(e.clientX-press[0],e.clientY-press[1])>4)return;
      const {steps,entities,bounds:{minX,minY,maxX,maxY}}=display;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const scale=zoom*Math.min((w-52)/Math.max(.001,maxX-minX),(h-52)/Math.max(.001,maxY-minY));
      const x=(e.offsetX-w/2-dx)/scale+(maxX+minX)/2;
      const y=(h/2+dy-e.offsetY)/scale+(maxY+minY)/2;
      let pick=-1,nearest=(8/scale)**2;
      for(let i=0;i<steps.length;i++){
        if(!steps[i].job)continue;
        const end=steps[i+1]?.first??entities.length;
        for(let j=steps[i].first;j<end;j++){
          const entity=entities[j],points=entity.points;
          if(entity.key==='PLATTE')continue;
          if(entity.type==='CIRCLE'||entity.type==='ARC'){
            const a=(Math.atan2(y-entity.cy,x-entity.cx)*180/Math.PI+360)%360;
            if(entity.type==='ARC'&&(a-entity.start+360)%360>(entity.end-entity.start+360)%360)continue;
            const d=(Math.hypot(x-entity.cx,y-entity.cy)-entity.r)**2;
            if(d<nearest){nearest=d;pick=i;}
          }else{
            for(let k=entity.closed?0:1;k<points.length;k++){
              const d=G.pointSeg(x,y,...points.at(k-1),...points[k]);
              if(d<nearest){nearest=d;pick=i;}
            }
          }
        }
      }
      if(pick>=0)onPick(pick);
    };
    canvas.ondblclick=fit;
    $('dxPlus').onclick=()=>scale(1.35);$('dxMinus').onclick=()=>scale(1/1.35);$('dxFit').onclick=fit;
    const observer=new ResizeObserver(draw);observer.observe(canvas);
    return {pick(fn){onPick=fn;},select(step){if(step!==selected){selected=step;draw();}},set(data,reset){selected=null;display=data;reset?fit():draw();},dispose(){observer.disconnect();display=null;}};
  }
  function jobs(scope,item,boards,active,shapes){
    const each=scope==='each',combo=scope==='combined';
    if(scope==='single'||each||combo){
      if(!boards.length)throw Error('Bitte die Werkstücke zuerst anordnen.');
      if(combo)return [{name:'Gesamtplan',boards}];
      return boards.filter(b=>each||b.index===item).map(b=>({name:'Platte-'+code(b.index),boards:[b]}));
    }
    return active.filter(p=>scope==='parts'||p.id===item).map(p=>{
      const name=p.name.normalize('NFC').replace(/[^\p{L}\p{N}._-]+/gu,'-').slice(0,55);
      if(!shapes.has(p))shapes.set(p,G.shape(p,0,true));
      const s=shapes.get(p);
      return {name:'Teil-'+code(p.id)+'-'+name,boards:[{w:s.w,h:s.h,index:0,thickness:materialFor(p).thickness,sheet:[{id:p.id,x:0,y:0,angle:0,s}]}]};
    });
  }
  function start(){
    const extras=new Map();
    for(const a of result?.sheets?.flat()||[])if(a.filler)extras.set(a.id,(extras.get(a.id)||0)+1);
    const active=parts.filter(p=>(p.on&&p.qty)||extras.has(p.id));
    if(!active.length)return toast('Bitte mindestens ein Werkstück auswählen.');
    const boards=(result?.sheets||[]).map((list,i)=>{
      const {w,h,zones,thickness}=sheetInfo(i);return {sheet:list,w,h,zones,thickness,index:i};
    });
    const reports=new Map(),shapes=new WeakMap();
    const settings=localRead(storageKey,null);
    const scopes={...(boards.length?{single:'Eine Platte',each:'Je Platte eine DXF · ZIP',combined:'Alle Platten nebeneinander'}:{}),
      part:'Ein Werkstück',parts:'Je Werkstücktyp eine DXF · ZIP'};
    const profiles={standard:'Standard',estlcam:'Estlcam Standard',estlcamPlus:'Estlcam mit Werkzeugdaten',estlcamPro:'Estlcam mit individueller Konturzuordnung',custom:'Eigene Einstellungen'};
    const backParts=active.filter(p=>p.back),backBoards=boards.filter(b=>b.sheet.some(a=>parts[a.id].back));
    const fields=Object.entries(labels).map(([k,name])=>`<div class="dxRow">
      <label><input type="checkbox" id="dxOn${k}" aria-label="${name} ausgeben">${name}</label>
      <input id="dxName${k}" aria-label="Ebenenname ${name}" maxlength="255">
      <i id="dxSwatch${k}"></i><input id="dxColor${k}" type="number" aria-label="Farbindex ${name}" min="1" max="255"></div>`).join('');
    const button=(id,title,ic)=>`<button id="${id}" title="${title}" aria-label="${title}">${icon(ic)}</button>`;
    dialog('DXF-Export',`<div id="dxPanel">
      <div id="dxSetup" class="scroll">
        ${choose('dxProfile','Profil',profiles,'standard')}
        <div class="dxPair">${choose('dxVersion','Format',{R2000:'DXF R2000',R12:'DXF R12'},'R2000')}
        ${backParts.length?choose('dxSide','Seite',{front:'Vorderseite',back:'Rückseite'},'front'):''}</div>
        <div id="dxTurn" hidden>${choose('dxFlip','Platte wenden um',{x:'X-Achse · oben / unten',y:'Y-Achse · links / rechts'},backParts[0]?.back.axis||'x')}</div>
        <p id="dxHint" class="muted"></p>
        ${choose('dxScope','Auswahl',scopes,boards.length?'single':'part')}
        <div id="dxPick"><label><span id="dxPickLabel"></span><select id="dxItem"></select></label></div>
        ${Estlcam.professionalFields()}
        <div class="dxPair">${choose('dxOrigin','Nullpunkt',origins,'bl')}<div id="dxSpaceField">${field('dxSpace','Abstand (mm)',50)}</div></div>
        <div class="dxGroup">
          ${flag('dxCurves','Echte Kreise und Bögen',true)}
          ${flag('dxOutline','Plattenumriss',false)}
          ${flag('dxNumbers','Teilenummer gravieren',false)}
          ${flag('dxNames','Bezeichnung gravieren',false)}
          <div id="dxLabelField">${field('dxHeight','Schrifthöhe (mm)',5)}</div>
        </div>
        ${Estlcam.fields(labels)}
        <details id="dxLayers"><summary>Ebenen und Farben</summary>
          <div class="dxRow dxHead"><span>Ausgeben</span><span>Ebenenname</span><span></span><span>ACI</span></div>
          ${fields}
          <p>Farbindex 1 bis 255. Für Ebenen Buchstaben A–Z, Ziffern, Bindestrich und Unterstrich verwenden.</p>
        </details>
        <div class="dxPresets"><button id="dxStore">Vorgabe speichern</button><button id="dxReset">Zurücksetzen</button></div>
        <div class="muted" id="dxStored" role="status"></div>
      </div>
      <div id="dxStage">
        <div class="dxHeader"><strong>Vorschau</strong><span id="dxSize"></span><span class="spacer"></span>
          <button id="dxSequence" title="Schnittfolge als Vorschlag anzeigen" aria-pressed="false">Schnittfolge</button>
          ${button('dxMinus','Verkleinern','minus')}${button('dxPlus','Vergrößern','add')}${button('dxFit','Einpassen','fit')}</div>
        <canvas id="dxCanvas" aria-label="Exportierte Konturen in den gewählten Ebenenfarben"></canvas>
        ${Estlcam.controls()}
        <div id="dxProChanges" hidden><span id="dxProSummary"></span><select id="dxProRuns" aria-label="Schritte je Werkzeug"></select><button id="dxProJump">Anzeigen</button></div>
        <div id="dxLegend"></div>
        <div class="dxFoot"><span id="dxStats"></span><span>Fadenkreuz am Nullpunkt</span></div>
        <div class="dxZeroRow"><span id="dxZero"></span><button id="dxZeroFix" hidden></button></div>
        <div id="dxMessage" class="scroll" role="status"></div>
        <div class="dxPrivacy">2D-Nennmaße in mm. Werkzeuge, Tiefen, Reihenfolge und Fahrwege im CAM prüfen. Sperrflächen sind keine Fräslinien.</div>
      </div>
    </div>`,[['Abbrechen'],['DXF speichern',null,'primary']]);
    const panel=$('dxPanel'),plot=preview($('dxCanvas')),save=$('modalButtons').lastElementChild;
    const sequence=Estlcam.sequence(plot);
    const pro=Estlcam.editor(active,labels,sequence,update,refresh,options);
    plot.pick(pro.pick);
    const launch=document.createElement('button');launch.id='dxLaunch';
    launch.textContent='In Estlcam öffnen';launch.hidden=true;save.before(launch);
    const scope=()=>$('dxScope').value;
    const reverse=()=>$('dxSide')?.value==='back';
    const byPart=()=>['part','parts'].includes(scope());
    const batchMode=()=>['each','parts'].includes(scope());
    const live=()=>modal.open&&panel.isConnected;
    let timer,model=null,custom=null,writing=false;
    const watch=new MutationObserver(()=>{if(!live()){watch.disconnect();sequence.dispose();plot.dispose();clearTimeout(timer);model=null;}});
    watch.observe(modal,{attributes:true,attributeFilter:['open'],subtree:false});
    watch.observe($('modalBody'),{childList:true});
    function selectItems(keep=false){
      for(const opt of $('dxScope').options)opt.disabled=reverse()&&!backBoards.length&&!['part','parts'].includes(opt.value);
      if(reverse()&&!backBoards.length&&!byPart())$('dxScope').value='part';
      const candidates=reverse()?backParts:active,pages=reverse()?backBoards:boards;
      const opt=byPart()?candidates.map(p=>[p.id,code(p.id)+' · '+p.name+' ('+((p.on?p.qty:0)+(extras.get(p.id)||0))+'×)']):
        pages.map(b=>[b.index,'Platte '+code(b.index)+' · '+fmt(b.w)+' × '+fmt(b.h)+' mm']);
      const prev=keep?Number($('dxItem').value):byPart()?selected:sheet;
      $('dxItem').innerHTML=choice(opt,prev);
      $('dxPick').hidden=scope()==='combined';
      $('dxPickLabel').textContent=batchMode()?'Datei in der Vorschau':byPart()?'Werkstück':'Platte';
      $('dxSpaceField').hidden=scope()!=='combined';
      $('dxOutline').disabled=byPart();
      $('dxTurn').hidden=!reverse()||byPart();
      panel.classList.toggle('dxBack',reverse());
    }
    function apply(o,plus=false){
      $('dxVersion').value=o.version;$('dxOrigin').value=plus&&work.machine?work.machine.origin:o.origin;
      $('dxSpace').value=o.spacing;$('dxHeight').value=o.labelHeight;
      for(const key of ['Curves','Outline','Names','Numbers'])$('dx'+key).checked=o[key.toLowerCase()];
      for(const k of Object.keys(labels)){
        const layer=o.layers[k];
        $('dxOn'+k).checked=!!layer.enabled;$('dxName'+k).value=layer.name;$('dxColor'+k).value=layer.color;
      }
      Estlcam.apply(o.routing,plus);
      pro.enable($('dxProfile').value==='estlcamPro');
    }
    function options(){
      const o={version:$('dxVersion').value,origin:$('dxOrigin').value,spacing:readNum('dxSpace'),
        labelHeight:readNum('dxHeight'),layers:{}};
      if(!o.version||!Object.hasOwn(origins,o.origin))throw Error('Format und Nullpunkt auswählen.');
      for(const key of ['Curves','Outline','Names','Numbers'])o[key.toLowerCase()]=$('dx'+key).checked;
      if(scope()!=='combined'&&!(o.spacing>=0&&o.spacing<=100000))o.spacing=50;
      if(!Number.isFinite(o.spacing)||o.spacing<0||o.spacing>100000)throw Error('Plattenabstand zwischen 0 und 100.000 mm eingeben.');
      if(reverse())return {...preset(),version:o.version,origin:o.origin,spacing:o.spacing,curves:o.curves,
        back:true,flip:byPart()?'part':$('dxFlip').value};
      if(!o.names&&!o.numbers&&!(o.labelHeight>=.1&&o.labelHeight<=1000))o.labelHeight=5;
      if(!Number.isFinite(o.labelHeight)||o.labelHeight<.1||o.labelHeight>1000)throw Error('Schrifthöhe zwischen 0,1 und 1.000 mm eingeben.');
      const names=new Set(['DEFPOINTS']);
      for(const k of Object.keys(labels)){
        const color=readNum('dxColor'+k),enabled=$('dxOn'+k).checked,name=$('dxName'+k).value.trim();
        $('dxSwatch'+k).style.background=aci(color)||'transparent';
        const cap=o.version==='R12'?31:255;
        if(!/^[a-zA-Z0-9_-]+$/.test(name)||name==='0'||name.length>cap)throw Error(labels[k]+' benötigt einen gültigen Ebenennamen mit maximal '+cap+' Zeichen.');
        if(names.has(name.toUpperCase()))throw Error('Ebenennamen müssen eindeutig sein. Doppelt vergeben ist „'+name+'“.');
        names.add(name.toUpperCase());
        if(!Number.isInteger(color)||color<1||color>255)throw Error(labels[k]+' benötigt einen Farbindex von 1 bis 255.');
        o.layers[k]={name,color,enabled};
      }
      o.routing=Estlcam.read(labels);
      if(pro.active())o.routeContour=(c,b)=>pro.route(c,b,o.routing);
      return o;
    }
    function update(reset=false){
      clearTimeout(timer);
      if(!live()||writing)return;
      const isPart=byPart(),combined=scope()==='combined',batch=batchMode();
      launch.hidden=batch||typeof window.desktopAPI?.openEstlcam!=='function';
      save.textContent=batch?'ZIP speichern':'DXF speichern';
      $('dxLabelField').hidden=!$('dxNumbers').checked&&!$('dxNames').checked;
      const estl=$('dxProfile').value==='estlcam';
      $('dxProfile').title=profiles[$('dxProfile').value];
      $('dxHint').textContent=reverse()?'Nur verknüpfte Rückseiten. Die gestrichelten Umrisse dienen zur Orientierung.':pro.active()?'Kontur in der Vorschau anklicken. Angaben in Estlcam prüfen.':$('dxProfile').value==='estlcamPlus'?'Estlcam mit Werkzeugdaten · R12 mit Werkzeug und Tiefe im Ebenennamen. Nullpunkt und Einheit beim Import prüfen.':estl?'Estlcam Standard · R12, mm, links unten, ohne Umriss und Beschriftung. Beim Import mm wählen und ein Referenzmaß prüfen.':
        $('dxVersion').value==='R12'?'R12 · Koordinaten in mm, Ebenen in Großbuchstaben. Beim Import mm wählen.':'R2000 · Die Datei enthält die Einheit Millimeter.';
      const msg=$('dxMessage');
      msg.classList.remove('dxInvalid');
      try{
        const o=options(),item=Number($('dxItem').value);
        const filter=scope()==='part'?{partId:item}:scope()==='single'?{boardIndex:item}:{};
        const key=JSON.stringify(filter);
        if(!reports.has(key))reports.set(key,geometrySummary(filter));
        const report=reports.get(key);
        if(isPart)o.outline=false;
        if(!isPart&&report.errors.length)throw Error(report.errors[0]+' Bitte den Plan unter „Prüfen“ kontrollieren.');
        const candidates=o.back?backParts:active,pages=o.back&&!combined?backBoards:boards;
        const queue=jobs(scope(),item,pages,candidates,shapes);
        const idx=!batch?0:isPart?candidates.findIndex(p=>p.id===item):pages.findIndex(b=>b.index===item);
        const task=queue[idx];
        if(!task)throw Error('Keine passende Auswahl.');
        if(!o.back)pro.scope(task.boards);
        const data=Estlcam.render(task.boards,o);
        const {minX,minY,maxX,maxY}=data.bounds;
        const counts=new Map();
        let rounds=0;
        for(const e of data.entities){
          if(e.type==='CIRCLE'||e.type==='ARC')rounds++;
          if(!counts.has(e.layer))counts.set(e.layer,{n:0,color:e.color});
          counts.get(e.layer).n++;
        }
        $('dxSize').textContent=fmt(maxX-minX,3)+' × '+fmt(maxY-minY,3)+' mm';
        $('dxLegend').innerHTML=Array.from(counts,([name,{n,color}])=>`<span translate="no" title="${esc(name)}"><i style="background:${aci(color)}"></i>${esc(name)} · ${n}</span>`).join('');
        $('dxStats').textContent=(batch?queue.length+' Dateien · ':'')+data.entities.length+' Elemente · '+rounds+' Kreise/Bögen';
        const hints=[...Estlcam.checkOrigin(data,o,origins),...data.camWarnings];
        if(o.back){
          hints.unshift(isPart?'Rückseite in Originalausrichtung.':'Wendeachse, Nullpunkt und Aufspannung der Rückseite prüfen.',
            'CAD-Ebenen der Rückseite. Werkzeug und Tiefe im CAM zuordnen.');
        }else if(queue.some(t=>t.boards.some(b=>b.sheet.some(a=>parts[a.id].back)))){
          hints.unshift('Rückseite separat exportieren.');
        }
        if(isPart)hints.push('Originalausrichtung ohne Platte. Der Nullpunkt bezieht sich auf das Hüllrechteck.'+(batch?' Eine Datei je aktivem Werkstücktyp, unabhängig von der Stückzahl.':''));
        if(!isPart&&result.missing.length)hints.push(result.missing.length===1?'Ein nicht platziertes Teil fehlt in der Ausgabe.':result.missing.length+' nicht platzierte Teile fehlen in der Ausgabe.');
        if(!isPart){
          const fillerTotal=(batch?pages:task.boards).reduce((n,b)=>n+b.sheet.filter(a=>a.filler&&(!o.back||parts[a.id].back)).length,0);
          if(fillerTotal)hints.push(fillerTotal===1?'Enthält ein zusätzliches Füllteil.':'Enthält '+fillerTotal+' zusätzliche Füllteile.');
          const zones=(batch?pages:task.boards).flatMap(b=>b.zones);
          const height=zones.reduce((h,z)=>Math.max(h,z.height||0),0);
          if(height>0)hints.push('Größter Überstand auf den gewählten Platten · '+fmt(height,3)+' mm. Z-Fahrwege und Werkzeughalter im CAM kontrollieren.');
        }
        if(combined)hints.push('Abstand zwischen Plattenkanten. Der Nullpunkt gilt für den Gesamtplan.');
        if(o.outline&&o.layers.PLATTE.enabled)hints.push('Der Plattenumriss ist eine zusätzliche Kontur. Im CAM nur als Referenz verwenden.');
        if(o.numbers||o.names)hints.push('Beschriftungen sind echte Gravurlinien. Vor dem Fräsen Position und Tiefe prüfen.');
        const disabled=Object.keys(labels).filter(k=>!o.layers[k].enabled&&(k!=='TEXT'||o.names||o.numbers)&&(k!=='PLATTE'||o.outline));
        if(disabled.length)hints.push('Abgewählte Ebenen fehlen: '+disabled.map(k=>labels[k]).join(', ')+'.');
        const warn=[...new Set([...data.warnings,...report.warnings])];
        msg.innerHTML=hints.map(x=>'<div>'+esc(x)+'</div>').join('')+
          (warn.length>1?'<details><summary>'+warn.length+' Prüfhinweise anzeigen</summary><ul>'+warn.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details>':
            warn.length?'<div>'+esc(warn[0])+'</div>':'');
        model={queue,idx,data,o};save.disabled=launch.disabled=false;plot.set(data,reset);sequence.set(data);pro.summary(o.back?null:data);
      }catch(e){
        model=null;save.disabled=launch.disabled=true;plot.set(null,true);sequence.set(null);pro.summary(null);
        $('dxZero').textContent='';$('dxZeroFix').hidden=true;
        msg.classList.add('dxInvalid');msg.textContent=e.message;
        for(const id of ['dxLegend','dxStats','dxSize'])$(id).replaceChildren();
      }
    }
    function refresh(){
      clearTimeout(timer);model=null;save.disabled=launch.disabled=$('dxProSave').disabled=true;
      timer=setTimeout(()=>update(),120);
    }
    $('dxSetup').oninput=e=>{
      const id=e.target.id;
      if(id==='dxProfile'||id==='dxScope'||id==='dxItem'||id==='dxSide')return;
      if(!pro.active()&&id!=='dxFlip')$('dxProfile').value='custom';
      $('dxStored').textContent='';
      if((id==='dxNames'||id==='dxNumbers')&&e.target.checked)$('dxOnTEXT').checked=true;
      if(id==='dxOutline'&&e.target.checked)$('dxOnPLATTE').checked=true;
      if(e.target.type==='checkbox'||e.target.tagName==='SELECT')update(id==='dxOrigin');else refresh();
    };
    $('dxProfile').onchange=()=>{
      const v=$('dxProfile').value;
      const plus=v==='estlcamPlus'||v==='estlcamPro';
      if(v==='estlcamPro'&&work.estlPro?.options){
        try{
          apply(work.estlPro.options);
          if($('dxMachining').querySelector('select:enabled option[value="missing"]:checked'))$('dxMachining').open=true;
        }
        catch{apply(preset(true),true);$('dxStored').textContent='Projektvorgabe nicht vollständig. Bitte prüfen.';update(true);return;}
      }else apply(v==='custom'&&custom?custom:preset(v==='estlcam'||plus),plus);
      $('dxStored').textContent=v==='custom'&&!custom?'Noch keine eigene Vorgabe gespeichert.':'';
      update(true);
    };
    $('dxStore').onclick=()=>{
      try{
        if(!model)update();
        if(!model)return;
        const o=options();
        localStorage.setItem('cm9-'+storageKey,JSON.stringify(o));
        custom=o;$('dxProfile').value='custom';$('dxStored').textContent='Eigene Vorgabe auf diesem Rechner gespeichert.';
        update();
      }catch(e){$('dxStored').textContent='Speichern fehlgeschlagen. '+e.message;}
    };
    $('dxReset').onclick=()=>{
      $('dxProfile').value='standard';apply(preset());$('dxStored').textContent='Standardwerte geladen.';update(true);
    };
    $('dxScope').onchange=()=>{selectItems();update(true);};
    if($('dxSide'))$('dxSide').onchange=()=>{selectItems(true);update(true);};
    $('dxItem').onchange=()=>update(true);
    $('dxZeroFix').onclick=()=>{
      $('dxOrigin').value=work.machine.origin;
      $('dxOrigin').dispatchEvent(new Event('input',{bubbles:true}));
    };
    save.onclick=()=>write(false);
    launch.onclick=()=>write(true);
    async function write(toCam){
      if(writing||!live())return;
      if(!model)update();
      if(!model)return;
      const {queue,idx,data,o}=model,zip=batchMode();
      // Keep filenames unique even for identically named pieces from different sources.
      const side=o.back?'-Rueckseite'+(o.flip==='part'?'':'-'+o.flip.toUpperCase()):'';
      const prefix=baseName()+side,name=t=>prefix+'-'+t.name+'.dxf';
      try{
        if(!byPart())decodePlan(encodePlan(),parts,cfg);
        writing=true;save.disabled=launch.disabled=check.disabled=true;$('dxSetup').inert=true;
        sequence.dispose();
        let bytes=data.text,filename=name(queue[idx]),type='application/dxf';
        if(toCam){
          if(zip||typeof window.desktopAPI?.openEstlcam!=='function')throw Error('Eine einzelne DXF für Estlcam auswählen.');
          const response=await window.desktopAPI.openEstlcam(filename,bytes);
          if(!live()||response?.canceled)return;
          if(!response?.ok)throw Error(response?.error||'Estlcam konnte nicht gestartet werden.');
          modal.close();toast('DXF an Estlcam übergeben. Maße und Reihenfolge im CAM prüfen.');return;
        }
        if(zip){
          const entries=[],warnings=new Set();
          let size=0;
          for(let i=0;i<queue.length;i++){
            if(!live())return;
            if(i%4===0){
              save.textContent='Erstelle '+(i+1)+' / '+queue.length;
              await new Promise(resolve=>setTimeout(resolve,0));
              if(!live())return;
            }
            const task=queue[i];
            const doc=i===idx?data:Estlcam.render(task.boards,o);
            if((size+=doc.text.length)>240*1024*1024)throw Error('Das ZIP-Paket ist zu groß. Bitte weniger Teile gleichzeitig exportieren.');
            const issues=[...doc.warnings,...doc.camWarnings];
            if(issues.length)warnings.add(task.name+' · '+issues.join(' '));
            entries.push({name:name(task),text:doc.text});
          }
          if(warnings.size&&!$('dxConfirm')?.checked){
            $('dxMessage').innerHTML='<label class="dxConfirm"><input type="checkbox" id="dxConfirm"> Trotz Hinweisen speichern ('+warnings.size+' Dateien)</label>'+
              '<ul>'+Array.from(warnings,x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
            $('dxMessage').scrollTop=0;return;
          }
          bytes=Exports.zip(entries);filename=prefix+(byPart()?'-Werkstuecke':'-Platten')+'.zip';type='application/zip';
        }
        if(!live())return;
        modal.close();await download(filename,bytes,type);
      }catch(e){
        if(live()){$('dxMessage').textContent=e.message;$('dxMessage').classList.add('dxInvalid');}
      }finally{
        writing=false;
        if(live()){$('dxSetup').inert=false;save.disabled=launch.disabled=check.disabled=false;save.textContent=zip?'ZIP speichern':'DXF speichern';}
      }
    }
    const check=document.createElement('button');check.textContent='Geometrie prüfen';check.className='dxCheck';
    check.onclick=()=>{modal.close();showGeometryCheck();};
    $('modalButtons').prepend(check);
    selectItems();apply(preset());
    if(settings){
      try{
        apply(settings);
        if($('dxMachining').querySelector('select:enabled option[value="missing"]:checked')){
          // A preset from another machine is still editable. Avoid replacing
          // its requested cutter silently with the current machine's tool.
          $('dxMachining').open=true;custom=settings;
        }else custom=options();
        $('dxProfile').value='custom';
      }
      catch{apply(preset());$('dxStored').textContent='Gespeicherte Vorgabe ungültig. Standardwerte geladen.';}
    }
    if(work.estlPro){
      $('dxProfile').value='estlcamPro';$('dxProfile').onchange();
    }else update(true);
  }
  return start;
})();
$('dxfButton').onclick=openDxfPanel;
