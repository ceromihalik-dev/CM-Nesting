/* Extended DXF output. A tool number labels the current CNC library slot.
   The saved preset also retains the tool identity so an edited library
   cannot silently point to a different diameter. No CAM commands are sent. */
const Estlcam=(()=>{
  const roles=['AUSSEN','INNEN','BOHRUNG','TASCHE','GRAVUR','TEXT'];
  const through=k=>['AUSSEN','INNEN','BOHRUNG'].includes(k);
  const number=n=>String(Number(n.toFixed(8))).replace('.','P');
  const toolLabel=(t,i)=>'T'+code(i)+' · Ø '+fmt(t.d,4)+' · '+t.name;
  function fields(labels){
    const choices=[['active','Aktiv · Ø '+fmt(toolDiameter(),4)],...work.tools.map((t,i)=>[String(i),toolLabel(t,i)])];
    return '<details id="dxMachining"><summary>Werkzeuge und Tiefen</summary>'+
      choose('dxTools','Werkzeug im Ebenennamen',{none:'Ohne Werkzeug',diameter:'Durchmesser',slot:'Werkzeugnummer und Ø'},'none')+
      flag('dxDepths','Tiefe im Ebenennamen',false)+
      '<div id="dxRouting"><div class="dxJobRow dxHead"><span>Ebene</span><span>Fräser</span><span>Tiefe mm</span></div>'+
      roles.map(k=>'<div class="dxJobRow"><label for="dxTool'+k+'">'+(k==='TEXT'?'Text':labels[k])+'</label>'+
        '<select id="dxTool'+k+'" aria-label="Werkzeug für '+labels[k]+'">'+choice(choices,'active')+'</select>'+
        '<input type="number" step="any" min="0.001" max="100000" id="dxDepth'+k+'" aria-label="Tiefe für '+labels[k]+'" placeholder="'+(through(k)?'Stärke':'–')+'"></div>').join('')+
      '<p class="muted">Leere Tiefe bei Schnitten und Bohrungen verwendet die Materialstärke. Taschen, Gravuren und Text bleiben ohne Tiefenangabe, bis du einen Wert einträgst.</p></div>'+
      '<p class="muted">T02_D3P175_Z4 bedeutet Werkzeug 2, Ø 3,175 mm, Tiefe 4 mm. Die Angaben dienen der Zuordnung. In Estlcam separat einstellen.</p></details>';
  }
  function apply(settings,plus){
    $('dxTools').value=settings?.tools??(plus?'slot':'none');
    $('dxDepths').checked=settings?.depths??plus;
    $('dxMachining').open=plus;
    for(const k of roles){
      const rule=settings?.rules?.[k],sel=$('dxTool'+k);
      sel.querySelector('[value="missing"]')?.remove();
      if(rule?.tool){
        const {index,name,d}=rule.tool;
        const matches=t=>t?.name===name&&t?.d===d;
        const i=matches(work.tools[index])?index:work.tools.findIndex(matches);
        if(i<0)sel.add(new Option('Neu wählen','missing'));
        sel.value=i<0?'missing':String(i);
      }else sel.value='active';
      $('dxDepth'+k).value=rule?.depth??'';
    }
    sync();
  }
  function sync(){
    const tools=$('dxTools').value!=='none',depths=$('dxDepths').checked;
    $('dxRouting').hidden=!tools&&!depths;
    for(const k of roles){
      const on=$('dxOn'+k).checked;
      $('dxTool'+k).disabled=!on||!tools;
      $('dxDepth'+k).disabled=!on||!depths;
    }
  }
  function read(labels){
    sync();
    const tools=$('dxTools').value,depths=$('dxDepths').checked,rules={};
    if(!['none','diameter','slot'].includes(tools))throw Error('Werkzeugangabe prüfen.');
    for(const k of roles){
      const input=$('dxDepth'+k),value=$('dxTool'+k).value;
      const depth=input.value===''?null:input.valueAsNumber;
      const index=value==='active'?work.tool:Number(value),t=work.tools[index];
      if(!input.disabled&&(input.validity.badInput||depth!==null&&!(depth>=.001&&depth<=1e5)))
        throw Error(labels[k]+' · Tiefe in mm eingeben oder das Feld leeren.');
      if(!t&&!$('dxTool'+k).disabled)throw Error(labels[k]+' · Gespeichertes Werkzeug fehlt in diesem Projekt. Unter „Werkzeuge und Tiefen“ neu auswählen.');
      rules[k]={depth,tool:value==='active'||!t?null:{index,name:t.name,d:t.d}};
    }
    return {tools,depths,rules};
  }
  // Professional is a DXF mapping only. Never change nesting geometry, the
  // imported drawing or the list of copies in the DXF dialog.
  function professionalFields(){
    return `<section id="dxPro" hidden>
      <div class="dxProTop"><strong>Konturen</strong><button id="dxProLocate">Im Plan zeigen</button></div>
      <label>Werkstück<select id="dxProPart" translate="no"></select></label>
      <label>Kontur<select id="dxProContour"></select></label>
      <div id="dxProSource"></div>
      <div class="dxPair">
        <label>Änderungen für<select id="dxProMode"><option value="part">Diese Kontur</option><option value="layer">CAD-Ebene</option></select></label>
        <label>Bearbeitung<select id="dxProRole"></select></label>
      </div>
      <div class="dxProCut">
        <label>Fräser<select id="dxProTool"></select></label>
        <label>Tiefe mm<input type="number" step="any" min="0.001" max="100000" id="dxProDepth"></label>
      </div>
      <div id="dxProResult" role="status"></div>
      <div class="dxProTop"><label class="toggle">CAD-Ebenen erkennen<input type="checkbox" id="dxProAuto" checked></label>
      <button id="dxProClear">Zuordnung lösen</button></div>
      <details id="dxProTips"><summary>Regeln für CAD-Ebenen</summary>
      <p>Kontur vor CAD-Ebene vor Automatik. Die Zuordnung gilt für alle Exemplare. Regeln für eine Ebene gelten auch in anderen Zeichnungen des Projekts.</p>
      <p>TASCHE_T02_D3P175_Z4 bedeutet Tasche, Werkzeug 2, Ø 3,175 mm, Tiefe 4 mm. Ohne Angabe gelten die Vorgaben unter „Werkzeuge und Tiefen“.</p>
      <p>Offene Gravuren im Editor zuweisen. Die Belegung bleibt unverändert. Bei geänderten Durchbrüchen die Verschachtelung prüfen.</p></details>
      <div class="dxProTop"><button id="dxProSave">Im Projekt speichern</button><button id="dxProReset">Regeln verwerfen</button></div>
      <div id="dxProStatus" role="status"></div>
    </section>`;
  }
  // An index alone cannot distinguish a changed hole from the previous
  // revision. Combine the placed source identity with both local outlines.
  // Rigid rotations of placed copies do not affect these coordinates.
  function contourStamp(points){
    let a=2166136261,b=0x9e3779b9;
    for(const pair of points)for(const value of pair){
      const n=Math.round(value*1e7),hi=Math.floor(n/4294967296);
      a=Math.imul(Math.imul(a^(n|0),16777619)^hi,16777619);
      b=Math.imul(Math.imul(b+hi,65599)+(n|0),65599);
    }
    return points.length+'-'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36);
  }
  function layerHints(layer){
    // Accept unambiguous operation names only, never infer from a loose
    // number in a part title (e.g. "Front 18" is not a cutting depth).
    const words=String(layer||'').trim().toUpperCase().split(/[ _]+/);
    const role=({AUSSEN:'AUSSEN',OUTSIDE:'AUSSEN',INNEN:'INNEN',INSIDE:'INNEN',BOHRUNG:'BOHRUNG',DRILL:'BOHRUNG',
      TASCHE:'TASCHE',POCKET:'TASCHE',GRAVUR:'GRAVUR',ENGRAVE:'GRAVUR'})[words[0]];
    if(!role||!roles.includes(role))return {};
    const hints={role};
    for(const token of words.slice(1)){
      const m=/^([TDZ])(\d+(?:[.,P]\d+)?)$/.exec(token);
      if(!m)continue;
      if(hints[m[1]]!==undefined)return {ambiguous:true};
      hints[m[1]]=Number(m[2].replace(/[,P]/,'.'));
    }
    return hints;
  }
  function editor(active,labels,sequence,update,refresh,options){
    let list,byKey,bySource,groups,rows,partRules,layerRules,selected,lastData,stale=0,broken=false;
    const view=$('dxPro'),part=$('dxProPart'),contour=$('dxProContour'),mode=$('dxProMode');
    const cutter=$('dxProTool'),depth=$('dxProDepth'),role=$('dxProRole'),auto=$('dxProAuto');
    const status=$('dxProStatus'),save=$('dxProSave'),locate=$('dxProLocate');
    const token=t=>t.trim().toUpperCase();
    const tools=()=>work.tools.map((t,i)=>[String(i),toolLabel(t,i)]);
    function describeTool(index){const {name,d}=work.tools[index];return {index,name,d};}
    function findTool(t){
      const matches=u=>u?.name===t.name&&u?.d===t.d;
      return matches(work.tools[t.index])?t.index:work.tools.findIndex(matches);
    }
    function setup(){
      byKey=new Map();bySource=new WeakMap();groups=new Map();list=new Map();
      const names=new Map(),origins=files.map(f=>{
        const i=names.get(f.name)||0;names.set(f.name,i+1);return [f.name,i];
      });
      const occurrences=new Map();
      for(const p of parts){
        const owner=[origins[p.fi],p.x,p.y,contourStamp(p.rings[0])];
        const entries=[];
        function add(points,layer,base,closed){
          const group=token(String(layer??''));
          const stem=JSON.stringify([...owner,base,closed,group,contourStamp(points)]);
          const repeat=occurrences.get(stem)||0;occurrences.set(stem,repeat+1);
          const key=stem+'/'+repeat;
          const allowed=base==='AUSSEN'?['AUSSEN']:closed?['INNEN','BOHRUNG','TASCHE','GRAVUR']:['GRAVUR'];
          const hints=layerHints(layer);
          // A CAD bore code such as BOHRUNG_D34 can mean a 3.4 mm
          // feature. Do not invent a decimal place or demand a 34 mm tool
          // for a smaller hole. Keep explicit T/D/Z tool rules unchanged.
          if(base==='BOHRUNG'&&hints.D!==undefined&&hints.T===undefined&&hints.Z===undefined){
            const box=G.box(points);
            if(hints.D>Math.max(box.w,box.h)+.05){
              delete hints.D;hints.boreLabel=true;
            }
          }
          const row={key,group,layer,base,allowed,hints,id:p.id,index:entries.length};
          byKey.set(key,row);bySource.set(points,row);entries.push(row);
          if(!groups.has(group))groups.set(group,[]);
          groups.get(group).push(row);
        }
        p.rings.forEach((r,i)=>add(r,p.ringLayers?.[i],i===0?'AUSSEN':p.drills?.includes(i)?'BOHRUNG':'INNEN',true));
        for(const op of p.operations||[])add(op.points,op.layer,op.operation==='pocket'?'TASCHE':'GRAVUR',!!op.closed);
        list.set(p.id,entries);
      }
      partRules=new Map();layerRules=new Map();
      const old=work.estlPro;
      if(old){
        try{
          if(old.version!==1||typeof old.auto!=='boolean')throw Error();
          auto.checked=old.auto;
          for(const [rules,items,source] of [[partRules,old.parts,byKey],[layerRules,old.layers,groups]]){
            if(!Array.isArray(items))throw Error();
            for(const item of items){
              const {key,role,tool,depth}=item;
              if(typeof key!=='string'||(role!==null&&!roles.slice(0,5).includes(role))||
                 (tool!==null&&!(Number.isInteger(tool?.index)&&tool.index>=0&&typeof tool.name==='string'&&tool.name.length<=100&&Number.isFinite(tool.d)))||
                 (depth!==null&&!(Number.isFinite(depth)&&depth>=.001&&depth<=1e5)))throw Error();
              if(!source.has(key)){stale++;continue;}
              if(rules.has(key))throw Error();
              rules.set(key,{role,tool,depth});
            }
          }
        }catch{broken=true;partRules.clear();layerRules.clear();}
      }
    }
    function target(){return mode.value==='layer'?[layerRules,selected.group]:[partRules,selected.key];}
    function populate(){
      const [rules,key]=target(),rule=rules.get(key);
      const group=groups.get(selected.group);
      const allowed=rules===layerRules?selected.allowed.filter(k=>group.every(q=>q.allowed.includes(k))):selected.allowed;
      role.innerHTML=choice([['','Vorgabe'],...allowed.map(k=>[k,labels[k]])],rule?.role||'');
      cutter.innerHTML=choice([['','Vorgabe'],...tools()],'');
      if(rule?.tool){
        const index=findTool(rule.tool);
        if(index<0)cutter.add(new Option('Neu wählen','-1'));
        cutter.value=String(index);
      }
      depth.value=rule?.depth??'';
      $('dxProClear').disabled=!rule;
      $('dxProSource').innerHTML='CAD-Ebene · <span translate="no">'+esc(selected.layer||'–')+'</span>'+
        (selected.group?' · '+group.length+'×':'');
      mode.options[1].disabled=!selected.group;
      dirtyBadge();
    }
    function dirtyBadge(){
      status.textContent=broken?'Gespeicherte Regeln ungültig. Regeln verwerfen und neu zuordnen.':
        stale?'CAD-Geometrie geändert. Nicht mehr passende Regeln prüfen und entfernen.':
        'Für dauerhafte Änderungen im Projekt speichern und anschließend die Projektdatei sichern.';
      $('dxProReset').textContent=stale?'Veraltete Regeln entfernen':'Regeln verwerfen';
      status.classList.toggle('dxMismatch',!!(broken||stale));
    }
    function selectPart(){
      rows=list.get(Number(part.value));
      contour.innerHTML=choice(rows.map(r=>[r.index,code(r.index)+' · '+labels[r.base]+' · '+(r.layer||'–')]),0);
      selectRow();
    }
    function selectRow(){
      selected=rows[Number(contour.value)];
      mode.value='part';
      populate();
    }
    function focus(){
      const i=lastData?.steps.findIndex(s=>s.job?.row===selected)??-1;
      locate.disabled=i<0;
      if(i>=0)sequence.go(i);
    }
    function pick(i,stepChange=false){
      const row=lastData?.steps[i]?.job?.row;
      if(!row||view.hidden)return;
      part.value=String(row.id);
      selectPart();
      contour.value=String(row.index);
      selectRow();
      $('dxProResult').textContent=lastData.steps[i].layer;locate.disabled=false;
      if(!stepChange)sequence.go(i);
      if(role.getBoundingClientRect().bottom>$('dxSetup').getBoundingClientRect().bottom||
         part.getBoundingClientRect().top<$('dxSetup').getBoundingClientRect().top)
        view.scrollIntoView({block:'nearest'});
    }
    function scope(boards){
      if(view.hidden)return;
      const ids=new Set(boards.flatMap(b=>b.sheet.map(a=>a.id)));
      const candidates=active.filter(p=>ids.has(p.id));
      const prev=selected?.id;
      part.innerHTML=choice(candidates.map(p=>[p.id,code(p.id)+' · '+p.name]),prev);
      if(!selected||!ids.has(prev))selectPart();
      else if(Number(part.value)!==prev)selectPart();
    }
    function resolve(row,routing,thickness){
      const each=partRules.get(row.key),group=layerRules.get(row.group);
      const incompatible=auto.checked&&row.hints.role&&!row.allowed.includes(row.hints.role);
      const hint=auto.checked&&!incompatible?row.hints:{};
      const fail=msg=>{throw Error('Teil '+code(row.id)+' · Kontur '+code(row.index)+' · '+msg);};
      if(hint.ambiguous)fail('CAD-Ebene mehrdeutig. Automatik ausschalten.');
      // A part's outer boundary cannot be turned into a pocket by a layer
      // name. Likewise an open engraving is never promoted to a closed cut.
      const key=each?.role??group?.role??(row.allowed.includes(hint.role)?hint.role:row.base);
      if(!row.allowed.includes(key))fail('Bearbeitungsart passt nicht zur Kontur.');
      const explicit=each?.tool??group?.tool;
      let index=explicit?findTool(explicit):routing.rules[key].tool?.index??work.tool;
      if(!explicit){
        if(hint.T!==undefined){
          index=hint.T-1;
          if(!Number.isInteger(index)||!work.tools[index]||hint.D!==undefined&&Math.abs(work.tools[index].d-hint.D)>1e-8)
            fail('Werkzeug der CAD-Ebene fehlt oder hat einen anderen Durchmesser. Fräser auswählen.');
        }else if(hint.D!==undefined){
          const choices=work.tools.map((t,i)=>Math.abs(t.d-hint.D)<1e-8?i:-1).filter(i=>i>=0);
          if(choices.length!==1)fail('Werkzeugdurchmesser der CAD-Ebene nicht eindeutig. Fräser auswählen.');
          index=choices[0];
        }
      }
      if(!work.tools[index])fail('Gespeichertes Werkzeug fehlt. Fräser neu wählen.');
      const depth=each?.depth??group?.depth??hint.Z??routing.rules[key].depth??(through(key)?thickness:null);
      if(depth!==null&&!(Number.isFinite(depth)&&depth>=.001&&depth<=100000))fail('Tiefe in mm prüfen.');
      const d=work.tools[index].d;
      const suffix='_T'+code(index)+'_D'+number(d)+(depth!==null?'_Z'+number(depth):'');
      return {key,index,depth,d,suffix,row,incompatible,boreLabel:!explicit&&hint.boreLabel};
    }
    function route(c,b,routing){
      if(stale||broken)throw Error(status.textContent);
      const row=bySource.get(c.source);
      if(!row)throw Error('Kontur nicht gefunden.');
      const job=resolve(row,routing,b.thickness);
      if(['INNEN','BOHRUNG'].includes(row.base)&&(!through(job.key)||job.depth<b.thickness-1e-8)){
        // A hole used for nesting cannot be changed into solid material.
        if(b.sheet.some(a=>!(a.id===c.id&&a.copy===c.copy)&&G.inside([a.x+a.s.rings[0][0][0]-c.x,a.y+a.s.rings[0][0][1]-c.y],c.ring)))
          throw Error('Teil im Ausschnitt. Die umgebende Kontur muss durchgefräst werden. Andernfalls zuerst neu anordnen.');
      }
      return job;
    }
    function summary(data){
      lastData=data;
      const report=$('dxProChanges');
      report.hidden=!data||view.hidden;
      locate.disabled=true;save.disabled=!data;
      $('dxProResult').textContent='';
      if(report.hidden)return;
      const steps=data.steps,runs=[];
      for(let i=0;i<steps.length;i++){
        const s=steps[i],index=s.job?.index??data.textTool;
        if(s.job?.row===selected){
          locate.disabled=false;
          $('dxProResult').textContent=s.layer;
        }
        if(!runs.length||runs.at(-1).index!==index)runs.push({index,start:i});
      }
      if(!runs.length){report.hidden=true;return;}
      $('dxProSummary').textContent='Werkzeugwechsel · '+(runs.length-1)+' / '+new Set(runs.map(r=>r.index)).size+' Fräser';
      const selector=$('dxProRuns');
      selector.innerHTML=choice(runs.map((r,j)=>{
        const start=r.start+1,end=runs[j+1]?.start??steps.length;
        return [r.start,(start===end?String(start):start+'–'+end)+' · '+toolLabel(work.tools[r.index],r.index)];
      }),0);
      selector.onchange=()=>sequence.go(Number(selector.value),true);
      $('dxProJump').onclick=()=>sequence.go(Number(selector.value),true);
      if(locate.disabled)$('dxProResult').textContent='Kontur nicht in der Ausgabe.';
      else if(!$('dxSequenceBar').hidden)focus();
    }
    function editRule(){
      const [rules,key]=target(),value=cutter.value;
      const rule={role:role.value||null,tool:value===''?null:value==='-1'?rules.get(key)?.tool:describeTool(+value),
        depth:depth.validity.badInput?NaN:depth.value===''?null:depth.valueAsNumber};
      if(!rule.role&&!rule.tool&&rule.depth===null)rules.delete(key);else rules.set(key,rule);
      $('dxProClear').disabled=!rules.has(key);
      dirtyBadge();
    }
    part.onchange=()=>{selectPart();summary(lastData);focus();};
    contour.onchange=()=>{selectRow();summary(lastData);focus();};
    mode.onchange=populate;
    locate.onclick=focus;
    view.oninput=e=>{
      e.stopPropagation();
      if([cutter,depth,role].includes(e.target))editRule();
      else if(e.target!==auto)return;
      dirtyBadge();
      if(e.target===depth){save.disabled=true;refresh();}else update();
    };
    $('dxProClear').onclick=()=>{const [rules,key]=target();rules.delete(key);populate();update();};
    $('dxProReset').onclick=()=>{
      if(!stale||broken){partRules.clear();layerRules.clear();}
      broken=false;stale=0;populate();update();
    };
    save.onclick=()=>{
      try{
        const o=options();
        if(stale||broken)return;
        for(const p of active)for(const r of list.get(p.id))resolve(r,o.routing,materialFor(p).thickness);
        const rules=map=>Array.from(map,([key,item])=>({key,...item}));
        const profile={version:1,auto:auto.checked,parts:rules(partRules),layers:rules(layerRules),options:o};
        const payload=JSON.stringify(profile);
        if(payload.length>2e6)throw Error('Zu viele Zuordnungen. Bitte CAD-Ebenen verwenden.');
        work.estlPro=JSON.parse(payload);
        changed=true;renderTabs();status.textContent='Zuordnungen übernommen. Projektdatei mit Strg+S sichern.';
      }catch(e){status.textContent=e.message;}
    };
    function enable(on){
      view.hidden=!on;
      if(on&&!list){
        setup();
        // Keep the controls usable even when a missing role tool prevents
        // construction of the first preview.
        part.innerHTML=choice(active.map(p=>[p.id,code(p.id)+' · '+p.name]),active[0].id);
        selectPart();
      }
      $('dxTools').disabled=$('dxDepths').disabled=on;
      $('dxStore').hidden=on;
      $('dxProChanges').hidden=true;
      if(on){
        $('dxTools').value='slot';$('dxDepths').checked=true;$('dxMachining').open=false;
        dirtyBadge();
      }
    }
    sequence.onStep(i=>pick(i,true));
    return {enable,scope,route,summary,pick,active:()=>!view.hidden};
  }
  function render(boards,opts){
    if(opts.back){
      // Front operations use their own order, layer overrides and tool rules.
      // The reverse drawing instead carries its own machining layers.
      const data=Exports.makeDxf(boards,parts,{...opts,sequence:true});
      return {...data,camWarnings:[]};
    }
    const {tools,depths,rules}=opts.routing;
    const routed=tools!=='none'||depths;
    const stock=boards.map(b=>{
      // Per-sheet source order is cached in the dialog, never in the project.
      if(b.zones&&!b.order)b.order=machining(b.index).map(s=>s.sourceIndex);
      if(!routed)return b;
      const layerSuffixes={};
      for(const k of roles){
        if((opts.routeContour&&k!=='TEXT')||!opts.layers[k].enabled||k==='TEXT'&&!opts.names&&!opts.numbers)continue;
        const rule=rules[k],i=rule.tool?.index??work.tool;
        const depth=rule.depth??(through(k)?b.thickness:null);
        layerSuffixes[k]=(tools==='slot'?'_T'+code(i):'')+
          (tools!=='none'?'_D'+number(work.tools[i].d):'')+
          (depths&&depth!==null?'_Z'+number(depth):'');
      }
      return {...b,layerSuffixes};
    });
    const data=Exports.makeDxf(stock,parts,{...opts,sequence:true});
    data.textTool=rules.TEXT.tool?.index??work.tool;
    const warnings=new Set();
    if(routed){
      const boardsById=new Map(stock.map(b=>[b.index,b]));
      for(const s of data.steps){
        const rule=s.job?{depth:s.job.depth,tool:{d:s.job.d}}:rules[s.key],thickness=boardsById.get(s.board).thickness;
        if(s.job?.incompatible)warnings.add('CAD-Ebene · '+s.job.row.layer+' · Bearbeitungsart passt nicht zur Kontur.');
        if(s.job?.boreLabel)warnings.add('CAD-Ebene · '+s.job.row.layer+' · Bohrungsmaß ist keine Werkzeugvorgabe. Fräser prüfen.');
        if(s.job&&!through(s.key)&&rule.depth===null)
          warnings.add(s.layer+' · Tiefe fehlt. In Estlcam festlegen.');
        if(depths&&rule.depth!==null&&rule.depth>thickness+1e-8)
          warnings.add(s.layer+' · Tiefe größer als die Materialstärke von '+fmt(thickness,3)+' mm.');
        if(depths&&rule.depth!==null&&through(s.key)&&rule.depth<thickness-1e-8)
          warnings.add(s.layer+' · Die angegebene Tiefe reicht nicht durch das Material.');
        if(depths&&rule.depth!==null&&s.key==='TASCHE'&&Math.abs(rule.depth-thickness)<1e-8)
          warnings.add(s.layer+' · Die Tasche ist so tief wie die gesamte Platte.');
        if(tools!=='none'&&s.key==='AUSSEN'&&boardsById.get(s.board).zones&&(rule.tool?.d??toolDiameter())>cfg.gap)
          warnings.add('Außenfräser größer als der eingestellte Teileabstand. Belegung und Werkzeugkorrektur prüfen.');
      }
    }
    data.camWarnings=[...warnings];
    return data;
  }
  function checkOrigin(data,o,origins){
    const b=data.bounds,m=work.machine;
    const mismatch=m&&m.origin!==o.origin;
    const limit=m&&(b.maxX-b.minX>m.x+1e-7||b.maxY-b.minY>m.y+1e-7);
    $('dxZero').textContent='Nullpunkt '+origins[o.origin].toLowerCase()+' · X '+fmt(b.minX,3)+' … '+fmt(b.maxX,3)+' · Y '+fmt(b.minY,3)+' … '+fmt(b.maxY,3)+' mm';
    $('dxZero').classList.toggle('dxMismatch',!!(mismatch||limit));
    $('dxZeroFix').hidden=!mismatch;
    if(mismatch)$('dxZeroFix').textContent=origins[m.origin]+' übernehmen';
    return [...(mismatch?['Nullpunkt weicht von „'+m.name+'“ ab. Werkstücknullpunkt im Profil · '+origins[m.origin]+'.']:[]),
      ...(limit?['Zeichnungsformat größer als der Arbeitsbereich von „'+m.name+'“ ('+fmt(m.x)+' × '+fmt(m.y)+' mm).']:[])];
  }
  function controls(){
    return '<div id="dxSequenceBar" hidden><div class="dxTransport">'+
      '<button id="dxPrevStep" aria-label="Vorige Kontur">‹</button>'+
      '<button id="dxPlay" aria-label="Schnittfolge abspielen">Start</button>'+
      '<button id="dxNextStep" aria-label="Nächste Kontur">›</button>'+
      '<input id="dxStep" type="range" min="1" value="1" aria-label="Bearbeitungsschritt">'+
      '<b id="dxStepN"></b></div><div id="dxStepText" class="ellipsis"></div></div>';
  }
  function sequence(plot){
    let timer,data,onStep;
    const button=$('dxSequence'),range=$('dxStep'),bar=$('dxSequenceBar'),play=$('dxPlay');
    function pause(){
      clearInterval(timer);timer=null;
      play.textContent='Start';play.setAttribute('aria-label','Schnittfolge abspielen');
    }
    function show(sync=false){
      const i=+range.value-1,s=data?.steps[i];
      if(s&&!$('dxProChanges').hidden){
        const selector=$('dxProRuns');
        let lo=0,hi=selector.options.length;
        while(lo+1<hi){
          const mid=(lo+hi)>>1;
          if(+selector.options[mid].value<=i)lo=mid;else hi=mid;
        }
        selector.selectedIndex=lo;
      }
      if(bar.hidden||!s)return plot.select(null);
      if(sync&&s.job)onStep?.(i);
      const n=data.steps.length;
      $('dxStepN').textContent=(i+1)+' / '+n;
      $('dxPrevStep').disabled=i===0;
      $('dxNextStep').disabled=i===n-1;
      play.disabled=n<2;
      if(i===n-1)pause();
      const label=(s.filler?'F':'')+code(s.id)+(Number.isInteger(s.copy)?'.'+code(s.copy):'');
      const text='Teil '+label+' · '+parts[s.id].name+' · '+s.layer;
      $('dxStepText').textContent=(Number.isInteger(s.copy)?'Platte '+code(s.board)+' · ':'')+text;
      $('dxStepText').title=$('dxStepText').textContent;
      plot.select({start:s.first,end:data.steps[i+1]?.first??data.entities.length});
    }
    button.onclick=()=>{
      bar.hidden=!bar.hidden;button.setAttribute('aria-pressed',String(!bar.hidden));
      pause();show();
    };
    range.oninput=()=>{pause();show(true);};
    $('dxPrevStep').onclick=()=>{pause();range.stepDown();show(true);};
    $('dxNextStep').onclick=()=>{pause();range.stepUp();show(true);};
    play.onclick=()=>{
      if(timer){pause();show(true);return;}
      if(+range.value>=+range.max){range.value=1;show();}
      play.textContent='Pause';play.setAttribute('aria-label','Schnittfolge pausieren');
      timer=setInterval(()=>{if(!bar.isConnected||!modal.open)return pause();range.stepUp();show(+range.value===+range.max);},650);
    };
    return {dispose:pause,onStep(fn){onStep=fn;},go(i,sync=false){
      if(!data?.steps[i])return;
      pause();bar.hidden=false;button.setAttribute('aria-pressed','true');
      range.value=String(i+1);show(sync);
    },set(d){
      pause();data=d;const n=data?.steps.length||0;
      button.disabled=!n;
      if(!n){bar.hidden=true;button.setAttribute('aria-pressed','false');}
      range.max=Math.max(1,n);range.value=1;show();
    }};
  }
  return {fields,apply,read,render,checkOrigin,controls,sequence,professionalFields,editor};
})();
