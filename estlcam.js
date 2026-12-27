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
  function render(boards,opts){
    const {tools,depths,rules}=opts.routing;
    const routed=tools!=='none'||depths;
    const stock=boards.map(b=>{
      // Per-sheet source order is cached in the dialog, never in the project.
      if(b.zones&&!b.order)b.order=machining(b.index).map(s=>s.sourceIndex);
      if(!routed)return b;
      const layerSuffixes={};
      for(const k of roles){
        if(!opts.layers[k].enabled||k==='TEXT'&&!opts.names&&!opts.numbers)continue;
        const rule=rules[k],i=rule.tool?.index??work.tool;
        const depth=rule.depth??(through(k)?b.thickness:null);
        layerSuffixes[k]=(tools==='slot'?'_T'+code(i):'')+
          (tools!=='none'?'_D'+number(work.tools[i].d):'')+
          (depths&&depth!==null?'_Z'+number(depth):'');
      }
      return {...b,layerSuffixes};
    });
    const data=Exports.makeDxf(stock,parts,{...opts,sequence:true});
    const warnings=new Set();
    if(routed){
      const boardsById=new Map(stock.map(b=>[b.index,b]));
      for(const s of data.steps){
        const rule=rules[s.key],thickness=boardsById.get(s.board).thickness;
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
    let timer,data;
    const button=$('dxSequence'),range=$('dxStep'),bar=$('dxSequenceBar'),play=$('dxPlay');
    function pause(){
      clearInterval(timer);timer=null;
      play.textContent='Start';play.setAttribute('aria-label','Schnittfolge abspielen');
    }
    function show(){
      const i=+range.value-1,s=data?.steps[i];
      if(bar.hidden||!s)return plot.select(null);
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
    range.oninput=()=>{pause();show();};
    $('dxPrevStep').onclick=()=>{pause();range.stepDown();show();};
    $('dxNextStep').onclick=()=>{pause();range.stepUp();show();};
    play.onclick=()=>{
      if(timer)return pause();
      if(+range.value>=+range.max){range.value=1;show();}
      play.textContent='Pause';play.setAttribute('aria-label','Schnittfolge pausieren');
      timer=setInterval(()=>{if(!bar.isConnected||!modal.open)return pause();range.stepUp();show();},650);
    };
    return {dispose:pause,set(d){
      pause();data=d;const n=data?.steps.length||0;
      button.disabled=!n;
      if(!n){bar.hidden=true;button.setAttribute('aria-pressed','false');}
      range.max=Math.max(1,n);range.value=1;show();
    }};
  }
  return {fields,apply,read,render,checkOrigin,controls,sequence};
})();
