/* Previews use the stock and placement coordinates of the candidate. A
 * snapshot is never committed without running the usual plan validation. */
let liveJob=null;
function previewPlan(canvas,plan,stocks,index=0){
  if(!plan?.sheets?.length)return;
  const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
  const board=stocks.find(b=>b.id===plan.stockIds[index]);
  if(!board)return;
  const scale=Math.min((W-24)/board.w,(H-24)/board.h);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.save();
  ctx.translate((W-board.w*scale)/2,(H-board.h*scale)/2);
  ctx.scale(scale,scale);ctx.lineWidth=1.6/scale;
  ctx.fillStyle='#353f48';ctx.strokeStyle='#8c9dad';
  ctx.fillRect(0,0,board.w,board.h);ctx.strokeRect(0,0,board.w,board.h);
  function polygon(rings,fill,stroke){
    ctx.beginPath();
    for(const r of rings){ctx.moveTo(...r[0]);for(let i=1;i<r.length;i++)ctx.lineTo(...r[i]);ctx.closePath();}
    ctx.fillStyle=fill;ctx.fill('evenodd');ctx.strokeStyle=stroke;ctx.stroke();
  }
  for(const z of board.zones)polygon([G.zoneRing(z)],'#eeb42a','#0d0e10');
  const cache=new Map();
  for(const a of plan.sheets[index]){
    const p=parts[a.id],key=a.id+'_'+a.angle;
    if(!cache.has(key)){
      const rad=a.angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
      const rings=p.rings.map(r=>r.map(([x,y])=>[x*c-y*s,x*s+y*c]));
      cache.set(key,{rings,box:G.box(rings[0])});
    }
    const {rings,box}=cache.get(key);
    ctx.save();ctx.translate(a.x-box.l,a.y-box.t);
    polygon(rings,p.color[0],'#151a1e');ctx.restore();
  }
  ctx.restore();
}
function util(plan){const {area,net}=plan.metrics;return fmt(area?net*100/area:0,1)+' %';}
function liveStart(settings,finish,job){
  const parent=$('busy').firstElementChild;
  const el=document.createElement('section');el.id='livePreview';
  el.innerHTML='<div class="liveFigures"><div>Suchzeit übrig<b id="liveTime">…</b></div><div>Versuche<b id="liveTrials">0</b></div><div>Auslastung<b id="liveUse">…</b></div></div>'+
    '<span id="liveThreads"></span>'+
    '<canvas width="840" height="370" id="liveCanvas"></canvas>'+
    '<div class="liveFooter"><span id="liveSummary">Erste Belegung wird berechnet …</span><select id="liveSheet" hidden aria-label="Platte in der Vorschau"></select></div>'+
    '<div class="liveActions"><button id="extendTime">+ 30 s</button><button class="primary" id="acceptBest" disabled>Beste übernehmen</button></div>';
  $('progress').after(el);$('busyText').textContent='Optimierung läuft';
  const state=liveJob={el,job,settings,at:performance.now(),seconds:settings.seconds,best:null};
  if(job.continuous){
    $('liveTime').parentElement.firstChild.textContent='Laufzeit';
    $('extendTime').hidden=true;
  }
  const tick=()=>{
    if(liveJob!==state)return;
    $('liveTime').textContent=job.continuous?'∞ '+fmt((performance.now()-state.at)/1000,1)+' s':fmt(Math.max(0,state.seconds-(performance.now()-state.at)/1000),1)+' s';
    $('extendTime').disabled=state.seconds>=3600;
    $('extendTime').textContent=state.seconds>=3600?'Limit erreicht':'+ '+fmt(Math.min(30,3600-state.seconds),2)+' s';
  };
  tick();state.timer=setInterval(tick,100);
  $('liveSheet').onchange=()=>previewPlan($('liveCanvas'),state.best,settings.stocks,+$('liveSheet').value);
  $('extendTime').onclick=()=>{
    const extend=Math.min(3600-state.seconds,30);
    if(extend<=0||worker!==job)return;
    state.seconds+=extend;job.postMessage({extend});tick();
  };
  $('acceptBest').onclick=()=>{
    if(!state.best||worker!==job)return;
    const raw={plans:[state.best],attempts:state.attempts,elapsedMs:Math.round(performance.now()-state.at)};
    try{finish(raw);}catch(e){failed(e.message);}
  };
}
function liveUpdate(data){
  const state=liveJob;
  if(!state||worker!==state.job)return;
  $('liveThreads').textContent=state.job.active+' / '+state.job.size+(state.job.size===1?' Thread aktiv · Runde ':' Threads aktiv · Runde ')+(state.job.round+1);
  state.attempts=data.attempts;
  $('liveTrials').textContent=data.attempts;
  if(data.best===state.best)return;
  const best=state.best=data.best;
  if(!best||!best.sheets.length)return;
  $('liveUse').textContent=util(best);
  const selector=$('liveSheet'),n=best.sheets.length;
  if(selector.options.length!==n){
    const keep=Number(selector.value);
    selector.innerHTML=best.sheets.map((L,i)=>'<option value="'+i+'">Platte '+(i+1)+'</option>').join('');
    selector.value=Math.min(n-1,keep);selector.hidden=n<2;
  }
  previewPlan($('liveCanvas'),best,state.settings.stocks,+selector.value);
  $('liveSummary').textContent=(count()-best.missing.length)+' / '+count()+' Teile · '+n+(n===1?' Platte':' Platten')+
    (best.missing.length?' · '+best.missing.length+' fehlen':' · vollständig');
  $('acceptBest').disabled=false;
  $('acceptBest').textContent=best.missing.length?'Teilplan übernehmen':'Beste übernehmen';
}
function liveEnd(){
  if(!liveJob)return;
  clearInterval(liveJob.timer);liveJob.el.remove();liveJob=null;
}
function showPlanGallery(){
  dialog('Belegungen vergleichen','<p>'+esc(searchInfo)+'</p><div id="variantGrid">'+variants.map((v,i)=>{
    const m=v.metrics;
    return '<button data-variant="'+i+'"><canvas width="504" height="230"></canvas><span><b>'+ (i+1)+' · '+util(v)+'</b><strong>'+fmt(m.cost)+' €</strong></span>'+
      '<small>'+v.sheets.length+(v.sheets.length===1?' Platte':' Platten')+' · '+v.missing.length+' fehlen · '+fmt(m.waste/1e6,3)+' m² Verschnitt</small>'+
      '<small>Rest max. '+fmt(m.remnant/1e6,3)+' m² · Wege '+fmt(m.travel/1000)+' m</small><small>'+esc(v.method)+'</small></button>';
  }).join('')+'</div><p class="muted">Klicke zum Übernehmen auf eine Belegung. Das Projekt speichert den gewählten Plan.</p>',
    [['Neue Suche',optimizeSettings],['Schließen']]);
  const stocks=stockList(),n=Math.max(...variants.map(v=>v.sheets.length));
  function paint(i){
    document.querySelectorAll('#variantGrid canvas').forEach((el,k)=>{
      if(i<variants[k].sheets.length)previewPlan(el,variants[k],stocks,i);
      else{
        const ctx=el.getContext('2d');ctx.clearRect(0,0,el.width,el.height);
        ctx.fillStyle='#c2c8ce';ctx.font='22px DM';ctx.fillText('Keine weitere Platte',35,110);
      }
    });
  }
  if(n>1){
    const sel=document.createElement('select');sel.id='variantSheet';sel.setAttribute('aria-label','Platte vergleichen');
    sel.innerHTML=Array.from({length:n},(_,i)=>'<option value="'+i+'">Platte '+(i+1)+' vergleichen</option>').join('');
    sel.onchange=()=>paint(+sel.value);$('variantGrid').before(sel);
  }
  paint(0);
}
