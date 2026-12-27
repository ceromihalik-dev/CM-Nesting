/* CM Nesting • geometry in mm. No geometry or drawing is sent to a service. */
function makeGeometry(){
  'use strict';
  const eps=1e-7;
  function box(r) {
    let l=Infinity,t=Infinity,x=-Infinity,y=-Infinity;
    for(const p of r){l=Math.min(l,p[0]); t=Math.min(t,p[1]); x=Math.max(x,p[0]); y=Math.max(y,p[1]);}
    return {l,t,r:x,b:y,w:x-l,h:y-t};
  }
  const sq=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
  function signed(r){
    let a=0, p=r[r.length-1], x=r[0][0],y=r[0][1];
    for(let q of r){a+=(p[0]-x)*(q[1]-y)-(p[1]-y)*(q[0]-x);p=q;}
    return a*.5;
  }
  function inside(p,r){
    let hit=false, x=p[0],y=p[1],a=r[r.length-1];
    for(const b of r){
      if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
      a=b;
    }
    return hit;
  }
  function contains(rings,x,y){
    return inside([x,y],rings[0]) && !rings.slice(1).some(r=>inside([x,y],r));
  }
  function pointSeg(x,y,ax,ay,bx,by){
    let u=bx-ax,v=by-ay,m=((x-ax)*u+(y-ay)*v)/(u*u+v*v || 1);
    m=m<0?0:m>1?1:m;
    return (x-ax-m*u)**2+(y-ay-m*v)**2;
  }
  // Test two closed segments for crossing, touching and clearance.
  function near(e,f,dx,dy,d2){
    let x=e.x,y=e.y,u=e.u,v=e.v,a=f.x+dx,b=f.y+dy,c=f.u+dx,d=f.v+dy;
    const A=(u-x)*(b-y)-(v-y)*(a-x),B=(u-x)*(d-y)-(v-y)*(c-x);
    const C=(c-a)*(y-b)-(d-b)*(x-a),D=(c-a)*(v-b)-(d-b)*(u-a);
    if(A*B<0 && C*D<0)return true;
    return pointSeg(x,y,a,b,c,d)<d2 || pointSeg(u,v,a,b,c,d)<d2 ||
           pointSeg(a,b,x,y,u,v)<d2 || pointSeg(c,d,x,y,u,v)<d2;
  }
  // A chord spans a small circular arc only if the importer preserved its
  // center and both end points still match the original radius. Never infer
  // curves from a series of points that happens to look round.
  function onArc(e,x,y){
    const c=e.arc,X=x-c.x,Y=y-c.y;
    return c.sign*((e.x-c.x)*Y-(e.y-c.y)*X)>=-1e-10 &&
           c.sign*(X*(e.v-c.y)-Y*(e.u-c.x))>=-1e-10;
  }
  function markArc(e,c){
    if(!c||!Number.isFinite(c.r)||c.r<=0)return;
    const x=e.x-c.x,y=e.y-c.y,u=e.u-c.x,v=e.v-c.y;
    const turn=Math.atan2(x*v-y*u,x*u+y*v);
    if(!(Math.abs(turn)>1e-10&&Math.abs(turn)<.27)||
       Math.abs(Math.hypot(x,y)-c.r)>=1e-7||Math.abs(Math.hypot(u,v)-c.r)>=1e-7)return;
    e.arc={...c,sign:Math.sign(turn)};
    e.sag=c.r*(1-Math.cos(turn/2));
    if(onArc(e,c.x-c.r,c.y))e.l=c.x-c.r;
    if(onArc(e,c.x+c.r,c.y))e.r=c.x+c.r;
    if(onArc(e,c.x,c.y-c.r))e.t=c.y-c.r;
    if(onArc(e,c.x,c.y+c.r))e.b=c.y+c.r;
  }
  function project(e,x,y){
    const c=e.arc;
    if(c){
      const u=x-c.x,v=y-c.y,d=Math.hypot(u,v);
      if(d&&onArc(e,x,y))return [c.x+c.r*u/d,c.y+c.r*v/d];
      return (x-e.x)**2+(y-e.y)**2<(x-e.u)**2+(y-e.v)**2?[e.x,e.y]:[e.u,e.v];
    }
    const a=e.u-e.x,b=e.v-e.y;
    const m=Math.max(0,Math.min(1,((x-e.x)*a+(y-e.y)*b)/(a*a+b*b||1)));
    return [e.x+m*a,e.y+m*b];
  }
  // Exact closest pair for any combination of straight and minor circular
  // edges: endpoints, intersections and interior normal extrema.
  function edgeGap(e,f,dx,dy){
    const h={x:f.x+dx,y:f.y+dy,u:f.u+dx,v:f.v+dy,
      arc:f.arc&&{...f.arc,x:f.arc.x+dx,y:f.arc.y+dy}};
    let best=Infinity,a,b;
    function put(p,q){const d=sq(p,q);if(d<best){best=d;a=p;b=q;}}
    for(const p of [[e.x,e.y],[e.u,e.v]])put(p,project(h,...p));
    for(const q of [[h.x,h.y],[h.u,h.v]])put(project(e,...q),q);
    if(!e.arc&&!h.arc){
      const X=e.u-e.x,Y=e.v-e.y,U=h.u-h.x,V=h.v-h.y,D=X*V-Y*U;
      if(D){
        const t=((h.x-e.x)*V-(h.y-e.y)*U)/D,s=((h.x-e.x)*Y-(h.y-e.y)*X)/D;
        if(t>=0&&t<=1&&s>=0&&s<=1){const p=[e.x+t*X,e.y+t*Y];put(p,p);}
      }
    }else if(e.arc&&h.arc){
      const c=e.arc,k=h.arc,U=k.x-c.x,V=k.y-c.y,D=Math.hypot(U,V);
      if(D){
        const x=U/D,y=V/D;
        for(const i of [-1,1])for(const j of [-1,1]){
          const p=[c.x+i*c.r*x,c.y+i*c.r*y],q=[k.x+j*k.r*x,k.y+j*k.r*y];
          if(onArc(e,...p)&&onArc(h,...q))put(p,q);
        }
        if(D<=c.r+k.r&&D>=Math.abs(c.r-k.r)){
          const t=(c.r*c.r-k.r*k.r+D*D)/(2*D),z=Math.sqrt(Math.max(0,c.r*c.r-t*t));
          for(const s of [-1,1]){
            const p=[c.x+t*x-s*z*y,c.y+t*y+s*z*x];
            if(onArc(e,...p)&&onArc(h,...p))put(p,p);
          }
        }
      }
    }else{
      const arc=e.arc?e:h,line=e.arc?h:e,c=arc.arc;
      const X=line.u-line.x,Y=line.v-line.y,D=Math.hypot(X,Y);
      if(D){
        const x=X/D,y=Y/D,t=(c.x-line.x)*x+(c.y-line.y)*y;
        const u=line.x+x*t,v=line.y+y*t,dist2=(u-c.x)**2+(v-c.y)**2;
        if(t>=0&&t<=D)for(const s of [-1,1]){
          const p=[c.x-s*y*c.r,c.y+s*x*c.r];
          if(onArc(arc,...p))e.arc?put(p,[u,v]):put([u,v],p);
        }
        if(dist2<=c.r*c.r){
          const z=Math.sqrt(c.r*c.r-dist2);
          for(const k of [t-z,t+z])if(k>=0&&k<=D){
            const q=[line.x+x*k,line.y+y*k];
            if(onArc(arc,...q))put(q,q);
          }
        }
      }
    }
    return {d2:best,a,b,e,f};
  }
  function closest(A,B,bound=Infinity){
    const dx=B.x-A.x,dy=B.y-A.y;
    let limit=bound*bound,out=null;
    function visit(a,b){
      const X=Math.max(0,b.l+dx-a.r,a.l-b.r-dx),Y=Math.max(0,b.t+dy-a.b,a.t-b.b-dy);
      if(X*X+Y*Y>=limit)return;
      if(!a.arr&&(b.arr||a.r-a.l+a.b-a.t>b.r-b.l+b.b-b.t)){visit(a.one,b);visit(a.two,b);return;}
      if(!b.arr){visit(a,b.one);visit(a,b.two);return;}
      for(const e of a.arr)for(const f of b.arr){
        const d=edgeGap(e,f,dx,dy);
        if(d.d2<limit){limit=d.d2;out=d;}
      }
    }
    visit(A.s.allTree||A.s.tr,B.s.allTree||B.s.tr);
    if(!out)return null;
    const local=([x,y])=>[x+A.x,y+A.y];
    return {a:local(out.a),b:local(out.b),distance:Math.sqrt(limit),e:out.e,f:out.f};
  }
  function line(a,b=a){return {x:0,y:0,s:{tr:tree([[a,b]])}};}
  function tree(rings,curves){
    const edges=[];
    for(const [j,r] of rings.entries()){
      const n=r.length;
      for(let i=0;i<n;i++){
        const [x,y]=r[i],[u,v]=r[(i+1)%n];
        const e={x,y,u,v,i,n,ring:j,l:Math.min(x,u),r:Math.max(x,u),t:Math.min(y,v),b:Math.max(y,v)};
        if(curves?.[j]?.[i])markArc(e,curves[j][i]);
        edges.push(e);
      }
    }
    function split(arr){
      let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
      for(let e of arr){l=Math.min(l,e.l);r=Math.max(r,e.r);t=Math.min(t,e.t);b=Math.max(b,e.b);}
      if(arr.length<=6)return {l,t,r,b,arr};
      arr.sort(r-l>b-t?(a,b)=>a.l+a.r-b.l-b.r:(a,b)=>a.t+a.b-b.t-b.b);
      const mid=arr.length>>1;
      return {l,t,r,b,one:split(arr.slice(0,mid)),two:split(arr.slice(mid))};
    }
    return split(edges);
  }
  function proximity(a,b,dx,dy,d,same=false){
    if(a.r+d<b.l+dx||b.r+dx+d<a.l||a.b+d<b.t+dy||b.b+dy+d<a.t)return false;
    if(!a.arr&& (b.arr || a.r-a.l+a.b-a.t>b.r-b.l+b.b-b.t))
      return proximity(a.one,b,dx,dy,d,same)||proximity(a.two,b,dx,dy,d,same);
    if(!b.arr)return proximity(a,b.one,dx,dy,d,same)||proximity(a,b.two,dx,dy,d,same);
    for(let e of a.arr)for(let f of b.arr){
      if(e.r+d<f.l+dx||f.r+dx+d<e.l||e.b+d<f.t+dy||f.b+dy+d<e.t)continue;
      if(same&&(e.i>=f.i||f.i-e.i===1||f.i-e.i===e.n-1))continue;
      if(near(e,f,dx,dy,d*d))return true;
      if(e.arc||f.arc){
        const probe=d+(e.sag||0)+(f.sag||0)+eps;
        if(near(e,f,dx,dy,probe*probe)&&edgeGap(e,f,dx,dy).d2<d*d)return true;
      }
    }
    return false;
  }
  // Unite only unambiguous endpoints. Branches remain open.
  function stitch(paths,tol){
    const rings=[],open=[],raw=[],map=new Map(),ends=[];
    for(const path of paths){
      let pts=path.points;
      if(pts.length<2)continue;
      if(path.closed|| (pts.length>2 && sq(pts[0],pts.at(-1))<=tol*tol)) {
        rings.push({r:pts,layer:path.layer,join:path.closed?eps:tol});
      }else raw.push(path);
    }
    const key=(x,y)=>x+'_'+y;
    raw.forEach((v,i)=>{
      for(let k=0;k<2;k++){
        let p=v.points[k?-1+v.points.length:0],x=Math.floor(p[0]/tol),y=Math.floor(p[1]/tol);
        const j=key(x,y); if(!map.has(j))map.set(j,[]);
        map.get(j).push(i*2+k);ends.push({p,x,y});
      }
    });
    let peers=ends.map(({p,x,y},i)=>{
      let match=-1;
      for(let u=x-1;u<=x+1;u++)for(let v=y-1;v<=y+1;v++)
        for(const j of map.get(key(u,v))||[]){
          if((j>>1)===(i>>1)||sq(p,ends[j].p)>tol*tol)continue;
          if(match!==-1)return -1;
          match=j;
        }
      return match;
    });
    const used=new Set();
    function walk(start){
      if(used.has(start>>1))return;
      let j=start,line=[],layer=raw[start>>1].layer,mixed=false;
      while(j>=0&&!used.has(j>>1)){
        let a=raw[j>>1].points;
        if(raw[j>>1].layer!==layer)mixed=true;
        used.add(j>>1);
        for(let z=line.length?1:0;z<a.length;z++)line.push(a[j%2?a.length-1-z:z]);
        const peer=peers[j^1];
        j=peer>=0&&peers[peer]===(j^1)?peer:-1;
      }
      if(j===start)rings.push({r:line,layer,mixed});
      else open.push(line);
    }
    for(let i=0;i<ends.length;i++)if(peers[i]<0)walk(i);
    for(let i=0;i<ends.length;i+=2)walk(i);
    return {rings,open};
  }
  function clean(r,tol){
    const a=[];
    for(const p of r)if(!a.length||sq(a.at(-1),p)>1e-14)a.push(p);
    if(a.length>=3&&sq(a[0],a.at(-1))<=tol*tol)a.pop();
    const out=[];
    for(let i=0;i<a.length;i++){
      const p=a[i],q=a[(i+1)%a.length],b=a[(i+a.length-1)%a.length];
      if(pointSeg(...p,...q,...b)>1e-16)out.push(p);
    }
    return out;
  }
  // Optional diagnostics refer to the very same stitched, filtered contours
  // that feed the importer. Never reinterpret an unjoined engraving as a cut.
  function detect(paths,tol=.02,ignoreFrame=false,report=null){
    let {rings,open}=stitch(paths,tol),bad=[],c=[],warnings=[];
    if(report)for(const r of open)report('open',r);
    const sourceLayers=new WeakMap();
    for(const {r,layer,join=tol,mixed} of rings){
      const p=clean(r,join), area=p.length<3?0:Math.abs(signed(p));
      if(area<1e-6){
        if(report){
          const tr=p.length>3&&tree([p]);
          report(tr&&proximity(tr,tr,0,0,eps,true)?'self':'empty',r);
        }
        bad.push(r);continue;
      }
      const tr=tree([p]);
      if(proximity(tr,tr,0,0,eps,true)){report?.('self',p);bad.push(p);continue;}
      sourceLayers.set(p,mixed?null:layer);
      c.push({r:p,area,bb:box(p),layer,tr,parent:null,depth:0,holes:[]});
    }
    if(c.length>6000)throw Error('Mehr als 6.000 Konturen. Bitte die Zeichnung aufteilen.');
    c.sort((a,b)=>b.area-a.area);
    let crossings=0,duplicates=0;
    for(let i=0;i<c.length;i++){
      let a=c[i];
      for(let j=i-1;j>=0;j--){
        const q=c[j],A=a.bb,B=q.bb;
        if(q.skip||A.r<B.l||A.l>B.r||A.b<B.t||A.t>B.b)continue;
        if(proximity(a.tr,q.tr,0,0,eps)){
          // Drop literal copies only. Other touching contours can be distinct parts.
          if(Math.abs(a.area-q.area)<eps && a.r.length===q.r.length && a.r.every((p,k)=>sq(p,q.r[k])<1e-14)){
            report?.('duplicate',a.r,q.r);
            a.skip=true;duplicates++;break;
          }
          report?.('overlap',a.r,q.r);
          crossings++;continue;
        }
        if(!a.parent&&A.l>=B.l&&A.r<=B.r&&A.t>=B.t&&A.b<=B.b&&inside(a.r[0],q.r))a.parent=q;
      }
      if(a.parent&&!a.skip)a.depth=a.parent.depth+1;
    }
    const roots=c.filter(a=>!a.parent&&!a.skip);
    const hasFrame=roots.length===1&&c.some(a=>a.depth===1&&!a.skip);
    if(ignoreFrame){
      if(!hasFrame)throw Error('Kein eindeutiger äußerer Rahmen erkannt. Die Option bitte ausschalten.');
      roots[0].skip=true;
      for(const a of c)if(!a.skip)a.depth--;
    }
    for(const a of c){
      if(!a.skip&&a.depth%2)a.parent.holes.push(a.r);
    }
    const parts=[];
    for(const a of c){
      if(a.skip||a.depth%2)continue;
      const b=a.bb;
      let contours=[a.r,...a.holes];
      if(a.holes.length>1){
        const boxes=a.holes.map(r=>box(r));
        let reject=false;
        for(let k=0;k<a.holes.length&&!reject;k++)for(let j=0;j<k;j++){
          const A=boxes[k],B=boxes[j];
          if(A.l>B.r||B.l>A.r||A.t>B.b||B.t>A.b)continue;
          if(proximity(tree([a.holes[k]]),tree([a.holes[j]]),0,0,eps)){reject=true;break;}
        }
        if(reject){bad.push(...contours);continue;}
      }
      parts.push({x:b.l,y:b.t,w:b.w,h:b.h,layer:a.layer,
        ringLayers:contours.map(r=>sourceLayers.get(r)),
        rings:contours.map(r=>r.map(([x,y])=>[x-b.l,y-b.t])),
        area:a.area-a.holes.reduce((s,r)=>s+Math.abs(signed(r)),0)});
    }
    if(open.length)warnings.push(open.length+' offene Linienzüge sind rot gestrichelt markiert und vom Zuschnitt ausgeschlossen.');
    if(bad.length)warnings.push(bad.length+' ungültige oder sich überschneidende Konturen wurden ausgelassen. Bitte die Zeichnung prüfen.');
    if(crossings)warnings.push(crossings+' Berührungen oder Kreuzungen zwischen Konturen. Zuordnung der Teile und Ausschnitte prüfen.');
    if(duplicates)warnings.push(duplicates+' identische Konturen wurden entfernt.');
    return {parts,open:open.concat(bad),warnings,hasFrame};
  }
  // x/y locate the upper-left corner of the world-space bounding box.
  // Dimensions and polygon vertices refer to the unrotated obstacle.
  function zoneRing(z){
    const {x,y,w,h,angle=0,shape:kind='rect'}=z;
    const theta=angle*Math.PI/180,cs=Math.cos(theta),sn=Math.sin(theta);
    const rotate=([a,b])=>[a*cs-b*sn,a*sn+b*cs];
    let ring;
    if(kind==='circle'||kind==='ellipse'){
      // Circumscribed tangents keep the entire ellipse out of the cut.
      // Include tangents at the four extrema to preserve exact stock limits.
      const a=w/2,b=h/2,tau=2*Math.PI;
      const n=4*Math.ceil(Math.max(32,Math.PI/Math.acos(1/(1+.005/Math.max(a,b))))/4);
      const angles=Array.from({length:n},(_,i)=>tau*i/n);
      for(const v of [Math.atan2(-b*sn,a*cs),Math.atan2(b*cs,a*sn)]){
        for(const t of [v,v+Math.PI])angles.push((t+tau)%tau);
      }
      angles.sort((a,b)=>a-b);
      const knots=angles.filter((v,i)=>!i||v-angles[i-1]>1e-10);
      if(tau-knots.at(-1)<1e-10)knots.pop();
      ring=knots.map((v,i)=>{
        const u=knots[i+1]??tau,mid=(v+u)/2,f=1/Math.cos((u-v)/2);
        return rotate([a*Math.cos(mid)*f,b*Math.sin(mid)*f]);
      });
    }else if(kind==='polygon'){
      if(!Array.isArray(z.points)||z.points.length<3||z.points.length>256||
         z.points.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n)||n<0||n>1)))
        throw Error('Ein Polygon braucht 3 bis 256 gültige Eckpunkte.');
      const bounds=box(z.points);
      if(Math.abs(bounds.w-1)>eps||Math.abs(bounds.h-1)>eps)throw Error('Die Polygonmaße stimmen nicht mit den Ecken überein.');
      ring=z.points.map(([u,v])=>rotate([u*w,v*h]));
    }else if(kind==='rect')ring=[[0,0],[w,0],[w,h],[0,h]].map(rotate);
    else throw Error('Unbekannte Sperrflächenform.');
    const {l,t}=box(ring);
    return ring.map(([u,v])=>[x+(u-l),y+(v-t)]);
  }
  function zone(z,W=100000,H=100000){
    const {x,y,w,h,height=0,angle=0,clearance=0}=z;
    if(![x,y,w,h,height,angle,clearance,W,H].every(Number.isFinite)||x<0||y<0||w<.001||h<.001||
       w>100000||h>100000||height<0||height>100000||Math.abs(angle)>360||clearance<0||clearance>100000||
       (z.shape==='circle'&&w!==h))throw Error('Ungültige Maße, Höhe, Drehung oder Zugabe.');
    const ring=zoneRing(z);
    const bb=box(ring);
    if(bb.r>W+eps||bb.b>H+eps)throw Error('Die Sperrfläche liegt außerhalb der Platte.');
    const s=shape({rings:[ring]},0,false);
    if(z.shape==='polygon'&&(Math.abs(signed(ring))<1e-7||
       ring.some((p,i)=>sq(p,ring[(i+1)%ring.length])<1e-14)||proximity(s.tr,s.tr,0,0,eps,true)))
      throw Error('Das Polygon darf sich nicht selbst schneiden oder doppelte Punkte enthalten.');
    s.clearance=clearance;
    return {x,y,s,zone:true};
  }
  function shape(p,angle,useHoles=true){
    const a=angle*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);
    let rings=p.rings.map(r=>r.map(([x,y])=>[x*cs-y*sn,x*sn+y*cs]));
    const b=box(rings[0]);
    rings=rings.map(r=>r.map(([x,y])=>[x-b.l,y-b.t]));
    let solid=useHoles&&!p.protect099?rings:[rings[0]];
    // Preserve the actual cut for export. The larger oriented blank is only a collision mask.
    if(p.envelope099){
      const {l,t,r,b:bottom}=p.envelope099;
      solid=[[[l,t],[r,t],[r,bottom],[l,bottom]].map(([x,y])=>[x*cs-y*sn-b.l,x*sn+y*cs-b.t])];
    }
    const holes=solid.slice(1).map((r,i)=>({...box(r),r0:r,area:Math.abs(signed(r)),index:i}));
    const operations=(p.operations||[]).map(t=>({...t,points:t.points.map(([x,y])=>[x*cs-y*sn-b.l,x*sn+y*cs-b.t])}));
    const arcs=p.curves?.map(r=>r?.map(c=>c&&({x:c.x*cs-c.y*sn-b.l,y:c.x*sn+c.y*cs-b.t,r:c.r})));
    const tr=tree(solid,p.envelope099?null:arcs);
    const allTree=solid.length<rings.length?tree(rings,arcs):null;
    return {rings,operations,drills:p.drills||[],solid,tr,allTree,arcs,holes,w:b.w,h:b.h,angle,rect:!p.envelope099&&!arcs?.[0]&&solid.length===1&&Math.abs(Math.abs(signed(rings[0]))-b.w*b.h)<1e-7};
  }
  function collide(a,x,y,b,u,v,gap){
    const dx=u-x,dy=v-y,g=gap+(a.clearance||0)+(b.clearance||0)-eps;
    if(dx+b.tr.l>=a.tr.r+g||dx+b.tr.r<=a.tr.l-g||dy+b.tr.t>=a.tr.b+g||dy+b.tr.b<=a.tr.t-g)return false;
    if(a.rect&&b.rect)return Math.max(0,dx-a.w,-dx-b.w)**2+Math.max(0,dy-a.h,-dy-b.h)**2<g*g;
    if(proximity(a.tr,b.tr,dx,dy,g))return true;
    let [xx,yy]=a.solid[0][0];
    if(contains(b.solid,xx-dx,yy-dy))return true;
    [xx,yy]=b.solid[0][0];
    return contains(a.solid,xx+dx,yy+dy);
  }
  function valid(a,x,y,list,cfg,except=null){
    if(!Number.isFinite(x+y)||x+a.tr.l<cfg.margin-eps||y+a.tr.t<cfg.margin-eps||x+a.tr.r>cfg.w-cfg.margin+eps||y+a.tr.b>cfg.h-cfg.margin+eps)return false;
    return !list.some(b=>b!==except&&collide(a,x,y,b.s,b.x,b.y,cfg.gap));
  }
  function host(a,list){
    const [x,y]=a.s.rings[0][0];let found=null;
    for(let b of list)if(b!==a)for(let h of b.s.holes){
      if((!found||found.area>h.area)&&inside([a.x+x-b.x,a.y+y-b.y],h.r0))found={part:b,area:h.area,index:h.index};
    }
    return found;
  }
  function lasso(r){
    const tr=tree([r]);
    return p=>inside([p.rings[0][0][0]+p.x,p.rings[0][0][1]+p.y],r)&&
      !proximity(tr,tree([p.rings[0]]),p.x,p.y,eps);
  }
  // Largest safe axis-aligned rectangle within the usable area. A sweep-line
  // histogram excludes all part and obstacle bounding boxes expanded by gap.
  function remnant(page,margin,gap,minW=0,minH=0){
    const W=page.stock.w-margin,H=page.stock.h-margin;
    const xs=new Set([margin,W]),rows=new Map([[margin,[]],[H,[]]]);
    function event(y,l,r,delta){
      if(!rows.has(y))rows.set(y,[]);
      rows.get(y).push({l,r,delta});
    }
    for(const a of page.all){
      const pad=gap+(a.s.clearance||0),edge=a.s.tr||{l:0,t:0,r:a.s.w,b:a.s.h};
      const l=Math.max(margin,a.x+edge.l-pad),r=Math.min(W,a.x+edge.r+pad);
      const t=Math.max(margin,a.y+edge.t-pad),b=Math.min(H,a.y+edge.b+pad);
      if(l>=r||t>=b)continue;
      xs.add(l);xs.add(r);event(t,l,r,1);event(b,l,r,-1);
    }
    const X=[...xs].sort((a,b)=>a-b),Y=[...rows.keys()].sort((a,b)=>a-b);
    const ind=new Map(X.map((v,i)=>[v,i])),n=X.length-1;
    const covered=new Int32Array(n),base=new Float64Array(n).fill(margin),stack=[];
    let best={x:margin,y:margin,w:0,h:0,area:0};
    for(let row=0;row<Y.length-1;row++){
      const y=Y[row+1];
      for(const e of rows.get(Y[row]))for(let k=ind.get(e.l),end=ind.get(e.r);k<end;k++)covered[k]+=e.delta;
      stack.length=0;
      for(let k=0;k<=n;k++){
        if(k<n&&covered[k])base[k]=y;
        const top=k===n?y:base[k];
        while(stack.length&&base[stack.at(-1)]<top){
          const j=stack.pop(),left=stack.length?stack.at(-1)+1:0;
          const h=y-base[j],w=X[k]-X[left],area=w*h;
          if(w+eps>=minW&&h+eps>=minH&&area>best.area+eps)best={x:X[left],y:base[j],w,h,area};
        }
        stack.push(k);
      }
    }
    return best;
  }
  return {closest,line,zoneRing,zone,remnant,stitch,box,sq,signed,inside,contains,pointSeg,detect,shape,collide,valid,host,lasso};
}
if(typeof module!=='undefined')module.exports=makeGeometry;
