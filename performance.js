/* A search worker is not a CPU counter. Utilisation is sampled in the desktop
 * process only. Neither count is derived from the sheet utilisation. */
const performanceBar=(()=>{
  const {tr}=i18n,api=window.desktopAPI,bar=$('performanceBar'),button=$('showStats');
  let task=null,started=0,duration=null,sample=null,timer,inFlight=false,detail=null;
  const pc=v=>Number.isFinite(v)?Math.round(v)+' %':'–';
  const gb=v=>Number.isFinite(v)?(v/1073741824).toLocaleString(i18n.lang,{minimumFractionDigits:1,maximumFractionDigits:1}):'–';
  const meter=v=>'<meter min="0" max="100" value="'+(Number.isFinite(v)?v:0)+'"></meter>';
  const enabled=()=>!bar.hidden;
  function paint(){
    if(!enabled())return;
    const s=sample||{},cores=s.cores||cpuCount,active=task?.active??0;
    const ms=task?performance.now()-started:duration;
    const time=ms===null?'':(ms/1000).toLocaleString(i18n.lang,{maximumFractionDigits:1,minimumFractionDigits:1})+' s';
    const status=tr(task?'Berechnung läuft':time?'Letzte Berechnung':'Bereit');
    button.title=tr('Systemleistung');
    button.innerHTML='<span class="meterStatus'+(task?' calculating':'')+'"><i></i><span>'+esc(status)+'</span> <b>'+time+'</b></span>'+
      '<span class="coresLine">'+(s.physicalCores?'<span class="physical">'+s.physicalCores+' '+esc(tr('Kerne'))+' · </span>':'')+cores+' CPU</span>'+
      '<span>'+esc(tr('Threads'))+' <b id="activeWorkers">'+active+(task?' / '+task.size:'')+'</b></span>'+
      (Number.isFinite(s.cpu)?'<span>CPU '+meter(s.cpu)+'<b>'+pc(s.cpu)+'</b></span>':'')+
      (s.ramTotal?'<span>RAM '+meter(s.ramUsed/s.ramTotal*100)+'<b>'+gb(s.ramUsed)+'<span class="ramTotal"> / '+gb(s.ramTotal)+'</span> GiB</b></span>':'')+
      icon('inspect');
    if(!detail?.open)return;
    const row=(k,v)=>'<div><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>';
    const pctList=Array.isArray(s.perCore)?s.perCore:[];
    $('perfSummary').innerHTML=row(tr('Aktive Rechenthreads'),active+(task?' / '+task.size:''))+
      row(tr('Logische Prozessoren'),cores)+(s.physicalCores?row(tr('Physische Kerne'),s.physicalCores):'')+
      row(status,time||'–')+(s.ramTotal?
      row(tr('CPU gesamt'),pc(s.cpu))+row('CPU · CM Nesting',pc(s.appCpu))+
      row('RAM · '+tr('System'),gb(s.ramUsed)+' / '+gb(s.ramTotal)+' GiB')+
      row('RAM · CM Nesting',s.appRam?'≈ '+gb(s.appRam)+' GiB':'–'):'');
    $('coreGraph').innerHTML=pctList.map((v,i)=>'<div>CPU '+(i+1)+meter(v)+'<b>'+pc(v)+'</b></div>').join('');
    $('coreLabel').hidden=!pctList.length;
    $('perfNote').textContent=tr(s.ramTotal?'Geteilter Arbeitsspeicher kann in der App-Summe mehrfach enthalten sein. Rechenthreads sind parallele Suchläufe. Das Betriebssystem verteilt sie auf die Kerne.':'Nur in der Desktopversion messbar.');
  }
  async function poll(){
    if(!enabled()||document.hidden||inFlight||!api?.getSystemStats)return;
    inFlight=true;
    try{sample=await api.getSystemStats();}catch{sample=null;}
    finally{inFlight=false;paint();}
  }
  function show(){
    if(document.querySelector('dialog[open]')||document.body.inert)return;
    detail=document.createElement('dialog');
    detail.id='perfDetails';detail.translate=false;
    detail.setAttribute('aria-labelledby','perfTitle');
    detail.innerHTML='<div class="heading"><h2 id="perfTitle">'+esc(tr('Systemleistung'))+'</h2><button class="icon" aria-label="'+esc(tr('Schließen'))+'">'+icon('x')+'</button></div>'+
      '<div id="perfSummary"></div><h3 id="coreLabel">'+esc(tr('CPU je logischem Prozessor'))+'</h3><div id="coreGraph"></div><p id="perfNote"></p>';
    detail.querySelector('button').onclick=()=>detail.close();
    detail.onclose=e=>{e.target.remove();if(detail===e.target)detail=null;};
    document.body.append(detail);detail.showModal();paint();poll();
  }
  function configure(on){
    bar.hidden=!on;document.body.style.setProperty('--foot',on?'26px':'0px');
    clearInterval(timer);
    if(on){paint();poll();timer=setInterval(poll,1200);}
  }
  let tick;
  button.onclick=show;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
  window.addEventListener('cm-language',paint);
  return {configure,enabled,start(job){
    task=job;started=performance.now();paint();clearInterval(tick);
    tick=setInterval(paint,350);
  },stop(){
    if(!task)return;
    duration=performance.now()-started;task=null;clearInterval(tick);paint();
  }};
})();
