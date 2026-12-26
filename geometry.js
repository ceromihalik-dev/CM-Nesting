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
  function tree(rings){
    const edges=[];
    for(const r of rings){
      const n=r.length;
      for(let i=0;i<n;i++){
        const [x,y]=r[i],[u,v]=r[(i+1)%n];
        edges.push({x,y,u,v,i,n,l:Math.min(x,u),r:Math.max(x,u),t:Math.min(y,v),b:Math.max(y,v)});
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
      let j=start,line=[],layer=raw[start>>1].layer;
      while(j>=0&&!used.has(j>>1)){
        let a=raw[j>>1].points;
        used.add(j>>1);
        for(let z=line.length?1:0;z<a.length;z++)line.push(a[j%2?a.length-1-z:z]);
        const peer=peers[j^1];
        j=peer>=0&&peers[peer]===(j^1)?peer:-1;
      }
      if(j===start)rings.push({r:line,layer});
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
    for(const {r,layer,join=tol} of rings){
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
        rings:contours.map(r=>r.map(([x,y])=>[x-b.l,y-b.t])),
        area:a.area-a.holes.reduce((s,r)=>s+Math.abs(signed(r)),0)});
    }
    if(open.length)warnings.push(open.length+' offene Linienzüge sind rot gestrichelt markiert und vom Zuschnitt ausgeschlossen.');
    if(bad.length)warnings.push(bad.length+' ungültige oder sich überschneidende Konturen wurden ausgelassen. Bitte die Zeichnung prüfen.');
    if(crossings)warnings.push(crossings+' Berührungen oder Kreuzungen zwischen Konturen. Zuordnung der Teile und Ausschnitte prüfen.');
    if(duplicates)warnings.push(duplicates+' identische Konturen wurden entfernt.');
    return {parts,open:open.concat(bad),warnings,hasFrame};
  }
  function shape(p,angle,useHoles=true){
    const a=angle*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a);
    let rings=p.rings.map(r=>r.map(([x,y])=>[x*cs-y*sn,x*sn+y*cs]));
    const b=box(rings[0]);
    rings=rings.map(r=>r.map(([x,y])=>[x-b.l,y-b.t]));
    const solid=useHoles?rings:[rings[0]];
    const holes=solid.slice(1).map((r,i)=>({...box(r),r0:r,area:Math.abs(signed(r)),index:i}));
    const operations=(p.operations||[]).map(t=>({...t,points:t.points.map(([x,y])=>[x*cs-y*sn-b.l,x*sn+y*cs-b.t])}));
    return {rings,operations,drills:p.drills||[],solid,tr:tree(solid),holes,w:b.w,h:b.h,angle,rect:solid.length===1&&Math.abs(Math.abs(signed(rings[0]))-b.w*b.h)<1e-7};
  }
  function collide(a,x,y,b,u,v,gap){
    const dx=u-x,dy=v-y,g=gap-eps;
    if(dx>=a.w+g||dx+b.w<=-g||dy>=a.h+g||dy+b.h<=-g)return false;
    if(a.rect&&b.rect)return Math.max(0,dx-a.w,-dx-b.w)**2+Math.max(0,dy-a.h,-dy-b.h)**2<g*g;
    if(proximity(a.tr,b.tr,dx,dy,g))return true;
    let [xx,yy]=a.solid[0][0];
    if(contains(b.solid,xx-dx,yy-dy))return true;
    [xx,yy]=b.solid[0][0];
    return contains(a.solid,xx+dx,yy+dy);
  }
  function valid(a,x,y,list,cfg,except=null){
    if(!Number.isFinite(x+y)||x<cfg.margin-eps||y<cfg.margin-eps||x+a.w>cfg.w-cfg.margin+eps||y+a.h>cfg.h-cfg.margin+eps)return false;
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
  function remnant(page,margin,gap){
    const W=page.stock.w-margin,H=page.stock.h-margin;
    const xs=new Set([margin,W]),rows=new Map([[margin,[]],[H,[]]]);
    function event(y,l,r,delta){
      if(!rows.has(y))rows.set(y,[]);
      rows.get(y).push({l,r,delta});
    }
    for(const a of page.all){
      const l=Math.max(margin,a.x-gap),r=Math.min(W,a.x+a.s.w+gap);
      const t=Math.max(margin,a.y-gap),b=Math.min(H,a.y+a.s.h+gap);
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
          if(area>best.area+eps)best={x:X[left],y:base[j],w,h,area};
        }
        stack.push(k);
      }
    }
    return best;
  }
  return {remnant,stitch,box,sq,signed,inside,contains,pointSeg,detect,shape,collide,valid,host,lasso};
}
if(typeof module!=='undefined')module.exports=makeGeometry;
