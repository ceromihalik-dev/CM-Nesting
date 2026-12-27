/* Dimensions belong to a sheet. References to real parts are resolved again
 * after a move. Point dimensions deliberately stay at the clicked coordinates. */
const dimensions=(()=>{
  let activePlan=null,page=-1,first=null,draft=null;
  const panel=document.createElement('div');
  panel.id='dimensionBar';panel.hidden=true;
  panel.innerHTML='<div><select id="measureMode" aria-label="Messart">'+
    '<option value="gap">Kürzester Abstand</option><option value="point">Punkt zu Punkt</option>'+
    '<option value="x">Waagerecht</option><option value="y">Senkrecht</option>'+
    '<option value="circle">Durchmesser / Radius</option></select>'+
    '<button id="keepMeasure" disabled>Festhalten</button><button id="dropMeasure" title="Letztes Maß auf dieser Platte entfernen" aria-label="Letztes Maß entfernen">'+icon('trash')+'</button>'+
    '<button id="endMeasure" title="Messen beenden" aria-label="Messen beenden">'+icon('x')+'</button></div><small id="measureTip"></small>';
  $('desk').appendChild(panel);
  const tool=$('measureButton'),select=$('measureMode');
  const same=(a,b)=>a&&b&&JSON.stringify(a)===JSON.stringify(b);
  function close(){
    activePlan=null;first=draft=null;panel.hidden=true;tool.classList.remove('on');$('desk').classList.remove('measuring');
  }
  function stop(){close();draw();}
  function reset(){
    first=draft=null;
    $('keepMeasure').disabled=true;
    $('measureTip').textContent=select.value==='gap'?'Teil, Plattenkante oder Sperrfläche wählen.':
      select.value==='circle'?'Auf eine Kreislinie oder einen Bogen klicken.':'Startpunkt wählen. Mit Alt ohne Konturfang messen.';
    draw();
  }
  tool.onclick=()=>{
    if(activePlan)return stop();
    if(!current().length)return toast('Bitte zuerst die Werkstücke anordnen.');
    if(mode!=='plan')setMode('plan');
    activePlan=result;page=sheet;tool.classList.add('on');
    $('desk').classList.add('measuring');panel.hidden=false;reset();
  };
  select.onchange=reset;$('endMeasure').onclick=stop;
  document.addEventListener('keydown',e=>{
    if(activePlan&&e.key==='Escape'&&!document.querySelector('dialog[open]')){e.preventDefault();e.stopPropagation();stop();}
  },true);
  function pins(){return (result?.dimensions||[]).filter(d=>d.page===sheet);}
  function store(data){result.dimensions=data;changed=true;renderTabs();reset();}
  $('keepMeasure').onclick=()=>{
    if(!draft||!activePlan)return;
    const all=result.dimensions||[];
    if(all.length>=100)return toast('Bis zu 100 Maße pro Plan möglich.');
    if(!all.some(x=>same(x,draft)))store([...all,draft]);else reset();
  };
  $('dropMeasure').onclick=()=>{const p=pins().at(-1);if(p)store(result.dimensions.filter(d=>d!==p));};
  function context(L){
    const board=sheetInfo(sheet),w=board.w,h=board.h;
    const sides=[[[0,0],[w,0]],[[w,0],[w,h]],[[w,h],[0,h]],[[0,h],[0,0]]];
    const objects=new Map();
    L.forEach(a=>objects.set('p'+a.id+'_'+a.copy,a));
    zoneShapes(board).forEach((a,i)=>objects.set('z'+i,a));
    sides.forEach(([a,b],i)=>objects.set('s'+i,G.line(a,b)));
    return {board,objects};
  }
  function resolve(d,ctx){
    if(d.kind==='gap'){
      const a=ctx.objects.get(d.from),b=ctx.objects.get(d.to);
      if(!a||!b)return null;
      const q=G.closest(a,b);
      return q&&{...q,text:units.length(q.distance,3)};
    }
    if(d.kind==='circle'){
      let x,y,r;
      if(d.from[0]==='z'){
        const zone=ctx.board.zones[+d.from.slice(1)];
        if(zone?.shape!=='circle')return null;
        r=zone.w/2;x=zone.x+r;y=zone.y+r;
      }else{
        const a=ctx.objects.get(d.from),arc=a?.s.arcs?.[d.ring]?.[d.i];
        if(!arc)return null;
        x=a.x+arc.x;y=a.y+arc.y;r=arc.r;
      }
      const c=Math.cos(d.angle),s=Math.sin(d.angle);
      return {a:[x-r*c,y-r*s],b:[x+r*c,y+r*s],text:'Ø '+units.decimal(2*r,3)+' · R '+units.length(r,3)};
    }
    const a=d.from,b=d.to.slice();
    if(d.kind==='x')b[1]=a[1];
    if(d.kind==='y')b[0]=a[0];
    return {a,b,guide:d.to,text:units.length(Math.sqrt(G.sq(a,b)),3)};
  }
  function find(e,ctx){
    const pos=point(e),pt=G.line(pos);
    const zone=e.target.closest('[data-obstacle]'),el=e.target.closest('[data-piece]');
    const a=el&&current()[+el.dataset.piece];
    const clicked=zone?'z'+zone.dataset.obstacle:a?'p'+a.id+'_'+a.copy:null;
    let key=clicked,hit;
    if(clicked&&(select.value==='gap'||select.value==='circle'))hit=G.closest(ctx.objects.get(clicked),pt);
    if(!hit){
      let bound=Infinity;
      for(const [id,b] of ctx.objects){
        const q=G.closest(b,pt,bound);
        if(q){key=id;hit=q;bound=q.distance;}
      }
    }
    return {key,hit,pos};
  }
  function down(e){
    if(!activePlan||e.button!==0)return false;
    e.preventDefault();e.stopPropagation();
    const ctx=context(current()),kind=select.value,{key,hit,pos}=find(e,ctx);
    let next;
    if(kind==='circle'){
      const a=ctx.objects.get(key),z=key[0]==='z'?ctx.board.zones[+key.slice(1)]:null;
      const arc=hit?.e?.arc;
      if(!arc&&z?.shape!=='circle'){
        $('measureTip').textContent='Kein bekannter Kreisbogen. Direkt auf eine runde Kante klicken.';return true;
      }
      const x=arc?a.x+arc.x:z.x+z.w/2,y=arc?a.y+arc.y:z.y+z.h/2;
      next={kind,page,from:key,ring:hit.e.ring,i:hit.e.i,angle:Math.atan2(pos[1]-y,pos[0]-x)};
    }else{
      const currentPoint=kind==='gap'?key:(!e.altKey&&hit?.distance*view.scale<=9?hit.a:pos);
      if(!first){
        first=currentPoint;draft=null;$('keepMeasure').disabled=true;
        $('measureTip').textContent=kind==='gap'?'Zweites Teil, Sperrfläche oder Plattenkante wählen.':'Endpunkt wählen.';
        draw();return true;
      }
      if(same(first,currentPoint)){$('measureTip').textContent='Bitte ein anderes Ziel wählen.';return true;}
      next={kind,page,from:first,to:currentPoint};first=null;
    }
    const line=resolve(next,ctx);
    if(line){
      draft=next;$('measureTip').textContent=line.text+' · Festhalten oder neu messen.';
      $('keepMeasure').disabled=false;
    }
    draw();return true;
  }
  function paint(line,px,accent=false){
    if(!line)return '';
    const {a,b,text,guide}=line,[x,y]=a,[u,v]=b;
    const lx=(x+u)/2,ly=(y+v)/2-px(14),w=px(7.1*text.length+13);
    const color=accent?'#ffbf6a':'#64e4ff';
    return '<g data-measure="'+esc(text)+'" pointer-events="none" stroke="'+color+'" stroke-width="'+px(1.65)+'">'+
      (guide?'<path d="M'+b+' L'+guide+'" stroke-dasharray="'+px(3)+' '+px(3)+'"/>':'')+
      '<path d="M'+a+' L'+b+'"/><circle cx="'+x+'" cy="'+y+'" r="'+px(3)+'" fill="#17232d"/><circle cx="'+u+'" cy="'+v+'" r="'+px(3)+'" fill="#17232d"/>'+
      '<rect x="'+(lx-w/2)+'" y="'+(ly-px(10))+'" width="'+w+'" height="'+px(20)+'" rx="'+px(4)+'" fill="#17232d" stroke-width="'+px(1)+'"/>'+
      '<text x="'+lx+'" y="'+ly+'" fill="'+color+'" style="font-family:Mono" stroke="none" font-size="'+px(11.5)+'" text-anchor="middle" dominant-baseline="central">'+esc(text)+'</text></g>';
  }
  function overlay(src,L,px){
    if(activePlan&&(src||result!==activePlan||page!==sheet))close();
    if(src||!L.length)return '';
    const moving=gesture?.moving&&gesture.drag,kept=pins();
    if(!activePlan&&!kept.length&&!moving)return '';
    const ctx=context(L);
    let markup=kept.map(d=>paint(resolve(d,ctx),px)).join('');
    if(activePlan){
      $('dropMeasure').disabled=!kept.length;
      if(draft){
        const line=resolve(draft,ctx);
        if(line&&$('measureTip').dataset.unit!==units.get()){
          $('measureTip').textContent=line.text+' · Festhalten oder neu messen.';
          $('measureTip').dataset.unit=units.get();
        }
        markup+=paint(line,px,true);
      }
      if(first){
        if(Array.isArray(first))markup+='<circle cx="'+first[0]+'" cy="'+first[1]+'" r="'+px(4)+'" fill="#ffbf6a" pointer-events="none"/>';
        else{
          const a=ctx.objects.get(first);
          if(a){
            const d=a.s.rings?pathD(a.s.rings):'M'+a.s.tr.l+' '+a.s.tr.t+' L'+a.s.tr.r+' '+a.s.tr.b;
            markup+='<path d="'+d+'" transform="translate('+a.x+' '+a.y+')" stroke="#ffbf6a" stroke-width="'+px(3)+'" fill="none" pointer-events="none"/>';
          }
        }
      }
    }
    if(moving){
      const picked=new Set(gesture.members||[gesture.moving]);
      let best;
      for(const a of picked)for(const obj of ctx.objects.values()){
        if(picked.has(obj))continue;
        const b=G.closest(a,obj,best?.distance);
        if(b)best=b;
      }
      if(best)markup+=paint({...best,text:units.length(best.distance,3)},px,true);
    }
    return markup;
  }
  function read(arr,n){
    if(arr===undefined)return {};
    if(!Array.isArray(arr)||arr.length>100)throw Error('Ungültige Maßliste.');
    const key=x=>typeof x==='string'&&/^(p\d{1,6}_\d{1,3}|s[0-3]|z\d{1,3})$/.test(x);
    const xy=a=>Array.isArray(a)&&a.length===2&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<=1000000);
    const index=i=>Number.isInteger(i)&&i>=0&&i<500000;
    for(const d of arr){
      if(!d||!index(d.page)||d.page>=n||
        !(d.kind==='gap'?key(d.from)&&key(d.to)&&d.from!==d.to:
          d.kind==='circle'?key(d.from)&&index(d.ring)&&index(d.i)&&Number.isFinite(d.angle):
          ['x','y','point'].includes(d.kind)&&xy(d.from)&&xy(d.to)))throw Error('Ungültige Maßlinie.');
    }
    return arr.length?{dimensions:arr}:{};
  }
  // The serialized copy numbers of filler parts can change. Preserve the
  // identity of surviving rows, even when a whole sheet is removed.
  function track(plan){
    if(!plan.dimensions?.length)return ()=>{};
    const key=a=>'p'+a.id+'_'+a.copy;
    const rows=new Map(plan.sheets.flat().map(a=>[key(a),a]));
    return (removed=-1)=>{
      const pages=new Map();
      plan.sheets.forEach((items,i)=>items.forEach(a=>pages.set(a,i)));
      plan.dimensions=plan.dimensions.flatMap(d=>{
        const out={...d},page=removed<0||d.page<removed?d.page:d.page===removed?-1:d.page-1;
        let dest;
        for(const k of ['from','to']){
          if(typeof d[k]!=='string'||!d[k].startsWith('p'))continue;
          const row=rows.get(d[k]),index=pages.get(row);
          if(index===undefined||(dest!==undefined&&dest!==index))return [];
          dest=index;out[k]=key(row);
        }
        // Never attach a dimension to an unrelated obstacle on the new board.
        if(dest!==undefined&&dest!==page&&[d.from,d.to].some(k=>typeof k==='string'&&k.startsWith('z')))return [];
        out.page=dest??page;
        return out.page<0?[]:[out];
      });
    };
  }
  return {down,overlay,read,close,track};
})();
function measureDown(e){return dimensions.down(e);}
function measureOverlay(src,L,px){return dimensions.overlay(src,L,px);}
