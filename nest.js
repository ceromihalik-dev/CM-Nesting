/* Deterministic nesting. Try several orders, using the actual boundaries for every fit. */
function nest(parts,cfg,progress=()=>{}){
  const G=makeGeometry(), eps=1e-7, g=cfg.gap, m=cfg.margin;
  if(!(g>=0.01&&m>=0&&cfg.w>2*m&&cfg.h>2*m))throw Error('Ungültige Maße für Abstand, Rand oder Platte.');
  function rotations(p){
    let out=[];
    for(let i=0;i<360;i+=cfg.step){
      const s=G.shape(p,i,cfg.holes);
      if(s.w>cfg.w-2*m+eps || s.h>cfg.h-2*m+eps)continue;
      if(s.rect&&out.some(z=>Math.abs(z.w-s.w)<eps&&Math.abs(z.h-s.h)<eps))continue;
      out.push(s);
    }
    return out;
  }
  let tasks=[],idx=0;
  parts.forEach((p,id)=>{
    if(!p.qty)return;
    const variants=rotations(p);
    for(let i=0;i<p.qty;i++)tasks.push({id,i,idx:idx++,variants,p,outer:Math.abs(G.signed(p.rings[0]))});
  });
  const num=tasks.length;
  const strategies=[
    (a,b)=>b.outer-a.outer,
    (a,b)=>Math.max(b.p.w,b.p.h)-Math.max(a.p.w,a.p.h)||b.outer-a.outer,
    (a,b)=>b.p.w*b.p.h-a.p.w*a.p.h||b.outer-a.outer,
    (a,b)=>b.p.h-a.p.h||b.p.w-a.p.w
  ];
  const tries=cfg.thorough?4:1;
  const checkedOrders=new Set();
  let best=null, trace=0;
  function fit(task,items,side){
    let bestSpot=null;
    const same=(a,b)=>Math.abs(a-b)<eps;
    function better(s,t){
      if(!t)return true;
      for(let i=0;i<s.length;i++)if(!same(s[i],t[i]))return s[i]<t[i];
      return false;
    }
    const boxes=[];
    for(let b of items)for(let h of b.s.holes){
      if(b.tried?.get(task.id)?.has(h.index)||h.area<=task.outer || !task.variants.some(s=>s.w+2*g<=h.w+eps && s.h+2*g<=h.h+eps))continue;
      boxes.push({x:b.x+h.l,y:b.y+h.t,w:h.w,h:h.h,area:h.area,owner:b,index:h.index});
    }
    boxes.sort((a,b)=>a.area-b.area);
    function tryRegion(region){
      const hole=!!region;
      let hit=null;
      for(const s of task.variants){
        const w=s.w,h=s.h;
        let l=hole?region.x+g:m,t=hole?region.y+g:m;
        let r=hole?region.x+region.w-g-w:cfg.w-m-w,d=hole?region.y+region.h-g-h:cfg.h-m-h;
        if(l>r+eps||t>d+eps)continue;
        function score(x,y){
          return side?[x+w,y,x,s.angle]:[y+h,x,y,s.angle];
        }
        // Inside a cutout keep candidates compact near its top left edge.
        function check(x,y){
          if(!hole&&(s.arcs||task.p.envelope099)){
            x=Math.max(l-s.tr.l,Math.min(x,cfg.w-m-s.tr.r));
            y=Math.max(t-s.tr.t,Math.min(y,cfg.h-m-s.tr.b));
          }
          if(x<l-eps||y<t-eps||x>r+eps||y>d+eps)return false;
          const rank=score(x,y);
          if(hit&&!better(rank,hit.rank))return false;
          if(!G.valid(s,x,y,items,cfg))return false;
          const pos={x,y,s,rank};
          if(hole&&!G.host(pos,items))return false;
          hit=pos;
          return true;
        }
        if(!items.length){check(l,t);continue;}
        if(hit&&!better(score(l,t),hit.rank))continue;
        if(check(l,t))continue;
        if(hole)check((l+r)/2,(t+d)/2);
        // Generate offsets at contour extrema and at existing bounding edges.
        const X=new Set(),Y=new Set();
        const xt=x=>{if(x>=l-eps&&x<=r+eps)X.add(Math.round(x*1e8)/1e8);};
        const yt=y=>{if(y>=t-eps&&y<=d+eps)Y.add(Math.round(y*1e8)/1e8);};
        xt(l);xt(r);yt(t);yt(d);
        if(hole){xt((l+r)/2);yt((t+d)/2);}
        let irregular=!s.rect;
        for(let b of items){
          if(hole&&(b===region.owner || b.x>r+w+g||b.y>d+h+g||b.x+b.s.w<l-g||b.y+b.s.h<t-g))continue;
          if(task.p.envelope099||b.s.tr.l<-eps||b.s.tr.t<-eps||b.s.tr.r>b.s.w+eps||b.s.tr.b>b.s.h+eps){
            xt(b.x+b.s.tr.r+g-s.tr.l);xt(b.x+b.s.tr.l-s.tr.r-g);
            yt(b.y+b.s.tr.b+g-s.tr.t);yt(b.y+b.s.tr.t-s.tr.b-g);
          }
          xt(b.x);xt(b.x+b.s.w+g);xt(b.x-w-g);xt(b.x+b.s.w-w);
          yt(b.y);yt(b.y+b.s.h+g);yt(b.y-h-g);yt(b.y+b.s.h-h);
          if(!b.s.rect){
            irregular=true;
            const pts=b.s.rings[0];
            if(pts.length<26)for(let p of pts){
              xt(b.x+p[0]+g);xt(b.x+p[0]-w-g);yt(b.y+p[1]+g);yt(b.y+p[1]-h-g);
            }
          }
        }
        const order=(a,b)=>a-b;
        function scan(xset,yset,limit){
          let xa=Array.from(xset).sort(order),ya=Array.from(yset).sort(order);
          if(side)[xa,ya]=[ya,xa];
          for(let yy of ya){
            if(hit&&yy+(side?w:h)>hit.rank[0]+eps)break;
            for(let xx of xa){
              const x=side?yy:xx,y=side?xx:yy;
              if(hit&&!better(score(x,y),hit.rank))break;
              if(check(x,y)||--limit<=0)return;
            }
          }
        }
        scan(X,Y,18000);
        if((irregular||hole)&&(!hit||items.length<=45)){
          // Tangencies of bounding circles add close, staggered arrangements.
          for(const b of items){
            const u=b.x+b.s.w/2-w/2,v=b.y+b.s.h/2-h/2,R=(b.s.w+w)/2+g;
            if(Math.abs(w-h)<eps&&Math.abs(b.s.w-b.s.h)<eps)for(let k=0;k<12;k++)check(u+R*Math.cos(k*Math.PI/6),v+R*Math.sin(k*Math.PI/6));
          }
          // Grid fallback captures concave pockets and curved holes.
          const div=hole?(cfg.thorough?22:12):(cfg.thorough?32:16);
          if(hole||!hit||items.length<20){
            let xa=new Set(),ya=new Set();
            for(let i=0;i<=div;i++){xa.add(l+(r-l)*i/div);ya.add(t+(d-t)*i/div);}
            scan(xa,ya,1500);
          }
          if(hit&&hit.s===s){
            // Refine from a valid position without jumping to a failed one.
            for(let k=0;k<2;k++)for(let axis of side?[0,1]:[1,0]){
              let span=axis?hit.y-t:hit.x-l;
              if(span<.001)continue;
              for(let j=0;j<20&&span>.0001;j++){
                if(!check(hit.x-(axis?0:span),hit.y-(axis?span:0)))span*=.5;
              }
            }
          }
        }
      }
      return hit;
    }
    for(const region of boxes){
      bestSpot=tryRegion(region);
      if(bestSpot)return bestSpot;
      // The free space in this pocket can only decrease for subsequent copies.
      const cache=region.owner.tried??=new Map();
      if(!cache.has(task.id))cache.set(task.id,new Set());
      cache.get(task.id).add(region.index);
    }
    return tryRegion(null);
  }
  function isBetter(a,b){
    if(!b)return true;
    if(a.missing.length!==b.missing.length)return a.missing.length<b.missing.length;
    if(a.sheets.length!==b.sheets.length)return a.sheets.length<b.sheets.length;
    if(a.nested!==b.nested)return a.nested>b.nested;
    return a.used<b.used-eps;
  }
  for(let turn=0;turn<tries;turn++){
    let order=tasks.slice().sort(strategies[turn]),sheets=[],missing=[],failed=[];
    const signature=(turn%2)+'|'+order.map(t=>t.id).join(',');
    if(checkedOrders.has(signature))continue;
    checkedOrders.add(signature);
    if(cfg.lanes&&(checkedOrders.size-1)%cfg.lanes!==cfg.lane)continue;
    let i=0;
    for(const t of order){
      if(Date.now()-trace>90){progress((turn+i/(num||1))/tries);trace=Date.now();}
      i++;
      let placed=false;
      if(t.variants.length)for(let j=0;j<=sheets.length;j++){
        if(j===sheets.length&&j>0&&!cfg.multi)break;
        if(failed[j]?.has(t.id))continue;
        const list=sheets[j]||[];
        const fitHere=fit(t,list,turn%2);
        if(!fitHere){(failed[j]??=new Set()).add(t.id);continue;}
        if(!sheets[j])sheets.push(list);
        list.push({...fitHere,id:t.id,copy:t.i});
        placed=true;break;
      }
      if(!placed)missing.push({id:t.id,copy:t.i,oversize:!t.variants.length});
    }
    const nested=sheets.reduce((acc,L)=>acc+L.filter(a=>G.host(a,L)).length,0);
    const used=sheets.reduce((acc,L)=>acc+Math.max(...L.map(b=>b.x+b.s.w))*Math.max(...L.map(b=>b.y+b.s.h)),0);
    let result={sheets,missing,nested,used,turn};
    if(isBetter(result,best))best=result;
  }
  progress(1);
  if(!best)return {attempts:0};
  const scoring=cfg.lanes?{turn:best.turn,rank:[best.missing.length,best.sheets.length,-best.nested,best.used]}:{};
  return {...scoring,sheets:best.sheets.map(L=>L.map(b=>({id:b.id,copy:b.copy,x:b.x,y:b.y,angle:b.s.angle}))),missing:best.missing};
}
if(typeof module!=='undefined')module.exports=nest;
