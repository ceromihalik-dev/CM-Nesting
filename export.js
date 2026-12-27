/* CM Nesting / offline file export. Coordinates are physical millimetres.
   DXF options add outlines and engraving strokes only on explicit request. */
(() => {
  'use strict';
  function number(n, places = 8) {
    if (!Number.isFinite(n)) throw Error('Export abgebrochen. Ungültiger Zahlenwert.');
    const text = n.toFixed(places).replace(/\.?0+$/, '');
    return text === '-0' ? '0' : text;
  }

  // In a valid arrangement every parent ring has strictly greater absolute
  // area than each enclosed ring, including pieces placed in other cutouts.
  function contours(sheet,parts=[],order) {
    const out = [];
    for (const {x,y,s,id,copy,filler,angle=s.angle||0} of sheet) {
      const part=parts[id];
      for(const [i,op] of (s.operations||[]).entries())out.push({index:out.length,id,copy,filler,x,y,angle,source:part?.operations?.[i]?.points,
        ring:op.points,area:0,layer:op.operation==='pocket'?'TASCHE':'GRAVUR',closed:op.closed});
      s.rings.forEach((ring, i) => {
        if (ring.length < 3) throw Error('Export abgebrochen. Unvollständige Kontur.');
        const [u,v] = ring[0];
        let twice = 0, [a,b] = ring.at(-1);
        for (const [c,d] of ring) {
          twice += (a-u)*(d-v) - (b-v)*(c-u);
          a=c; b=d;
        }
        if (!Number.isFinite(twice) || twice === 0)
          throw Error('Export abgebrochen. Ungültige Kontur.');
        out.push({index:out.length,id,copy,filler,x,y,ring,angle,source:part?.rings?.[i],area:Math.abs(twice), layer:s.drills?.includes(i)?'BOHRUNG':i ? 'INNEN' : 'AUSSEN'});
      });
    }
    if(order){
      if(order.length!==out.length||new Set(order).size!==out.length||order.some(i=>!out[i]))
        throw Error('Schnittfolge und Konturen stimmen nicht überein.');
      return order.map(i=>out[i]);
    }
    return out.sort((a,b) => a.area-b.area);
  }

  // Keep the sampled polygons for the nesting solver. Only edges that actually
  // came from a circular source can become arcs. A regular polygon stays one.
  const sourceArcs=new WeakMap(), ringArcs=new WeakMap();
  function traceArc(points,start,center,ax,ay,bx,by){
    const r=Math.hypot(ax,ay);
    if(start<0||start+1>=points.length||!(r>0)||!Number.isFinite(r)||
       Math.abs(r-Math.hypot(bx,by))>1e-10*r||Math.abs(ax*bx+ay*by)>1e-10*r*r)return;
    const runs=sourceArcs.get(points)||[];
    runs.push({start,end:points.length-1,center,r});
    sourceArcs.set(points,runs);
  }
  function editorCircle(points){
    // Revalidate the editor marker after node edits, scaling or a saved-file load.
    const n=points.length;
    if(n<16)return null;
    const [x,y]=points[0], [u,v]=points[Math.floor(n/2)];
    const center=[(x+u)/2,(y+v)/2],r=Math.hypot(x-u,y-v)/2;
    if(!r||n%2)return null;
    const chord=2*r*Math.sin(Math.PI/n);
    for(let i=0;i<n;i++){
      const [a,b]=points[i], [c,d]=points[(i+1)%n];
      if(Math.abs(Math.hypot(a-center[0],b-center[1])-r)>1e-7||
         Math.abs(Math.hypot(a-c,b-d)-chord)>1e-7)return null;
    }
    return {start:0,end:n,center,r};
  }
  // Keep the original arc spans when the editor copies the sampled vertices.
  // The range alone is never sufficient. Check all points against the saved
  // circle again after each edit and project load. A changed span falls back
  // to the current polyline, leaving other circular spans intact.
  function curveTags(points){
    return sourceArcs.get(points)?.map(({start,end,center,r})=>[start,end,...center,r]);
  }
  function restoredArcs(path){
    const {points,arcSpans}=path,n=points.length;
    if(!Array.isArray(arcSpans)||arcSpans.length>n)return [];
    const valid=[];
    let last=0;
    for(const entry of arcSpans){
      if(!Array.isArray(entry)||entry.length!==5||!entry.every(Number.isFinite))continue;
      const [start,end,x,y,r]=entry;
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<last||end<=start||
         end>(path.closed?n:n-1)||r<=0)continue;
      last=end;
      let ok=true;
      for(let i=start;i<=end;i++){
        const [u,v]=points[i%n];
        if(Math.abs(Math.hypot(u-x,v-y)-r)>1e-7){ok=false;break;}
      }
      if(ok)valid.push({start,end,center:[x,y],r});
    }
    return valid;
  }
  function trackCurves(items,paths){
    const edges=new Map();
    const pointKey=(x,y)=>Math.round(x*1e6)+','+Math.round(y*1e6);
    const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
    for(const path of paths){
      const ps=path.points;
      const circle=path.closed&&path.circle===true&&editorCircle(ps);
      if(path.operation==='guide')continue;
      for(const run of sourceArcs.get(ps)||(circle?[circle]:restoredArcs(path))){
        for(let i=run.start;i<run.end;i++){
          const a=ps[i],b=ps[(i+1)%ps.length];
          if(a&&b)edges.set(edgeKey(pointKey(...a),pointKey(...b)),run);
        }
      }
    }
    if(!edges.size)return;
    // The detector can reverse or join paths and translate into part-local
    // coordinates. Match both endpoints, then recheck the radii at export.
    for(const part of items){
      const local=new Map();
      function mark(points,closed){
        const keys=points.map(([x,y])=>pointKey(x+part.x,y+part.y));
        const arcs=[];
        for(let i=0;i<points.length-(closed?0:1);i++){
          const run=edges.get(edgeKey(keys[i],keys[(i+1)%points.length]));
          if(!run)continue;
          if(!local.has(run))local.set(run,{x:run.center[0]-part.x,y:run.center[1]-part.y,r:run.r});
          arcs[i]=local.get(run);
        }
        if(arcs.length)ringArcs.set(points,arcs);
      }
      for(const ring of part.rings)mark(ring,true);
      // Make the same verified circular spans available to both worker and UI.
      const curves=part.rings.map(r=>ringArcs.get(r));
      if(curves.some(Boolean))part.curves=curves;
      for(const op of part.operations||[])mark(op.points,op.closed);
    }
  }

  const layerDefaults=Object.freeze(Object.fromEntries(
    Object.entries({AUSSEN:7,INNEN:1,BOHRUNG:4,TASCHE:3,GRAVUR:5,PLATTE:8,TEXT:2})
      .map(([name,color])=>[name,Object.freeze({name,color,enabled:true})])));
  const TAU=2*Math.PI;
  const degrees=a=>(a*180/Math.PI+360)%360;
  function splitCurves(points,closed,source,angle,emit){
    const arcs=ringArcs.get(source);
    if(!arcs||source.length!==points.length)return emit(points,closed);
    const n=points.length, edges=n-(closed?0:1), groups=[];
    const co=Math.cos(angle*Math.PI/180),si=Math.sin(angle*Math.PI/180);
    // Translate the center by the same rotation, plate offset and final Y
    // reflection as the actual placement. Use its first vertex as the anchor.
    const ox=points[0][0]-co*source[0][0]+si*source[0][1];
    const oy=points[0][1]+si*source[0][0]+co*source[0][1];
    const same=(a,b)=>!a&&!b||a&&b&&a.sign===b.sign&&Math.abs(a.r-b.r)<1e-8&&Math.hypot(a.cx-b.cx,a.cy-b.cy)<1e-8;
    for(let i=0;i<edges;i++){
      const a=points[i],b=points[(i+1)%n],m=arcs[i];
      let arc=null;
      if(m){
        const cx=ox+co*m.x-si*m.y,cy=oy-si*m.x-co*m.y;
        const x=a[0]-cx,y=a[1]-cy,u=b[0]-cx,v=b[1]-cy;
        const turn=Math.atan2(x*v-y*u,x*u+y*v);
        if(Math.abs(Math.hypot(x,y)-m.r)<1e-7&&Math.abs(Math.hypot(u,v)-m.r)<1e-7&&
           Math.abs(turn)>1e-10&&Math.abs(turn)<.27)
          arc={cx,cy,r:m.r,sign:Math.sign(turn)};
      }
      const last=groups.at(-1);
      if(last&&same(last.arc,arc))last.ps.push(b);
      else groups.push({arc,ps:[a,b]});
    }
    if(groups.length===1&&!groups[0].arc)return emit(points,closed);
    if(closed&&groups.length>1&&same(groups[0].arc,groups.at(-1).arc)){
      groups[0].ps=groups.pop().ps.slice(0,-1).concat(groups[0].ps);
    }
    for(const {arc,ps} of groups){
      if(!arc){emit(ps,false);continue;}
      const {cx,cy,r,sign}=arc;
      if(closed&&groups.length===1){emit(points,true,{type:'CIRCLE',cx,cy,r});continue;}
      // DXF ARC is always CCW, even if the source path runs clockwise.
      if(sign<0)ps.reverse();
      const direction=p=>degrees(Math.atan2(p[1]-cy,p[0]-cx));
      const start=direction(ps[0]),end=direction(ps.at(-1));
      if(Math.abs(start-end)<1e-9)emit(ps,false);
      else emit(ps,false,{type:'ARC',cx,cy,r,start,end});
    }
  }

  // Original single-stroke alphabet. Each pair is an x/y grid point. A space
  // lifts the engraving tool. Labels remain geometric even without CAD fonts.
  const alphabet={
    A:'062046 1333',B:'06003041423303 3344453606',C:'4130100105163645',D:'06002041452606',
    E:'40000646 0333',F:'060040 0333',G:'41301001051636454323',H:'0006 4046 0343',
    I:'0040 2026 0646',J:'004045361605',K:'0006 4004 1346',L:'000646',M:'0600234046',
    N:'06004640',O:'103041453616050110',P:'06003041423303',Q:'103041453616050110 2446',
    R:'06003041423303 2346',S:'413010010213334445361605',T:'0040 2026',U:'000516364540',
    V:'002640',W:'0006234640',X:'0046 4006',Y:'002340 2326',Z:'00400646',
    '0':'103041453616050110 0541','1':'022026 0646','2':'0110304142050646',
    '3':'01103041423323 334445361605','4':'3036 300444','5':'400003334445361605',
    '6':'413020010516364544331304','7':'004016','8':'103041423313020110 1304051636454433',
    '9':'051626454130100102133342','-':'0343','_':'0646','.':'2526',',':'2517',
    '/':'0640','+':'0343 2125',':':'2122 2425','(':'30020536',')':'10424516',
    '?':'01103041422324 2526','&':'46020110203132130405162644',' ':''
  };
  function labelPaths(text,height){
    const strokes=[],scale=height/6;
    let left=0;
    for(const ch of text){
      const umlaut=({Ä:'A',Ö:'O',Ü:'U'})[ch];
      const glyph=alphabet[umlaut||ch]??alphabet['?'];
      if(umlaut)for(const x of [1,3])strokes.push([[(left+x)*scale,-1.7*scale],[(left+x)*scale,-.8*scale]]);
      for(const path of glyph.split(' ')){
        if(!path)continue;
        const stroke=[];
        for(let i=0;i<path.length;i+=2)stroke.push([(left+Number(path[i]))*scale,Number(path[i+1])*scale]);
        strokes.push(stroke);
      }
      left+=5.5;
    }
    const top=/[ÄÖÜ]/.test(text)?-1.7*scale:0;
    return {strokes,w:(left-1.5)*scale,h:height-top+(text.includes(',')?scale:0),top};
  }
  // Compute clear strips through the actual material. Occupied intervals are
  // subtracted from the interior of the outer ring, including every hole,
  // pocket and engraving. Never shrink a label or place it across a cut.
  function labelPosition(s,w,h){
    const pad=Math.max(.15,h*.12);
    for(const rotate of [false,true]){
      const project=([x,y])=>rotate?[s.h-y,x]:[x,y];
      const W=rotate?s.h:s.w,H=rotate?s.w:s.h;
      if(W<w+2*pad||H<h+2*pad)continue;
      const rings=s.rings.map(r=>r.map(project));
      const obstacles=(s.operations||[]).map(op=>{
        let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
        for(const [x,y] of op.points.map(project)){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
        return {l,r,t,b};
      });
      // Try the center first, then both margins and intermediate bands.
      const steps=Math.min(64,Math.max(4,Math.ceil(H/h)));
      for(let j=0;j<=2*steps;j++){
        const dy=j===0?0:(j%2?1:-1)*(1-Math.floor((j-1)/2)/steps);
        const mid=H/2+dy*(H-h-2*pad)/2,top=mid-h/2-pad,bottom=mid+h/2+pad;
        const crossings=[],solid=[];
        for(const r of rings){
          let [a,b]=r.at(-1);
          for(const [c,d] of r){
            if((b>mid)!==(d>mid))crossings.push(a+(c-a)*(mid-b)/(d-b));
            if(Math.max(b,d)>=top&&Math.min(b,d)<=bottom){
              let l=a,r=c;
              if(b!==d){
                const clip=y=>a+(c-a)*Math.max(0,Math.min(1,(y-b)/(d-b)));
                l=clip(top);r=clip(bottom);
              }
              solid.push([Math.min(l,r)-pad,Math.max(l,r)+pad]);
            }
            a=c;b=d;
          }
        }
        for(const m of obstacles)if(m.b>=top&&m.t<=bottom)solid.push([m.l-pad,m.r+pad]);
        crossings.sort((a,b)=>a-b);
        solid.sort((a,b)=>a[0]-b[0]);
        let best=0,left=0,k=0;
        function trial(a,b){if(b-a>=w&&b-a>best){best=b-a;left=(a+b-w)/2;}}
        for(let i=0;i+1<crossings.length;i+=2){
          let x=crossings[i];const end=crossings[i+1];
          while(k<solid.length&&solid[k][0]<end){
            const [a,b]=solid[k];
            trial(x,a);x=Math.max(x,b);
            if(b>=end)break;
            k++;
          }
          trial(x,end);
        }
        if(best)return ([u,v])=>rotate?[mid-h/2+v,s.h-left-u]:[left+u,mid-h/2+v];
      }
    }
    return null;
  }
  // The drawing already shows the back. Undo its local flip, place the
  // resulting front coordinates at the same anchor as G.shape, then flip
  // the ENTIRE sheet. For a single unplaced part keep the drawing as is.
  function* rearContours(board,parts,axis,guides,left,top){
    if(!['x','y','part'].includes(axis))throw Error('Die Wendeachse der Rückseite fehlt.');
    const reflect=([x,y],a,w,h)=>a==='x'?[x,h-y]:[w-x,y];
    for(const {x,y,id,copy,filler,s,angle=s.angle||0} of board.sheet){
      const part=parts[id],back=part.back;
      if(!back)continue;
      if(!['x','y'].includes(back.axis))throw Error('Die Wendeachse der Rückseite fehlt.');
      if(!Array.isArray(back.operations)||!back.operations.length)throw Error('Die Rückseite enthält keine gültigen Bearbeitungen.');
      const turn=axis==='part'?back.axis:axis;
      const sheetPoint=point=>reflect(point,turn,board.w,board.h);
      // Dashed outlines in the preview are not DXF entities.
      guides.push(s.rings[0].map(([u,v])=>{
        const [px,py]=sheetPoint([x+u,y+v]);
        return [left+px,top-py];
      }));
      const [ax,ay]=part.rings[0][0],[bx,by]=s.rings[0][0];
      const co=Math.cos(angle*Math.PI/180),si=Math.sin(angle*Math.PI/180);
      const transform=point=>{
        const [u,v]=reflect(point,back.axis,part.w,part.h);
        return sheetPoint([x+bx+co*(u-ax)-si*(v-ay),y+by+si*(u-ax)+co*(v-ay)]);
      };
      for(const op of back.operations){
        const layer=op.operation==='pocket'?'TASCHE':op.operation==='engrave'?'GRAVUR':op.operation==='drill'?'BOHRUNG':null;
        if(!layer||!Array.isArray(op.points)||op.points.length<(op.closed?3:2)||
            (layer!=='GRAVUR'&&!op.closed))throw Error('Die Rückseite enthält keine gültigen Bearbeitungen.');
        // Two reflections compose to a rotation. Preserve source arc spans.
        yield {id,copy,filler,x:0,y:0,layer,sourceLayer:op.layer,closed:!!op.closed,source:op.points,
          angle:axis==='part'?0:(turn===back.axis?0:180)-angle,
          ring:axis==='part'?op.points:op.points.map(transform)};
      }
    }
  }
  function makeDxf(boards,parts,options={}){
    const {version='R2000',origin='bl',spacing=50,labelHeight=5,curves=true}=options;
    const r12=version==='R12';
    if(!['R2000','R12'].includes(version)||!['bl','tl','br','tr','center'].includes(origin))
      throw Error('DXF-Version oder Nullpunkt prüfen.');
    if(!Number.isFinite(spacing)||spacing<0||spacing>100000||!Number.isFinite(labelHeight)||labelHeight<.1||labelHeight>1000)
      throw Error('Plattenabstand oder Schrifthöhe prüfen.');
    if(!boards.length||boards.some(b=>!(b.w>0&&b.h>0&&Number.isFinite(b.w+b.h))))
      throw Error('Keine gültige Platte ausgewählt.');
    const reverse=options.back===true;
    const layers={},names=new Set(['0','DEFPOINTS']);
    for(const [key,def] of Object.entries(layerDefaults)){
      const opt=reverse?def:{...def,...options.layers?.[key]};
      if(typeof opt.name!=='string'||!/^[A-Za-z0-9_-]+$/.test(opt.name)||opt.name.length>(r12?31:255))
        throw Error('Ungültiger Ebenenname für '+key+'.');
      const upper=opt.name.toUpperCase();
      if(names.has(upper))throw Error('Doppelter oder reservierter Ebenenname: '+opt.name);
      names.add(upper);
      if(!Number.isInteger(opt.color)||opt.color<1||opt.color>255)throw Error('Farbindex von 1 bis 255 erforderlich.');
      layers[key]={...opt,key,name:r12?upper:opt.name};
    }
    const W=boards.reduce((sum,b)=>sum+b.w,0)+spacing*(boards.length-1);
    const H=Math.max(...boards.map(b=>b.h));
    const minX=origin==='center'?-W/2:origin.endsWith('r')?-W:0;
    const minY=origin==='center'?-H/2:origin.startsWith('t')?-H:0;
    const bounds={minX,minY,maxX:minX+W,maxY:minY+H};
    const entities=[],warnings=new Set(),positions=new WeakMap(),steps=[],guides=[];
    // One layer per role and requested combination of tool and cutting depth.
    // These are descriptive names only. DXF geometry stays strictly planar.
    const used=new Map();
    const routed=reverse||!!options.routeContour||boards.some(b=>b.layerSuffixes);
    const backLayers=new Map();
    function originalLayer(key,raw){
      const source=String(raw||'0'),id=key+'\n'+source;
      if(backLayers.has(id))return backLayers.get(id);
      const cap=r12?31:255;
      const clean=source.replace(/[^A-Za-z0-9_-]/g,'_');
      const stem=['0','DEFPOINTS'].includes(clean.toUpperCase())?key:clean;
      const base=(r12?stem.toUpperCase():stem).slice(0,cap);
      let n=1,name=base;
      while(used.has(name.toUpperCase())){
        const suffix='_'+(++n);
        name=base.slice(0,cap-suffix.length)+suffix;
      }
      if(name!==(r12?source.toUpperCase():source))warnings.add('Ebenenname für DXF angepasst. '+source+' → '+name);
      const entry={...layers[key],name};
      backLayers.set(id,entry);return entry;
    }
    let activeLayers;
    function nextLayer(key,suffix){
      const base=layers[key],name=base.name+suffix;
      if(!/^[A-Za-z0-9_-]+$/.test(name)||name.length>(r12?31:255))
        throw Error('Ebenenname „'+name+'“ ungültig. Mit Werkzeug und Tiefe sind höchstens '+(r12?31:255)+' Zeichen möglich.');
      return {...base,name};
    }
    // A machining step may contain several DXF arcs and straight segments.
    // Keep step ranges separate from the drawing data, including label strokes.
    function step(board,key,id,copy,filler,job){
      if(options.sequence)steps.push({board:board.index,id,copy,filler,key,layer:activeLayers[key].name,first:entities.length,...(job?{job}:{})});
    }
    let left=minX,total=0;
    function entity(key,points,closed,curve){
      const entry=activeLayers[key],{name:layer,color}=entry;
      if(routed){
        const name=layer.toUpperCase();
        if(used.has(name)&&used.get(name).key!==key)throw Error('Ebenenname „'+layer+'“ ist mehrfach vergeben.');
        used.set(name,entry);
      }
      const type=!closed&&points.length===2&&!options.keepPolylines?'LINE':r12?'POLYLINE':'LWPOLYLINE';
      entities.push({key,points,closed,layer,color,type,...curve});
    }
    for(const board of boards){
      const top=minY+board.h;
      activeLayers=reverse?{...layers}:layers;
      if(!reverse&&board.layerSuffixes){
        activeLayers={...layers};
        for(const [key,suffix] of Object.entries(board.layerSuffixes)){
          if(!Object.hasOwn(layers,key)||typeof suffix!=='string')throw Error('Ungültige Werkzeugzuordnung.');
          if(layers[key].enabled)activeLayers[key]=nextLayer(key,suffix);
        }
      }
      if(!reverse&&(options.names||options.numbers)&&layers.TEXT.enabled)for(const {x,y,id,copy,s,filler} of board.sheet){
        const code=n=>String(n+1).padStart(2,'0');
        const index=(filler?'F':'')+code(id)+(Number.isInteger(copy)?'.'+code(copy):'');
        const label=[options.numbers?index:'',options.names?parts[id]?.name:''].filter(Boolean).join(' ').toUpperCase().trim();
        if(!label)continue;
        if(/[^A-ZÄÖÜ0-9_.,:&+/() ?-]/.test(label))
          warnings.add('Unbekannte Zeichen werden bei der Gravur durch ein Fragezeichen ersetzt.');
        const layout=labelPaths(label,labelHeight);
        if(!positions.has(s))positions.set(s,new Map());
        const cache=positions.get(s),key=layout.w+'_'+layout.h;
        if(!cache.has(key))cache.set(key,labelPosition(s,layout.w,layout.h));
        const map=cache.get(key);
        if(!map){
          warnings.add('Teil '+code(id)+': Zu wenig Platz für die Gravur. Bezeichnung kürzen oder Schrifthöhe reduzieren.');
          continue;
        }
        if(layout.strokes.length)step(board,'TEXT',id,copy,filler);
        for(const stroke of layout.strokes){
          const pts=stroke.map(([u,v])=>{
            const [dx,dy]=map([u,v-layout.top]);
            return [left+x+dx,top-y-dy];
          });
          const closed=pts.length>2&&pts[0][0]===pts.at(-1)[0]&&pts[0][1]===pts.at(-1)[1];
          if(closed)pts.pop();
          entity('TEXT',pts,closed);
        }
      }
      const paths=reverse?rearContours(board,parts,options.flip,guides,left,top):contours(board.sheet,parts,board.order);
      for(const contour of paths){
        const {x,y,ring,source,angle,closed=true,id,copy,filler}=contour;
        const job=reverse?null:options.routeContour?.(contour,board);
        const layer=job?.key??contour.layer;
        if(!Object.hasOwn(layers,layer))throw Error('Ungültige Konturzuordnung.');
        if(!layers[layer].enabled)continue;
        if(reverse)activeLayers[layer]=originalLayer(layer,contour.sourceLayer);
        else if(job)activeLayers[layer]=nextLayer(layer,job.suffix);
        step(board,layer,id,copy,filler,job);
        if((total+=ring.length)>1500000)
          throw Error('DXF mit zu vielen Punkten. Bitte die Platten einzeln exportieren.');
        const points=ring.map(([u,v])=>[left+x+u,top-y-v]);
        if(curves&&source)splitCurves(points,closed,source,angle,(p,c,arc)=>entity(layer,p,c,arc));
        else entity(layer,points,closed);
      }
      if(!reverse&&options.outline&&layers.PLATTE.enabled)entity('PLATTE',[
        [left,minY],[left+board.w,minY],[left+board.w,top],[left,top]
      ],true);
      left+=board.w+spacing;
    }
    if(!entities.length)throw Error('Keine Konturen auf den ausgewählten Ebenen.');
    const table=routed?[...used.values()]:Object.values(layers).filter(l=>l.enabled);
    if(table.length>32766)throw Error('Zu viele DXF-Ebenen. Bitte die Ausgabe aufteilen.');
    const text=writeDxf(entities,bounds,table,r12);
    return {text,entities,bounds,warnings:[...warnings],steps,...(reverse?{guides}:{})};
  }
  function dxf(sheet,cfg,parts){
    return makeDxf([{sheet,w:cfg.w,h:cfg.h}],parts,{curves:false,keepPolylines:true}).text;
  }

  function writeDxf(entities,bounds,layers,r12){
    const lines=[],hex=n=>n.toString(16).toUpperCase();
    const pair=(...data)=>lines.push(data.join('\r\n'));
    const {minX,minY,maxX,maxY}=bounds;
    pair(0,'SECTION',2,'HEADER',9,'$ACADVER',1,r12?'AC1009':'AC1015');
    for(const l of layers)pair(999,'CM-NESTING-LAYER-V1 '+l.key+' '+l.name);
    const firstEntity=Math.max(0x100,0x31+layers.length);
    if(!r12)pair(9,'$DWGCODEPAGE',3,'ANSI_1252',9,'$HANDSEED',5,hex(firstEntity+entities.length));
    pair(9,'$INSBASE',10,0,20,0,30,0,
      9,'$EXTMIN',10,number(minX),20,number(minY),30,0,9,'$EXTMAX',10,number(maxX),20,number(maxY),30,0,
      9,'$LIMMIN',10,number(minX),20,number(minY),9,'$LIMMAX',10,number(maxX),20,number(maxY),
      9,'$LUNITS',70,2,9,'$LUPREC',70,6,9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1,0,'ENDSEC');
    if(!r12)pair(0,'SECTION',2,'CLASSES',0,'ENDSEC');
    pair(0,'SECTION',2,'TABLES');
    function table(name,id,n){
      pair(0,'TABLE',2,name);
      if(!r12)pair(5,id,330,0,100,'AcDbSymbolTable');
      pair(70,n);
    }
    function record(table,id,owner,kind){
      pair(0,table);
      if(!r12)pair(5,id,330,owner,100,'AcDbSymbolTableRecord',100,kind);
    }
    const lineTypes=r12?['CONTINUOUS']:['ByBlock','ByLayer','Continuous'];
    table('LTYPE','1',lineTypes.length);
    for(const [i,name] of lineTypes.entries()){
      record('LTYPE',hex(i+2),'1','AcDbLinetypeTableRecord');
      pair(2,name,70,0,3,name===lineTypes.at(-1)?'Solid line':'',72,65,73,0,40,0);
    }
    pair(0,'ENDTAB');
    table('LAYER','5',layers.length+1);
    for(const [i,{name,color}] of [{name:'0',color:7},...layers].entries()){
      record('LAYER',hex(0x30+i),'5','AcDbLayerTableRecord');
      pair(2,name,70,0,62,color,6,lineTypes.at(-1));
      if(!r12)pair(370,-3);
    }
    pair(0,'ENDTAB');
    const spaces=r12?[]:[['10','*Model_Space'],['20','*Paper_Space']];
    if(!r12){
      table('BLOCK_RECORD','9',2);
      for(const [id,name] of spaces){
        record('BLOCK_RECORD',id,'9','AcDbBlockTableRecord');
        pair(2,name);
      }
      pair(0,'ENDTAB');
    }
    pair(0,'ENDSEC',0,'SECTION',2,'BLOCKS');
    for (const [id,name] of spaces) {
      const entity = (type,n) => {
        pair(0,type,5,hex(parseInt(id,16)+n),330,id,100,'AcDbEntity');
        if (id==='20') pair(67,1);
        pair(8,0);
      };
      entity('BLOCK',1);
      pair(100,'AcDbBlockBegin',2,name,70,0,10,0,20,0,30,0,3,name,1,'');
      entity('ENDBLK',2);
      pair(100,'AcDbBlockEnd');
    }
    pair(0,'ENDSEC',0,'SECTION',2,'ENTITIES');
    let handle=firstEntity;
    for(const e of entities){
      const {type,layer,points,closed}=e;
      pair(0,type);
      if(!r12)pair(5,hex(handle++),330,'10',100,'AcDbEntity');
      pair(8,layer);
      if(type==='CIRCLE'||type==='ARC'){
        if(!r12)pair(100,'AcDbCircle');
        pair(10,number(e.cx),20,number(e.cy),30,0,40,number(e.r));
        if(type==='ARC'){
          if(!r12)pair(100,'AcDbArc');
          pair(50,number(e.start,12),51,number(e.end,12));
        }
      }else if(type==='LINE'){
        if(!r12)pair(100,'AcDbLine');
        pair(10,number(points[0][0]),20,number(points[0][1]),30,0,
             11,number(points[1][0]),21,number(points[1][1]),31,0);
      }else if(r12){
        pair(66,1,10,0,20,0,30,0,70,closed?1:0);
        for(const [x,y] of points)pair(0,'VERTEX',8,layer,10,number(x),20,number(y),30,0,70,0);
        pair(0,'SEQEND',8,layer);
      }else{
        pair(100,'AcDbPolyline',90,points.length,70,closed?1:0);
        for(const [x,y] of points)pair(10,number(x),20,number(y));
      }
    }
    pair(0,'ENDSEC',0,'EOF');
    return lines.join('\r\n')+'\r\n';
  }

  function svg(sheet, cfg, parts) {
    const w = number(cfg.w), h = number(cfg.h);
    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" '+
      'viewBox="0 0 '+w+' '+h+'" fill="none" stroke="#111111" stroke-width="0.1">'
    ];
    for (const {x,y,ring,layer,closed=true} of contours(sheet)) {
      const points = ring.map(([u,v]) => number(x+u)+','+number(y+v)).join(' ');
      lines.push('  <'+(closed?'polygon':'polyline')+' class="'+layer+'" points="'+points+'"/>');
    }
    lines.push('</svg>');
    return lines.join('\n')+'\n';
  }

  // Only CSV contains user-provided strings. Quote delimiters, replace
  // control characters and make spreadsheet formula prefixes literal.
  function cell(raw) {
    let v = String(raw ?? '').replace(/[\x00-\x1F\x7F-\x9F]/g,' ');
    if (/^[\s\u200B-\u200F\u202A-\u202E\u2060-\u206F]*[=+@\-＝＋＠－]/u.test(v)) v="'"+v;
    return '"'+v.replace(/"/g,'""')+'"';
  }
  function csv(sheets, defaults, parts, getInfo) {
    const hasExtras=sheets.some(L=>L.some(a=>a.filler));
    const decimal = n => number(n,6).replace('.',',');
    const rows = [
      'Platte;Teil-Nr.;Exemplar;Bezeichnung;Quelldatei;Drehung im Uhrzeigersinn (°);'+
      'X links (mm);Y unten (mm);Breite (mm);Höhe (mm);Ausschnitte;Plattenbreite (mm);Plattenhöhe (mm)'+(hasExtras?';Verwendung':'')
    ];
    sheets.forEach((sheet,i) => {
      const cfg=getInfo?getInfo(i):defaults;
      for (const {id,copy,x,y,angle,s,filler} of sheet) {
        const part = parts[id];
        rows.push([i+1, id+1, copy+1, cell(part.name), cell(part.file),
                   decimal(angle ?? s.angle ?? 0), decimal(x), decimal(cfg.h-y-s.h),
                   decimal(s.w), decimal(s.h), s.rings.length-1, decimal(cfg.w), decimal(cfg.h),...(hasExtras?[filler?'Füllteil':'Auftrag']:[])].join(';'));
      }
    });
    return '\uFEFF'+rows.join('\r\n')+'\r\n';
  }

  // Store-only ZIP, UTF-8 filenames, no ZIP64, no external scripts.
  const crcTable = Uint32Array.from({length:256}, (_,i) => {
    let c=i;
    for (let j=0;j<8;j++) c=(c>>>1)^((c&1) ? 0xEDB88320 : 0);
    return c;
  });
  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i=0;i<bytes.length;i++) crc=(crc>>>8)^crcTable[(crc^bytes[i])&255];
    return (crc^0xFFFFFFFF)>>>0;
  }
  function zip(entries) {
    const error='Das ZIP-Archiv ist zu groß. Bitte weniger Platten gleichzeitig exportieren.';
    if (entries.length >= 65535) throw Error(error);
    const encoder = new TextEncoder(), names = new Set(), files = [];
    let offset = 0, centralSize = 0;
    for (const {name,text} of entries) {
      if (typeof name!=='string' || typeof text!=='string' ||
          /[\x00-\x1F\\:]/.test(name) || name.split('/').some(s=>!s||s==='.'||s==='..') ||
          names.has(name.toLowerCase())) throw Error('Ungültiger oder doppelter Dateiname im ZIP-Archiv.');
      names.add(name.toLowerCase());
      const key=encoder.encode(name), data=encoder.encode(text);
      if (key.length>65535) throw Error('Der Dateiname für das ZIP-Archiv ist zu lang.');
      files.push({key,data,crc:crc32(data),offset});
      offset+=30+key.length+data.length;
      centralSize+=46+key.length;
      if (offset+centralSize+22>0x7FFFFFFF) throw Error(error);
    }
    const now=new Date(), time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
    const date=(Math.max(0,Math.min(127,now.getFullYear()-1980))<<9)|((now.getMonth()+1)<<5)|now.getDate();
    const bytes=new Uint8Array(offset+centralSize+22);
    const view=new DataView(bytes.buffer);
    let at=0;
    const u16 = n => { view.setUint16(at,n,true); at+=2; };
    const u32 = n => { view.setUint32(at,n,true); at+=4; };
    const write = data => { bytes.set(data,at); at+=data.length; };
    for (const central of [false,true]) {
      for (const f of files) {
        u32(central ? 0x02014B50 : 0x04034B50);
        if (central) u16(20);
        u16(20); u16(0x800); u16(0); u16(time); u16(date);
        u32(f.crc); u32(f.data.length); u32(f.data.length); u16(f.key.length); u16(0);
        if (central) {u16(0); u16(0); u16(0); u32(0); u32(f.offset);}
        write(f.key);
        if (!central) write(f.data);
      }
    }
    u32(0x06054B50); u16(0); u16(0); u16(files.length); u16(files.length);
    u32(centralSize); u32(offset); u16(0);
    return bytes;
  }
  globalThis.Exports = Object.freeze({dxf,svg,csv,zip,makeDxf,traceArc,trackCurves,curveTags,ringCurve:points=>ringArcs.get(points),layerDefaults});
})();
