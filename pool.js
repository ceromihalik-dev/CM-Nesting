/* Each lane owns its geometry cache and its own disjoint subset of the search.
 * Only compact placements and the best plan cross lane boundaries. */
const cpuCount=Math.max(1,Math.trunc(navigator.hardwareConcurrency||1));
const cpuModes={eco:'Energiesparend',balanced:'Ausgewogen',max:'Maximale Leistung',custom:'Manuell'};
function cpuPreference(){
  const p=localRead('cpu',{})||{};
  return {mode:Object.hasOwn(cpuModes,p.mode)?p.mode:'balanced',
    count:Number.isInteger(p.count)?Math.max(1,Math.min(cpuCount,p.count)):Math.min(cpuCount,4)};
}
function cpuLimit({mode,count}){
  if(mode==='eco')return 1;
  if(mode==='max')return cpuCount;
  if(mode==='custom')return Math.max(1,Math.min(cpuCount,count||1));
  return Math.max(1,Math.min(4,Math.floor(cpuCount/2)));
}
function cpuOptions(){
  const p=cpuPreference();
  return '<section id="cpuConfig"><div class="grid2">'+choose('cpuMode','CPU-Leistung',cpuModes,p.mode)+
    field('threadCount','Rechenthreads',p.count)+'</div><small id="cpuHint"></small>'+
    flag('keepSearching','Fortlaufend bis zur Übernahme suchen',work.continuous===true)+
    '<small>Bei fortlaufender Suche verlängern sich zu kurze Runden automatisch. „Abbrechen“ verwirft den Zwischenstand.</small></section>';
}
function initCpuSettings(){
  const field=$('threadCount'),mode=$('cpuMode');
  field.min=1;field.max=cpuCount;field.step=1;
  let previous=cpuPreference().count;
  function refresh(){
    if(!field.disabled&&field.validity.valid&&field.value)previous=field.valueAsNumber;
    field.disabled=mode.value!=='custom';
    field.value=cpuLimit({mode:mode.value,count:previous});
    $('cpuHint').textContent=cpuCount+' logische Prozessoren erkannt. Die Zahl der Suchläufe und der Speicherbedarf begrenzen die gleichzeitige Arbeit.';
  }
  mode.onchange=refresh;refresh();
  const validate=()=>{
    const ok=field.disabled||Number.isInteger(field.valueAsNumber)&&field.validity.valid;
    field.setAttribute('aria-invalid',String(!ok));
    for(const b of Array.from($('modalButtons').children).slice(1))b.disabled=!ok;
  };
  mode.addEventListener('change',validate);field.oninput=validate;
}
function poolSize(settings,advanced,parts){
  const n=settings.alternatives;
  const attempts=advanced?(settings.thorough===false?Math.max(7,2*n):Math.max(12,4*n)):settings.thorough?4:1;
  const points=parts.reduce((sum,p)=>sum+(p.qty?p.rings.reduce((a,r)=>a+r.length,0):0),0);
  // Large contours and many cached rotations can dwarf the input byte size.
  const budget=Math.min(1536,(navigator.deviceMemory||4)*192);
  const memoryLimit=Math.max(1,Math.floor(budget/(32+points*.001)));
  return Math.min(attempts,memoryLimit,cpuLimit(cpuPreference()));
}
function compareRank(a,b){
  for(let i=0;i<a.rank.length;i++){
    const d=a.rank[i]-b.rank[i];
    if(Math.abs(d)>1e-7)return d;
  }
  return (a.turn??0)-(b.turn??0);
}
function planSignature(plan){
  return JSON.stringify(plan.sheets.map((L,i)=>[plan.stockIds?.[i],
    L.map(a=>[a.id,+a.x.toFixed(5),+a.y.toFixed(5),a.angle]).sort()]));
}
function packingPool(settings,advanced,input,watch,finish,series=null){
  const src=[makeGeometry.toString(),nest.toString(),advancedNest.toString(),`let input,control;
    self.onmessage=async({data})=>{
      if(data.incumbent){if(control)control.incumbent=data.incumbent;return;}
      if(data.extend){if(control)control.extra+=data.extend;return;}
      try{
        if(data.input)input=data.input;
        control=data.watch?{extra:0,snapshot:snapshot=>postMessage({snapshot})}:null;
        const result=await (data.advanced?advancedNest:nest)(input,data.cfg,progress=>postMessage({progress}),control);
        postMessage({result});
      }catch(e){postMessage({error:e.message});}
    };`].join('\n');
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
  const size=poolSize(settings,advanced,input);
  const start=performance.now(),lanes=[],top=[],continuous=watch&&settings.continuous;
  let done=false,round=0,attempts=0,timer,timeout=false,roundTime=settings.seconds;
  const pool={
    size,active:0,round:0,continuous,
    postMessage(data){
      for(const lane of lanes)if(!lane.finished)lane.job.postMessage(data);
    },
    terminate(){
      if(done)return;
      done=true;clearTimeout(timer);for(const lane of lanes)lane.job.terminate();
      URL.revokeObjectURL(url);
    },
    start:()=>launch(size)
  };
  const current=()=>worker===(series||pool);
  const progress=()=>{
    const value=lanes.reduce((n,l)=>n+l.progress,0)/lanes.length;
    if(series)series.progress(value);else $('progress').value=value;
  };
  const error=message=>{if(!done&&current())failed(message);};
  function consider(plan,origin){
    if(!plan)return;
    const sig=planSignature(plan);
    const match=top.findIndex(p=>p.sig===sig);
    if(match>=0){
      if(compareRank(plan,top[match].plan)>=0)return;
      top.splice(match,1);
    }
    top.push({sig,plan});top.sort((a,b)=>compareRank(a.plan,b.plan));
    if(top.length>(advanced?settings.alternatives:1))top.pop();
    if(watch&&settings.thorough&&top[0]?.plan===plan){
      for(const lane of lanes)if(!lane.finished&&lane!==origin)lane.job.postMessage({incumbent:plan});
    }
  }
  function status(){
    pool.active=lanes.filter(l=>!l.finished).length;
    progress();
    const total=attempts+lanes.reduce((n,l)=>n+l.tries,0);
    if(watch)liveUpdate({best:top[0]?.plan,attempts:total});
    else $('busyText').textContent=pool.caption+' · '+pool.active+' / '+pool.size+(pool.size===1?' Thread':' Threads');
    return total;
  }
  function receive(lane,data){
    if(done||lane.finished||!current())return;
    if(data.error)return error(data.error);
    if('progress'in data){
      lane.progress=data.progress;
      progress();
      return;
    }
    if(data.snapshot){
      lane.tries=data.snapshot.attempts;consider(data.snapshot.best,lane);status();return;
    }
    const raw=data.result;
    lane.finished=true;lane.progress=1;lane.tries=raw.attempts||0;
    timeout||=!!raw.timedOut;
    if(advanced){for(const p of raw.plans)consider(p);}
    else if(raw.sheets)consider(raw);
    const total=status();
    if(pool.active)return;
    if(continuous&&(top[0]?.plan.sheets.length||timeout)){
      attempts=total;
      if(timeout)roundTime=Math.min(3600,Math.max(1,roundTime*2));
      round++;timer=setTimeout(()=>{if(!done)try{dispatch();}catch(e){error(e.message);}},60);
      return;
    }
    if(!top.length)return error('Es konnte keine Belegung berechnet werden. Bitte die Einstellungen prüfen.');
    finish(advanced?{plans:top.map(v=>v.plan),attempts:total,elapsedMs:Math.round(performance.now()-start),
      timedOut:timeout,threads:pool.size}:top[0].plan);
  }
  function dispatch(){
    pool.round=round;timeout=false;
    for(const [i,lane] of lanes.entries()){
      Object.assign(lane,{tries:0,progress:0,finished:false});
      const cfg={...settings,seconds:roundTime,lane:i,lanes:lanes.length,round};
      if(round&&top.length)cfg.seed=top[0].plan;
      lane.job.postMessage({input:round?null:input,cfg,advanced,watch});
    }
    status();
  }
  function launch(n){
    for(const l of lanes)l.job.terminate();
    lanes.length=0;pool.size=n;
    try{
      for(let i=0;i<n;++i){
        const job=new Worker(url,{name:'CM Nesting · Suche '+(i+1)}),lane={job};
        lanes.push(lane);
        job.onmessage=e=>{
          if(!lanes.includes(lane))return;
          try{receive(lane,e.data);}catch(err){error(err.message);}
        };
        job.onerror=e=>{
          if(done||!lanes.includes(lane))return;
          e.preventDefault();
          if(n>1){round=0;launch(1);}
          else error(e.message||'Die Berechnung konnte nicht gestartet werden.');
        };
      }
      dispatch();
    }catch(e){
      if(n>1){round=0;launch(1);}else error(e.message);
    }
  }
  return pool;
}
