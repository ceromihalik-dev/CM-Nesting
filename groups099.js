/* A large order is one project. Calculate the material groups successively
 * and publish only a validated combined plan. Each pass schedules at most
 * 500 new copies. Older placements stay on their boards as temporary locks. */
const groups099=(()=>{
  const max=5000,limit=500;
  const key=a=>a.id+'_'+a.copy;
  function plan(input=packingInput()){
    const materials=new Map(),groups=[];
    let total=0;
    for(const [id,p] of input.entries()){
      if(!Number.isInteger(p.qty)||p.qty<0||(total+=p.qty)>max)
        throw Error('Bitte höchstens 5.000 Teile auswählen.');
      if(!p.qty)continue;
      if(!materials.has(p.materialId))materials.set(p.materialId,[]);
      materials.get(p.materialId).push(id);
    }
    for(const [materialId,ids] of materials){
      // Start with large parts so small copies can reuse gaps later.
      ids.sort((a,b)=>input[b].w*input[b].h-input[a].w*input[a].h||a-b);
      let group;
      for(const id of ids)for(let copy=0;copy<input[id].qty;copy++){
        if(!group||group.count===limit){
          group={materialId,count:0,rows:[]};groups.push(group);
        }
        group.rows.push({id,copy});group.count++;
      }
    }
    return groups;
  }
  function size(){
    const totals=new Map();
    for(const p of parts)if(p.on){
      const id=p.materialId||work.defaultMat;
      totals.set(id,(totals.get(id)||0)+p.qty);
    }
    return [...totals.values()].reduce((s,n)=>s+Math.ceil(n/limit),0);
  }
  function pool(settings,input,finish){
    const groups=plan(input),stockById=new Map(settings.stocks.map(s=>[s.id,s]));
    const pinned=new Set(),byMaterial=new Map(),anchors=new Map();
    const start=performance.now();
    let index=0,stopped=false,job,timer,attempts=0,timedOut=false,threads=1;
    const series={
      get active(){return job?.active||0;},get size(){return job?.size||1;},
      progress(f){$('progress').value=(index+f)/groups.length;},
      start:next,
      terminate(){stopped=true;clearTimeout(timer);job?.terminate();}
    };
    // Preserve original page indices for CAD updates and selected-page edits.
    const addPage=(i,id)=>{
      if(!stockById.has(id)||anchors.has(i)&&anchors.get(i).stockId!==id)
        throw Error('Die Ausgangsplatten stimmen nicht mit dem Bestand überein.');
      if(!anchors.has(i))anchors.set(i,{stockId:id,order:i,items:[]});
      return anchors.get(i);
    };
    settings.seedSheets?.forEach((id,i)=>addPage(i,id));
    for(const a of settings.locks||[]){
      const p=input[a.id];
      if(!p||!Number.isInteger(a.copy)||a.copy<0||a.copy>=p.qty||pinned.has(key(a))||
         !Number.isInteger(a.sheet)||a.sheet<0||p.materialId!==stockById.get(a.stockId)?.materialId)
        throw Error('Eine Fixierung verweist auf ein fehlendes oder doppelt fixiertes Werkstück.');
      pinned.add(key(a));addPage(a.sheet,a.stockId).items.push(a);
    }
    const original=[...anchors.values()].sort((a,b)=>a.order-b.order);
    if(!settings.multi&&original.length>1)throw Error('Für die Fixierungen werden mehrere Platten benötigt.');
    let single=original.length?stockById.get(original[0].stockId).materialId:undefined;
    function next(){
      if(stopped||worker!==series)return;
      try{
        if(index===groups.length){finish(merge());return;}
        const {materialId,rows}=groups[index],prev=byMaterial.get(materialId)?.[0];
        const seeds=prev?.pages||original.filter(s=>stockById.get(s.stockId).materialId===materialId);
        const todo=rows.filter(a=>!pinned.has(key(a)));
        // All pinned copies, even those in later groups, were verified on
        // the first pass. Do not lose alternative layouts by re-locking them.
        if(prev&&!todo.length){advance();return;}
        const stocks=settings.stocks.filter(s=>s.materialId===materialId);
        const ids=new Map(),copies=[],subset=[],locks=[];
        // Compact both IDs and copy numbers in the worker. Never use these
        // transient numbers to identify a part in the project or its exports.
        function assign(a){
          if(!ids.has(a.id)){
            ids.set(a.id,subset.length);subset.push({...input[a.id],qty:0});copies.push([]);
          }
          const id=ids.get(a.id),copy=subset[id].qty++;
          copies[id].push(a);
          return {id,copy};
        }
        seeds.forEach((s,i)=>s.items.forEach(a=>locks.push({...assign(a),sheet:i,stockId:s.stockId,x:a.x,y:a.y,angle:a.angle})));
        for(const row of todo)assign(row);
        const unavailable=!settings.multi&&single!==undefined&&single!==materialId;
        if(!seeds.length&&(unavailable||!stocks.some(s=>s.qty))){
          const reason=unavailable?'space':stocks.length?'stock':'material';
          const missing=(prev?.missing||[]).concat(todo.map(a=>({...a,reason})));
          byMaterial.set(materialId,[{pages:[],missing,metrics:{}}]);advance();return;
        }
        const cfg={...settings,stocks,locks,group099:true,continuous:false};
        if(settings.seedSheets)cfg.seedSheets=seeds.map(s=>s.stockId);
        const restore=a=>{
          const src=copies[a.id][a.copy],row={...a,id:src.id,copy:src.copy};
          if(!pinned.has(key(row)))delete row.locked;
          return row;
        };
        function accepted(raw){
          if(stopped||worker!==series)return;
          job.terminate();
          attempts+=raw.attempts;timedOut||=raw.timedOut;threads=Math.max(threads,raw.threads);
          const choices=raw.plans.map(p=>({
            pages:p.sheets.map((list,i)=>({stockId:p.stockIds[i],order:seeds[i]?.order??Infinity,
              items:list.map(restore),remnant:p.remnants[i]})),
            metrics:p.metrics,missing:(prev?.missing||[]).concat(p.missing.map(restore))
          }));
          if(!settings.multi&&choices[0].pages.length)single=materialId;
          byMaterial.set(materialId,choices);advance();
        }
        job=packingPool(cfg,true,subset,false,accepted,series);
        const m=work.materials.find(t=>t.id===materialId);
        job.caption=i18n.tr('Gruppe {0} von {1}',index+1,groups.length)+(m?' · '+matLabel(m):'');
        job.start();
      }catch(e){if(!stopped)failed(e.message);}
    }
    function advance(){
      index++;series.progress(0);
      timer=setTimeout(next,0);
    }
    function merge(){
      const plans=[],seen=new Set(),choices=[...byMaterial.values()];
      // Empty positions are significant only during a revision. The caller
      // drops these after remapping measurements to the new sheet numbers.
      const empty=original.filter(s=>!byMaterial.has(stockById.get(s.stockId).materialId));
      const n=Math.max(...choices.map(list=>list.length));
      for(let i=0;i<n;i++){
        const picks=choices.map(list=>list[i]||list[0]);
        // Keep the original page numbers of user locks where possible.
        // Fill holes with new pages. A smaller output must still be contiguous.
        const all=empty.concat(picks.flatMap(p=>p.pages)),pages=new Array(all.length);
        let next=0;
        for(const page of all)if(page.order<all.length)pages[page.order]=page;
        for(const page of all)if(page.order>=all.length){
          while(pages[next])next++;
          pages[next++]=page;
        }
        const missing=picks.flatMap(p=>p.missing);
        const sum=k=>picks.reduce((v,p)=>v+(p.metrics[k]||0),0);
        const metrics={area:sum('area'),net:sum('net'),waste:sum('waste'),travel:sum('travel'),
          cost:sum('cost'),nested:sum('nested'),remnant:Math.max(...picks.map(p=>p.metrics.remnant||0))};
        const plan={sheets:pages.map(s=>s.items),stockIds:pages.map(s=>s.stockId),
          remnants:pages.map(s=>s.remnant),missing,metrics,method:groups.length+' Gruppen'};
        const sig=planSignature(plan);
        if(seen.has(sig))continue;
        seen.add(sig);plans.push(plan);
      }
      plans.sort((a,b)=>a.missing.length-b.missing.length);
      return {plans,attempts,threads,timedOut,groups:groups.length,elapsedMs:Math.round(performance.now()-start)};
    }
    return series;
  }
  return {max,limit,plan,size,pool};
})();
