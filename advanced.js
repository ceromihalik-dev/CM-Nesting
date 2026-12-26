/*
 * CM Nesting 0.9 | Multiple stock formats, locked parts and alternative layouts.
 * Input coordinates in mm, clockwise angles, origin at the top left of each sheet.
 * This function is self-contained so a dedicated Worker can run or cancel it.
 */
function advancedNest(parts,cfg,progress=()=>{},control=null){
  const G=makeGeometry(), eps=1e-7, gap=cfg.gap, margin=cfg.margin;
  const finite=Number.isFinite, integer=Number.isInteger;
  const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
  const now=()=>globalThis.performance?.now?.()??Date.now();
  const start=now();let budget=finite(cfg.seconds)?clamp(cfg.seconds,.02,3600)*1000:5000;
  let deadline=start+budget;const timeout=Symbol('timeout');
  const want=integer(cfg.alternatives)?clamp(cfg.alternatives,1,12):3;
  const goal=cfg.objective||'waste', holes=cfg.holes!==false, multi=cfg.multi!==false;
  const key=(id,copy)=>id+'_'+copy;
  const cmp=(a,b)=>{
    for(let i=0;i<a.length;i++){const d=a[i]-b[i];if(Math.abs(d)>eps)return d;}
    return 0;
  };
  if(!finite(margin)||margin<0||!finite(gap)||gap<.01)
    throw Error('Rand und Teileabstand prüfen. Der Teileabstand muss mindestens 0,01 mm betragen.');
  const stocks=new Map(),types=new Map(),tasks=[];
  const materials=new Map();
  const rect=(w,h)=>G.shape({rings:[[[0,0],[w,0],[w,h],[0,h]]]},0,false);
  for(const entry of cfg.stocks||[]){
    const {id,materialId,w,h,qty,price=0}=entry;
    if(id===undefined||stocks.has(id)||!integer(qty)||qty<0||!finite(price)||price<0||
       !(finite(w)&&w>0&&finite(h)&&h>0))
      throw Error('Plattenformat, Menge, Kennung oder Preis im Lager prüfen.');
    const zones=(entry.zones||[]).map(z=>G.zone(z,w,h));
    const data={id,materialId,w,h,qty,price,zones,area:w*h,usable:Math.max(0,w-2*margin)*Math.max(0,h-2*margin),
                opts:{w,h,gap,margin}};
    stocks.set(id,data);
    if(!materials.has(materialId))materials.set(materialId,[]);
    materials.get(materialId).push(data);
  }
  let trace=-Infinity, checks=0, timedOut=false,attempts=0,pass=0,portion=0;
  let nTries=cfg.thorough===false?Math.max(7,2*want):Math.max(12,4*want);
  function tick(force=false){
    if(!force&&++checks%64)return;
    const t=now();
    if(t>=deadline)throw timeout;
    if(t>trace+70){
      progress(Math.min(.99,Math.max((pass+portion)/nTries,(t-start)/budget)));
      trace=t;
    }
  }
  progress(0);
  // Only dimensions, not polygon trees, are computed for all possible angles.
  // On large profiles, support points of the convex hull give the same bounds.
  function hull(ring){
    const pts=ring.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    function chain(points){
      const out=[];
      for(const q of points){
        while(out.length>1){
          const a=out[out.length-2],b=out[out.length-1];
          if((b[0]-a[0])*(q[1]-a[1])>(b[1]-a[1])*(q[0]-a[0]))break;
          out.pop();
        }
        out.push(q);
      }
      out.pop();
      return out;
    }
    const a=chain(pts);
    return a.concat(chain(pts.reverse()));
  }
  function dimensions(ring,step){
    const outline=ring.length>128&&step<=30?hull(ring):ring;
    const n=outline.length,out=[];
    // The maximizing vertex moves monotonically over a convex polygon.
    const indices=[0,0,0,0];
    function support(x,y,k){
      let i=indices[k];
      const dot=j=>x*outline[j][0]+y*outline[j][1];
      while(dot((i+1)%n)>dot(i))i=(i+1)%n;
      while(dot((i+n-1)%n)>dot(i))i=(i+n-1)%n;
      indices[k]=i;
      return dot(i);
    }
    for(let angle=0;angle<360;angle+=step){
      const a=angle*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);
      let w,h;
      if(outline!==ring&&n>8){
        w=support(cs,-sn,0)+support(-cs,sn,1);
        h=support(sn,cs,2)+support(-sn,-cs,3);
      }else{
        let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
        for(const [x,y] of outline){
          const u=cs*x-sn*y,v=sn*x+cs*y;
          if(u<l)l=u;if(u>r)r=u;if(v<t)t=v;if(v>b)b=v;
        }
        w=r-l;h=b-t;
      }
      out.push({angle,w,h});
    }
    return out;
  }
  const inBox=(d,w,h)=>d.w<=w+eps&&d.h<=h+eps;
  const forSheet=(d,s)=>inBox(d,s.w-2*margin,s.h-2*margin);
  parts.forEach((p,id)=>{
    if(!integer(p.qty)||p.qty<0||tasks.length+p.qty>500)throw Error('Bitte maximal 500 Werkstücke wählen.');
    if(!p.qty)return;
    const step=(p.step===0?cfg.step:p.step)??cfg.step??90;
    if(!integer(step)||step<1||step>360)throw Error('Bitte eine Drehung von 1° bis 360° wählen.');
    const outer=Math.abs(G.signed(p.rings[0])),net=outer-p.rings.slice(1).reduce((a,r)=>a+Math.abs(G.signed(r)),0);
    if(!finite(net)||net<=0)throw Error('Ungültige Fläche bei Teil '+(id+1)+'.');
    const rot=dimensions(p.rings[0],step);
    const stockList=materials.get(p.materialId)||[];
    const fits=stockList.filter(s=>rot.some(d=>forSheet(d,s)));
    const offered=fits.filter(s=>s.qty>0);
    const reason=!stockList.length?'material':!fits.length?'oversize':!offered.length?'stock':'';
    const t={id,p,outer,net,step,rot,offered,reason,n:p.rings.reduce((a,r)=>a+r.length,0),
             perimeter:p.rings.reduce((sum,r)=>sum+r.reduce((v,q,j)=>v+Math.sqrt(G.sq(q,r[(j+1)%r.length])),0),0)};
    types.set(id,t);
    for(let copy=0;copy<p.qty;copy++)tasks.push({id,copy,t});
  });
  const cache=new Map();
  let points=0;
  function shape(t,angle){
    const k=key(t.id,angle);
    if(cache.has(k)){
      const hit=cache.get(k);cache.delete(k);cache.set(k,hit);return hit.s;
    }
    const s=G.shape(t.p,angle,holes);
    while(cache.size&&(cache.size>=500||points+t.n>100000)){
      const [old,entry]=cache.entries().next().value;
      cache.delete(old);points-=entry.n;
    }
    cache.set(k,{s,n:t.n});points+=t.n;
    return s;
  }
  const lockCopies=new Set(),fixed=new Map(),reserved=new Map();
  if(cfg.seedSheets){
    for(const [i,id] of cfg.seedSheets.entries()){
      const stock=stocks.get(id),n=(reserved.get(id)||0)+1;
      if(!stock||!integer(i)||n>stock.qty)throw Error('Die Ausgangsplatten stimmen nicht mit dem Bestand überein.');
      fixed.set(i,{stock,list:stock.zones.slice(),placements:[]});
      reserved.set(id,n);
    }
  }
  for(const a of cfg.locks||[]){
    const t=types.get(a.id),stock=stocks.get(a.stockId),k=key(a.id,a.copy);
    if(!t||!integer(a.copy)||a.copy<0||a.copy>=t.p.qty||lockCopies.has(k))
      throw Error('Eine Fixierung verweist auf ein fehlendes oder doppelt fixiertes Werkstück.');
    if(!stock||!integer(a.sheet)||a.sheet<0||t.p.materialId!==stock.materialId)
      throw Error('Material oder Plattenformat passt nicht zur Fixierung von Teil '+(a.id+1)+'.');
    if(!finite(a.angle)||a.angle<0||a.angle>=360||((t.p.step||cfg.step>=180)&&a.angle%t.step)||!finite(a.x)||!finite(a.y))
      throw Error('Winkel oder Position einer Fixierung ist nicht mehr erlaubt.');
    if(!fixed.has(a.sheet)){
      const qty=(reserved.get(stock.id)||0)+1;
      if(qty>stock.qty)throw Error('Der Bestand reicht für die fixierten Platten nicht aus.');
      reserved.set(stock.id,qty);
      fixed.set(a.sheet,{stock,list:stock.zones.slice(),placements:[]});
    }
    const group=fixed.get(a.sheet),s=shape(t,a.angle);
    if(group.stock!==stock||!G.valid(s,a.x,a.y,group.list,stock.opts))
      throw Error('Fixiertes Teil '+(a.id+1)+' kollidiert mit dem Rand, einem Werkstück oder einer Sperrfläche.');
    const lock={id:a.id,copy:a.copy,x:a.x,y:a.y,s,locked:true};
    group.placements.push(lock);group.list.push(lock);lockCopies.add(k);
  }
  if(!multi&&fixed.size>1)throw Error('Für die Fixierungen werden mehrere Platten benötigt.');
  const seeds=[...fixed.entries()].sort((a,b)=>a[0]-b[0]).map(e=>e[1]);
  const remaining=tasks.filter(x=>!lockCopies.has(key(x.id,x.copy)));

  function sheet(stock){
    return {stock,all:stock.zones.slice(),items:[],pockets:[],failed:new Set(),r:margin,b:margin};
  }
  function insert(page,a){
    page.all.push(a);page.items.push(a);
    page.r=Math.max(page.r,a.x+a.s.w);page.b=Math.max(page.b,a.y+a.s.h);
    for(const h of a.s.holes){
      if(h.w>2*gap&&h.h>2*gap)page.pockets.push({
        l:a.x+h.l+gap,t:a.y+h.t+gap,r:a.x+h.r-gap,b:a.y+h.b-gap,
        area:h.area,owner:a,ring:h.r0,failed:new Set()
      });
    }
    if(a.s.holes.length)page.pockets.sort((a,b)=>a.area-b.area);
  }
  // Estimate non-cutting travel between real contour start points. Finish all
  // children in an aperture before that aperture, and all holes before the rim.
  function travel(page){
    const nodes=[],links=new Map(),ready=new Set();
    for(const a of page.items){
      const rows=a.s.rings.map(r=>{
        const node={x:a.x+r[0][0],y:a.y+r[0][1],parent:null,children:0};
        nodes.push(node);return node;
      });
      for(let j=1;j<rows.length;j++){rows[j].parent=rows[0];rows[0].children++;}
      links.set(a,rows);
    }
    let nested=0;
    for(const a of page.items){
      const host=G.host(a,page.items);
      if(!host)continue;
      nested++;
      const parent=links.get(host.part)[host.index+1];
      links.get(a)[0].parent=parent;parent.children++;
    }
    for(const node of nodes)if(!node.children)ready.add(node);
    let x=0,y=page.stock.h,distance=0;
    while(ready.size){
      let nearest,least=Infinity,i=0;
      for(const v of ready){
        const d=(v.x-x)**2+(v.y-y)**2;
        if(d<least){least=d;nearest=v;}
        if(++i>=1024)break;
      }
      x=nearest.x;y=nearest.y;distance+=Math.sqrt(least);ready.delete(nearest);
      if(nearest.parent&&!--nearest.parent.children)ready.add(nearest.parent);
    }
    return {distance,nested};
  }
  function summarize(pages,missing,method){
    const sheets=[],stockIds=[],remnants=[];
    let area=0,net=0,cost=0,distance=0,nested=0,largest=0;
    for(const page of pages){
      const raw=[],stock=page.stock;
      for(const a of page.items){
        raw.push({id:a.id,copy:a.copy,x:a.x,y:a.y,angle:a.s.angle,...(a.locked?{locked:true}:{})});
        net+=types.get(a.id).net;
      }
      sheets.push(raw);stockIds.push(stock.id);
      area+=stock.area;cost+=stock.price;
      const trip=travel(page);distance+=trip.distance;nested+=trip.nested;
      const left=G.remnant(page,margin,gap);remnants.push(left);largest=Math.max(largest,left.area);
    }
    return {sheets,stockIds,missing,method,remnants,
      metrics:{area,net,waste:Math.max(0,area-net),remnant:largest,cost,travel:distance,nested}};
  }
  const rule=t=>cfg.fillOnly&&cfg.fillRules?.[t.id];
  const required=t=>{const r=rule(t);return r&&t.copy<r.base+r.min?1:0;};
  const priority=t=>rule(t)?.priority||0;
  function ranking(p){
    if(cfg.fillOnly&&cfg.fillRules){
      const lost=[0,0,0,0];
      for(const t of p.missing){
        if(!rule(t))continue;
        lost[0]+=required(t);
        lost[4-priority(t)]++;
      }
      return [...lost,p.metrics.waste,p.metrics.travel];
    }
    if(cfg.seedSheets)return [p.missing.length,-p.metrics.remnant,p.metrics.travel];
    if(cfg.fillOnly)return [p.metrics.waste,p.missing.length,p.metrics.travel];
    const n=p.sheets.length,{waste,remnant,cost,travel,nested}=p.metrics;
    const score={
      cost:[cost,waste,n,-remnant,travel],
      waste:[waste,n,cost,-remnant,travel],
      remnant:[n,-remnant,waste,cost,travel],
      travel:[travel,n,waste,cost,-remnant],
      sheets:[n,waste,cost,-remnant,travel]
    };
    return [p.missing.length,...(score[goal]||score.waste).slice(0,3),-nested,...(score[goal]||score.waste).slice(3)];
  }
  const names=['Zeilen','Spalten','Kompakte Fläche','Reststreifen','Kurze Wege','Plattenbelegung'];
  const orders=[
    t=>-t.outer,t=>-Math.max(t.p.w,t.p.h),t=>-t.p.w*t.p.h,t=>-t.p.h,t=>-t.net,t=>-t.p.w,
    t=>t.offered.length,t=>-t.perimeter,t=>-(t.outer-t.net),t=>-Math.min(t.p.w,t.p.h),
    t=>-t.p.qty,t=>t.id
  ];
  const orderNames=['Außenfläche','Längste Kante','Rechteckfläche','Höhe','Materialfläche','Breite','Formatauswahl','Umfang','Ausschnitte','Kürzeste Kante','Stückzahl','Zeichenreihenfolge'];
  const preferences={cost:'price',waste:'small',remnant:'large',travel:'small',sheets:'large'};
  const stockNames={small:'kleine Platten',large:'große Platten',price:'Preis je Platte',rate:'Preis je m²',fit:'Flächenbedarf'};
  function variantSet(t,region,mode,thorough){
    const w=region.r-region.l,h=region.b-region.t;
    const opts=t.rot.filter(d=>inBox(d,w,h));
    if(opts.length<2)return opts;
    const capacity=d=>Math.floor((w+gap+eps)/(d.w+gap))*Math.floor((h+gap+eps)/(d.h+gap));
    const key=d=>mode===0?[d.h,d.w,d.angle]:mode===1?[d.w,d.h,d.angle]:
      mode===5?[-capacity(d),d.w*d.h,d.angle]:mode===3?[Math.min(d.w/w,d.h/h),d.angle]:
      [d.w*d.h,d.angle];
    const sorted=opts.map(d=>({d,k:key(d)})).sort((a,b)=>cmp(a.k,b.k)).map(a=>a.d);
    if(opts.length<=12)return sorted;
    const queue=new Set(sorted.slice(0,3));
    for(const d of opts)if(d.angle%90===0)queue.add(d);
    for(const d of opts)if(d.angle%45===0)queue.add(d);
    for(const d of sorted.slice(0,8))queue.add(d);
    if(thorough){
      // Probe broad increments first, then converge to the user's angular grid.
      for(const step of [15,5,1])for(const d of sorted)if(d.angle%step===0)queue.add(d);
    }
    return [...queue];
  }
  function fit(page,t,mode,thorough){
    if(page.failed.has(t.id))return null;
    const stock=page.stock,items=page.all;
    const quick=remaining.length>=80&&pass<2;
    // Long runs of identical blanks are common. Seed two complete layouts
    // before spending the time budget on non-orthogonal orientations.
    const last=page.items.at(-1);
    if(quick&&!page.pockets.length&&last?.id===t.id&&last.s.rect){
      const {x,y,s}=last,right=x+s.w+gap,below=y+s.h+gap;
      const candidates=mode===0?[[right,y],[margin,below]]:[[x,below],[right,margin]];
      for(const [u,v] of candidates){
        if(G.valid(s,u,v,items,stock.opts))return {x:u,y:v,s};
      }
    }
    function zone(region){
      const hole=!!region.owner,side=mode===1;
      const l=region.l,top=region.t;
      const last=page.items.at(-1),prev=last?.s.rings[0][0];
      const px=last?last.x+prev[0]:0,py=last?last.y+prev[1]:stock.h;
      let hit=null;
      let options=variantSet(t,region,mode,thorough);
      if(quick&&options.length>4)options=options.filter((d,i)=>i===0||d.angle%90===0);
      const rectSeen=new Set();
      for(let j=0;j<options.length;j++){
        tick();
        const {angle,w,h}=options[j];
        const right=region.r-w,bottom=region.b-h;
        const cells=Math.floor((region.r-l+gap+eps)/(w+gap))*Math.floor((region.b-top+gap+eps)/(h+gap));
        let s;
        const signature=w.toFixed(7)+'_'+h.toFixed(7);
        if(mode!==4&&rectSeen.has(signature))continue;
        function score(x,y){
          const a=Math.max(page.r,x+w)-margin,b=Math.max(page.b,y+h)-margin;
          if(mode===1)return [x+w,y,x,angle];
          if(mode===2)return [a*b,y+h,x,angle];
          if(mode===3)return [Math.min(a/stock.w,b/stock.h),a*b,y+h,x,angle];
          if(mode===4){
            const q=s.rings[0][0];
            return [(x+q[0]-px)**2+(y+q[1]-py)**2,a*b,angle];
          }
          if(mode===5)return [-cells,y+h,x,angle];
          return [y+h,x,y,angle];
        }
        if(mode!==4&&hit&&cmp(score(l,top),hit.rank)>=0)continue;
        s=shape(t,angle);
        if(s.rect)rectSeen.add(signature);
        function check(x,y){
          if(!hole&&s.arcs){
            x=clamp(x,l-s.tr.l,region.r-s.tr.r);y=clamp(y,top-s.tr.t,region.b-s.tr.b);
          }
          if(x<l-eps||y<top-eps||x>right+eps||y>bottom+eps)return false;
          tick();
          const rank=score(x,y);
          if(hit&&cmp(rank,hit.rank)>=0)return false;
          if(!G.valid(s,x,y,items,stock.opts))return false;
          if(hole){
            const [u,v]=s.rings[0][0];
            if(!G.inside([u+x-region.owner.x,v+y-region.owner.y],region.ring))return false;
          }
          hit={x,y,s,rank};
          return true;
        }
        if(check(l,top)&&mode!==4)continue;
        if(mode===4)check(clamp(px-s.rings[0][0][0],l,right),clamp(py-s.rings[0][0][1],top,bottom));
        if(hole)check((l+right)/2,(top+bottom)/2);
        // Fixed anchors preserve exact contacts even for non-integer dimensions.
        const X=new Set(),Y=new Set();
        const xt=x=>{if(x>=l-eps&&x<=right+eps)X.add(Math.round(x*1e8)/1e8);};
        const yt=y=>{if(y>=top-eps&&y<=bottom+eps)Y.add(Math.round(y*1e8)/1e8);};
        xt(l);xt(right);yt(top);yt(bottom);
        if(hole){xt((l+right)/2);yt((top+bottom)/2);}
        let irregular=!s.rect;
        for(const b of items){
          if(hole&&(b===region.owner||b.x>region.r+gap||b.y>region.b+gap||b.x+b.s.w<l-gap||b.y+b.s.h<top-gap))continue;
          const pad=gap+(b.s.clearance||0);
          xt(b.x);xt(b.x+b.s.w+pad);xt(b.x-w-pad);xt(b.x+b.s.w-w);
          yt(b.y);yt(b.y+b.s.h+pad);yt(b.y-h-pad);yt(b.y+b.s.h-h);
          if(!b.s.rect){
            irregular=true;
            const pts=b.s.rings[0];
            if(pts.length<26)for(const p of pts){
              xt(b.x+p[0]+pad);xt(b.x+p[0]-w-pad);yt(b.y+p[1]+pad);yt(b.y+p[1]-h-pad);
            }
          }
        }
        const asc=(a,b)=>a-b;
        function scan(xset,yset,limit){
          let xa=Array.from(xset).sort(asc),ya=Array.from(yset).sort(asc);
          if(side)[xa,ya]=[ya,xa];
          for(const yy of ya){
            if(mode!==4&&hit&&cmp(side?score(yy,top):score(l,yy),hit.rank)>=0)break;
            for(const xx of xa){
              const x=side?yy:xx,y=side?xx:yy;
              if(mode!==4&&hit&&cmp(score(x,y),hit.rank)>=0)break;
              if(check(x,y)&&[0,1,5].includes(mode))return;
              if(--limit<=0)return;
            }
          }
        }
        scan(X,Y,j<12?16000:350);
        if((irregular||hole)&&(!hit||items.length<=35)&&j<18){
          if(Math.abs(w-h)<eps)for(const b of items){
            const u=b.x+b.s.w/2-w/2,v=b.y+b.s.h/2-h/2,R=(b.s.w+w)/2+gap+(b.s.clearance||0);
            if(Math.abs(b.s.w-b.s.h)<eps)for(let k=0;k<12;k++)check(u+R*Math.cos(k*Math.PI/6),v+R*Math.sin(k*Math.PI/6));
          }
          if(hole||!hit||items.length<12){
            const div=thorough?26:10,xa=[],ya=[];
            for(let i=0;i<=div;i++){xa.push(l+(right-l)*i/div);ya.push(top+(bottom-top)*i/div);}
            scan(xa,ya,1000);
          }
          if(hit&&hit.s===s&&mode!==4){
            // Bisection is used for compaction only. Never accept an unchecked move.
            for(let k=0;k<2;k++)for(const axis of side?[0,1]:[1,0]){
              let span=axis?hit.y-top:hit.x-l;
              for(let n=0;n<21&&span>.0001;n++){
                if(!check(hit.x-(axis?0:span),hit.y-(axis?span:0)))span*=.5;
              }
            }
          }
        }
      }
      return hit;
    }
    for(const region of page.pockets){
      if(region.failed.has(t.id)||region.area<=t.outer)continue;
      const hit=zone(region);
      if(hit)return hit;
      region.failed.add(t.id);
    }
    const hit=zone({l:margin,t:margin,r:stock.w-margin,b:stock.h-margin});
    if(!hit)page.failed.add(t.id);
    return hit;
  }
  const plans=[],seen=new Set(),tried=new Set();
  const first=preferences[goal]||'small';
  const stockOrders=[...new Set([first,'small','large','price','rate','fit'])];
  function one(orderIdx,mode,stockMode,deep){
    const pages=seeds.map((seed,i)=>{
      const page=sheet(seed.stock);
      const reserve=cfg.fillOnly&&cfg.fillReserves?.[i];
      if(reserve)page.all.push(G.zone(reserve,seed.stock.w,seed.stock.h));
      for(const row of seed.placements)insert(page,row);
      return page;
    });
    const used=new Map(reserved),missing=[],empty=new Map(),catalog=new Map();
    const order=remaining.slice().sort((a,b)=>required(b)-required(a)||priority(b)-priority(a)||orders[orderIdx](a.t)-orders[orderIdx](b.t)||
      b.t.outer-a.t.outer||a.id-b.id||a.copy-b.copy);
    const needs=new Map();
    for(const task of order){
      const id=task.t.p.materialId;
      needs.set(id,(needs.get(id)||0)+task.t.net);
    }
    const keys=[];
    for(const t of types.values()){
      const rank=s=>{
        const area=needs.get(t.p.materialId)||0;
        if(stockMode==='price')return [s.price,s.area];
        if(stockMode==='rate')return [s.price/Math.max(1,s.usable),s.area];
        if(stockMode==='large')return [-s.usable,s.price];
        if(stockMode==='fit')return [s.usable>=area?0:1,Math.abs(s.usable-area),s.price];
        return [s.area,s.price];
      };
      const list=t.offered.slice().sort((a,b)=>cmp(rank(a),rank(b)));
      catalog.set(t.id,list);keys.push(list.map(s=>s.id));
    }
    const code=JSON.stringify([order.map(v=>v.id),mode,keys,deep,remaining.length>=80&&pass<2]);
    if(tried.has(code))return null;
    tried.add(code);attempts++;
    let i=0;
    try{
      for(;i<order.length;i++){
        portion=i/order.length;
        tick(true);
        const {t,id,copy}=order[i],offers=catalog.get(id);
        let reason=t.reason||'stock',placed=false;
        for(const page of pages){
          if(cfg.fillOnly&&cfg.fillPage>=0&&page!==pages[cfg.fillPage])continue;
          if(!offers.includes(page.stock))continue;
          reason='space';
          const a=fit(page,t,mode,deep);
          if(a){insert(page,{...a,id,copy});placed=true;break;}
        }
        if(!placed&&!cfg.fillOnly&&(multi||!pages.length))for(const stock of offers){
          const n=used.get(stock.id)||0;
          if(n>=stock.qty)continue;
          if(!empty.has(stock.id))empty.set(stock.id,sheet(stock));
          const page=empty.get(stock.id);
          const a=fit(page,t,mode,deep);
          if(!a){reason='space';continue;}
          empty.delete(stock.id);used.set(stock.id,n+1);
          insert(page,{...a,id,copy});pages.push(page);placed=true;break;
        }
        if(!placed)missing.push({id,copy,oversize:reason==='oversize',reason});
      }
    }catch(error){
      if(error!==timeout)throw error;
      timedOut=true;
      if(plans.length)return null;
      for(;i<order.length;i++){
        const {id,copy,t}=order[i];
        missing.push({id,copy,oversize:t.reason==='oversize',reason:t.reason||'timeout'});
      }
    }
    const method=[names[mode],orderNames[orderIdx],...(stocks.size>1?[stockNames[stockMode]]:[])].join(' · ');
    return summarize(pages,missing,method);
  }
  // The headless solver remains synchronous. In a live worker, yield at
  // completed layouts to process time extensions without losing the best one.
  function* search(){
  for(pass=0;pass<nTries;pass++){
    portion=0;
    const idx=pass%12,mode=[0,1,0,5,4,2,3,1,5,4,2,3][idx];
    const stockMode=stockOrders[[0,0,1,2,0,3,4,1,0,2,4,3][idx]%stockOrders.length];
    const plan=one((idx+Math.floor(pass/12)*5)%12,mode,stockMode,pass>=5&&cfg.thorough!==false);
    if(plan){
      const sig=JSON.stringify(plan.sheets.map((list,i)=>[plan.stockIds[i],
        list.map(a=>[a.id,a.x.toFixed(5),a.y.toFixed(5),a.angle]).sort()]));
      if(!seen.has(sig)){
        seen.add(sig);plans.push(plan);
        plans.sort((a,b)=>cmp(ranking(a),ranking(b)));
        if(plans.length>want)plans.pop();
      }
    }
    if(control){
      if(plan||pass===0||timedOut)control.snapshot({best:plans[0],attempts,elapsedMs:Math.round(now()-start),variants:plans.length});
      if(plan||timedOut)yield;
      if(control.extra>0){
        const more=Math.min(3600*1000-budget,control.extra*1000);
        budget+=more;deadline=start+budget;control.extra=0;
        if(timedOut&&now()<deadline){
          // Give the interrupted order another chance with the new deadline.
          timedOut=false;tried.clear();pass--;continue;
        }
      }
    }
    if(timedOut||remaining.length===0||(cfg.fillOnly&&!cfg.seedSheets&&plan&&!plan.missing.length))break;
    if(now()>=deadline){timedOut=true;break;}
  }
  progress(1);
  return {plans,timedOut,attempts,elapsedMs:Math.round(now()-start)};
  }
  const runner=search();
  if(!control)return runner.next().value;
  return (async()=>{
    for(;;){
      const step=runner.next();
      if(step.done)return step.value;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
  })();
}
if(typeof module!=='undefined')module.exports=advancedNest;
