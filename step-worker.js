/*
 * CM Nesting / STEP projection.  All processing runs in the local worker.
 * Open CASCADE reads and tessellates actual STEP solids in millimetres.
 * The union of their projected triangles produces a silhouette per mesh.
 * This intentionally projects pocket floors too, so blind pockets stay solid.
 */
globalThis.importStep = (() => {
  'use strict';
  const unitX=[1,0,0], unitY=[0,1,0], unitZ=[0,0,1];
  const planes = {xy:[unitX,unitY,unitZ],xz:[unitX,unitZ,[0,-1,0]],yz:[unitY,unitZ,unitX]};
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const times=(v,f)=>[v[0]*f,v[1]*f,v[2]*f];
  const length=v=>Math.hypot(v[0],v[1],v[2]);
  const unit=v=>times(v,1/length(v));
  const tri=(pos,idx,i)=>cross(sub(pos[idx[i+1]],pos[idx[i]]),sub(pos[idx[i+2]],pos[idx[i]]));
  const scale=10000;
  const abs=Math.abs;
  const num=n=>String(Math.round(n*100)/100).replace('.',',');
  const error=message=>{throw Error(message);};
  let instance;

  // A dominant face is identified from B-rep face ranges, not from arbitrary
  // individual tessellation triangles. Curved faces do not pass the plane test.
  function planarFaces(pos,idx,faces) {
    const flat=[];
    for(const [id,f] of faces.entries()){
      if(f.last<f.first || f.first<0 || 3*f.last+2>=idx.length)continue;
      let area=0,largest=0,n=null;
      for(let i=3*f.first;i<=3*f.last;i+=3){
        const normal=tri(pos,idx,i),size=length(normal);
        area+=size;
        if(size>largest){n=normal;largest=size;}
      }
      if(!(largest>1e-10))continue;
      n=unit(n);
      const ref=pos[idx[3*f.first]];
      let planar=true;
      for(let i=3*f.first;i<3*(f.last+1);i++){
        if(abs(dot(sub(pos[idx[i]],ref),n))>1e-5){planar=false;break;}
      }
      if(planar)flat.push({face:f,n,area,id});
    }
    flat.sort((a,b)=>b.area-a.area);
    return flat;
  }
  function findPlane(pos,idx,flat,pick=null){
    if(!flat.length)return null;
    const main=pick||flat[0],ambiguous=!pick&&flat.some(f=>f.area>main.area*.97&&abs(dot(main.n,f.n))<.99999);
    const nearest=Object.keys(planes).sort((a,b)=>abs(dot(main.n,planes[b][2]))-abs(dot(main.n,planes[a][2])))[0];
    const axes=planes[nearest];
    if(length(cross(main.n,axes[2]))<1e-9){
      if(!pick)return {axes,name:nearest.toUpperCase(),ambiguous};
      const n=times(pick.n,-1),u=axes[0];
      return {axes:[u,unit(cross(n,u)),n],name:nearest.toUpperCase()};
    }
    // For arbitrary mounting angles use the longest actual boundary segment,
    // not a triangulation diagonal. Preserve a deterministic handedness.
    const n=pick||dot(main.n,axes[2])<0?times(main.n,-1):main.n;
    const border=new Map();
    for(let i=3*main.face.first;i<=3*main.face.last;i+=3)for(let k=0;k<3;k++){
      const a=idx[i+k],b=idx[i+(k+1)%3],key=Math.min(a,b)*pos.length+Math.max(a,b);
      if(border.has(key))border.delete(key);else border.set(key,[a,b]);
    }
    let longest=0,longDir=axes[0];
    for(const [a,b] of border.values()){
      const v=sub(pos[b],pos[a]),len=length(v);
      if(len>longest+1e-7){longest=len;longDir=v;}
    }
    let u=unit(sub(longDir,times(n,dot(longDir,n))));
    if(dot(u,axes[0])<0)u=times(u,-1);
    return {axes:[u,unit(cross(n,u)),n],name:'Bauteilebene',ambiguous};
  }

  // Orient every triangle in the same 2D sense and cancel opposed shared
  // edges before running the non-zero winding union. Each triangle otherwise
  // contributes one winding to every point under its projected area.
  function silhouette(pos,idx,axes){
    const [u,v,n]=axes, pts=[],map=new Map(),vertices=new Uint32Array(pos.length);
    let zmin=Infinity,zmax=-Infinity;
    for(let i=0;i<pos.length;i++){
      const p=pos[i],z=dot(p,n);
      zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);
      const X=Math.round(dot(p,u)*scale),Y=-Math.round(dot(p,v)*scale),key=X+','+Y;
      if(!map.has(key)){map.set(key,pts.length);pts.push({X,Y});}
      vertices[i]=map.get(key);
    }
    const bins=new Map(),stride=pts.length;
    const edge=(a,b)=>{
      const key=a<b?a*stride+b:b*stride+a,amount=(bins.get(key)||0)+(a<b?1:-1);
      if(!amount)bins.delete(key);else bins.set(key,amount);
    };
    let oblique=false;
    for(let i=0;i<idx.length;i+=3){
      const a=vertices[idx[i]],b=vertices[idx[i+1]],c=vertices[idx[i+2]];
      if(a===b||b===c||a===c)continue;
      const A=pts[a],B=pts[b],C=pts[c];
      const area=(B.X-A.X)*(C.Y-A.Y)-(C.X-A.X)*(B.Y-A.Y);
      if(!area)continue;
      if(!oblique){
        const normal=tri(pos,idx,i),len=length(normal);
        if(len>1e-8){
          const facing=abs(dot(normal,n))/len;
          if(facing>1e-6&&facing<.999999)oblique=true;
        }
      }
      if(area>0){edge(a,b);edge(b,c);edge(c,a);}
      else{edge(b,a);edge(c,b);edge(a,c);}
    }
    if(!bins.size)error('Die gewählte Ansicht hat keine Fläche. Bitte eine andere Projektion wählen.');
    if(bins.size>175000)error('Zu viele projizierte Kanten. Bitte die STEP-Datei vereinfachen.');
    // For closed solids top and bottom contribute identical winding counts.
    // Divide by their common factor when possible to reduce duplicate paths.
    const divisor=Array.from(bins.values()).every(v=>v%2===0)?2:1;
    const out=new Map();
    for(const [k,count] of bins){
      const lo=Math.floor(k/stride),hi=k%stride;
      const a=count>0?lo:hi,b=count>0?hi:lo;
      if(!out.has(a))out.set(a,[]);
      for(let i=0;i<abs(count)/divisor;i++)out.get(a).push(b);
    }
    // Split Eulerian walks into simple cycles at every repeated vertex.
    const cycles=[],depths=new Map(),walk=[];
    for(const [start,arr] of out)while(arr.length){
      let node=start;
      for(;;){
        if(depths.has(node)){
          const from=depths.get(node),loop=walk.splice(from);
          for(const j of loop)depths.delete(j);
          if(loop.length>2)cycles.push(loop.map(j=>pts[j]));
          if(!walk.length)break;
        }
        depths.set(node,walk.length);walk.push(node);
        const next=out.get(node);
        if(!next?.length)error('Die projizierten Kanten ergeben keine geschlossene Fläche.');
        node=next.pop();
      }
    }
    if(!cycles.length)error('Die Projektion enthält keine geschlossenen Umrisse.');
    ClipperLib.Error=()=>error('Die projizierten Flächen konnten nicht vereinigt werden.');
    const clip=new ClipperLib.Clipper(),result=[];
    clip.StrictlySimple=true;
    clip.AddPaths(cycles,ClipperLib.PolyType.ptSubject,true);
    const rule=ClipperLib.PolyFillType.pftNonZero;
    if(!clip.Execute(ClipperLib.ClipType.ctUnion,result,rule,rule)||!result.length)
      error('Die Projektion ließ sich nicht zu Schnittkonturen verbinden.');
    const rings=[];
    let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity,dust=0;
    for(const ring of result){
      if(ring.length<3||abs(ClipperLib.Clipper.Area(ring))<scale*scale*1e-6){dust++;continue;}
      rings.push(ring.map(p=>{
        xmin=Math.min(xmin,p.X);xmax=Math.max(xmax,p.X);ymin=Math.min(ymin,p.Y);ymax=Math.max(ymax,p.Y);
        return [p.X,p.Y];
      }));
    }
    if(!rings.length)error('Die Projektion liegt unter der nutzbaren Größe.');
    const depth=zmax-zmin;
    const intermediate=depth>.002&&pos.some(p=>{const z=dot(p,n);return z>zmin+.001&&z<zmax-.001;});
    for(const ring of rings)for(const p of ring){p[0]=(p[0]-xmin)/scale;p[1]=(p[1]-ymin)/scale;}
    return {rings,w:(xmax-xmin)/scale,h:(ymax-ymin)/scale,depth,oblique,intermediate,dust};
  }

  // Check that no volume straddles the chosen plane. Put the material above
  // the support face, including when a source shell has reversed normals.
  function support(pos,idx,flat,pick){
    const plane=findPlane(pos,idx,flat,pick),axes=plane.axes;
    const origin=pos[idx[pick.face.first*3]],n=axes[2];
    let lo=0,hi=0;
    for(const p of pos){
      const d=dot(sub(p,origin),n);
      lo=Math.min(lo,d);hi=Math.max(hi,d);
    }
    if(lo<-.001&&hi>.001)error('Die gewählte Fläche liegt im Körper. Bitte eine äußere ebene Auflage wählen.');
    if(lo<-.001){axes[1]=times(axes[1],-1);axes[2]=times(axes[2],-1);}
    return {axes,name:'Auflage '+(pick.id+1)+' · '+plane.name};
  }

  function projectMesh(mesh,axis,i,warn,options){
    const raw=mesh.attributes?.position?.array,idx=mesh.index?.array;
    if(!raw?.length||!idx?.length||raw.length%3||idx.length%3)error('Keine triangulierbare Oberfläche.');
    const pos=[];
    for(let j=0;j<raw.length;j+=3){
      const p=[raw[j]-raw[0],raw[j+1]-raw[1],raw[j+2]-raw[2]];
      if(!p.every(v=>Number.isFinite(v)&&abs(v)<1e6))error('Koordinaten außerhalb des Arbeitsbereichs.');
      pos.push(p);
    }
    const auto=axis==='auto';
    const faces=mesh.brep_faces||[],flat=planarFaces(pos,idx,faces);
    const chosen=options.faces?.[i];
    let plane=auto?findPlane(pos,idx,flat):{axes:planes[axis],name:axis.toUpperCase()};
    if(!plane){
      plane={axes:planes.xy,name:'XY (Ersatzansicht)'};
      warn('Keine ebene Auflagefläche gefunden. Die Software hat ersatzweise auf XY projiziert. Bitte vor dem Zuschnitt die Ansicht und alle Maße prüfen.');
    }
    const original=plane;
    if(chosen!=null){
      const pick=flat.find(f=>f.id===chosen);
      if(!pick)error('Diese Auflage ist nicht eben oder in der STEP-Datei nicht mehr vorhanden.');
      plane=support(pos,idx,flat,pick);
    }
    const shape=silhouette(pos,idx,plane.axes);
    const generic=!mesh.name||/^(Open CASCADE STEP translator|=>\[|MANIFOLD_SOLID_BREP|NONE\b)/i.test(mesh.name);
    const label=generic?'Körper '+(i+1):String(mesh.name).replace(/[\x00-\x1f\x7f]/g,' ').slice(0,58).trim();
    if(plane.ambiguous)warn('Mehrere ähnlich große Flächen. Bitte die automatisch gewählte Projektion kontrollieren.');
    if(plane.name==='Bauteilebene')warn('Eine geneigte Fläche wurde in die Ebene gedreht. Bitte Ausrichtung, Ansichtsseite und Maserung prüfen.');
    if(shape.depth<.001)warn('Mindestens eine STEP-Fläche ist ohne erkennbare Materialstärke.');
    else if(shape.intermediate||shape.oblique)
      warn('Stufen, Taschen oder geneigte Flächen erkannt. Nur durchgehende Öffnungen erscheinen als Ausschnitte. Bearbeitungstiefen entfallen.');
    if(shape.dust)warn('Sehr kleine Projektionsreste unter 0,000001 mm² wurden ausgelassen.');
    let mesh3d;
    if(options.preview){
      const triFaces=new Int32Array(idx.length/3).fill(-1);
      faces.forEach((f,id)=>triFaces.fill(id,f.first,f.last+1));
      const planar=flat.map(f=>{
        const axes=findPlane(pos,idx,flat,f).axes;
        return {id:f.id,area:f.area/2,axes,vertex:idx[f.face.first*3]};
      });
      mesh3d={id:i,label,position:Float64Array.from(raw),indices:Uint32Array.from(idx),triFaces,planar,
        baseAxes:original.axes,basePlane:original.name,axes:plane.axes,plane:plane.name,face:chosen??null,
        w:shape.w,h:shape.h,depth:shape.depth};
    }
    return {...shape,mesh3d,meshIndex:i,label,name:plane.name};
  }

  return async function importStep(bytes,axis='auto',options={}){
    options=options||{};
    if(!['auto','xy','xz','yz'].includes(axis))error('Unbekannte STEP-Projektion.');
    if(!(bytes instanceof Uint8Array)||!bytes.length)error('Die STEP-Datei ist leer.');
    if(bytes.length>25000000)error('Die STEP-Datei ist größer als 25 MB. Bitte die Baugruppe aufteilen.');
    const body=bytes[0]===239&&bytes[1]===187&&bytes[2]===191?bytes.subarray(3):bytes;
    const header=new TextDecoder().decode(body.subarray(0,32768)).toUpperCase();
    if(!/ISO-10303-21\s*;/.test(header)||!/HEADER\s*;/.test(header))error('Keine STEP-Datei im Klartextformat ISO 10303-21. Bitte eine .step- oder .stp-Datei wählen.');
    if(!instance)instance=occtimportjs({wasmBinary:await stepWasmBinary(),print:()=>{},printErr:()=>{}});
    const occt=await instance;
    let data;
    try{
      data=occt.ReadStepFile(body,{linearUnit:'millimeter',linearDeflectionType:'absolute_value',linearDeflection:.01,angularDeflection:.12});
    }catch(_){error('Open CASCADE konnte die STEP-Geometrie nicht einlesen. Bitte die Datei prüfen oder vereinfachen.');}
    if(!data?.success||!data.meshes?.length)error('Keine verwertbaren STEP-Flächen gefunden. Die Datei enthält eventuell nur Kurven, externe Verweise oder fehlerhafte Geometrie.');
    if(data.meshes.length>500||data.meshes.reduce((s,m)=>s+(m.index?.array?.length||0)/3,0)>700000)
      error('Die STEP-Baugruppe ist zu umfangreich. Bitte in kleinere Dateien aufteilen.');
    const notes=new Set(),problems=[],items=[],labels=new Set(),meshes=[];
    const visible=options.visible;
    if(visible!=null&&(!Array.isArray(visible)||!visible.length||visible.some(i=>!Number.isInteger(i)||i<0||i>=data.meshes.length)))
      error('Bitte mindestens einen gültigen STEP-Körper auswählen.');
    if(options.faces!=null&&Object.entries(options.faces).some(([k,v])=>!/^\d+$/.test(k)||+k>=data.meshes.length||!Number.isInteger(v)||v<0))
      error('Die gespeicherten Auflageflächen sind ungültig.');
    function warn(t){notes.add(t);}
    for(let i=0;i<data.meshes.length;i++){
      try{
        const show=visible==null||visible.includes(i);
        const part=projectMesh(data.meshes[i],axis,i,show?warn:()=>{},options);
        let id=part.label,j=2;
        while(labels.has(id))id=part.label+' ('+(j++)+')';
        part.label=id;labels.add(id);
        if(show)items.push(part);
        if(part.mesh3d){part.mesh3d.label=id;meshes.push(part.mesh3d);}
      }catch(e){
        if(options.faces?.[i]!=null)throw e;
        if(!visible||visible.includes(i))problems.push('Körper '+(i+1)+' ausgelassen. '+(e.message||'Keine geeignete Projektion.'));
      }
    }
    if(!items.length)error(problems[0]||'Keine auswertbaren Projektionen im Modell.');
    problems.slice(0,5).forEach(warn);
    if(problems.length>5)warn('Weitere ausgelassene Körper: '+(problems.length-5)+'.');
    const depths=Array.from(new Set(items.map(a=>num(a.depth))));
    if(depths.length>1)warn('Die Bauteile haben verschiedene Projektionstiefen. Bitte passende Materialstärken getrennt anordnen.');
    const axes=Array.from(new Set(items.map(a=>a.name))).join(', ');
    const width=Math.max(...items.map(a=>a.w),Math.sqrt(1.7*items.reduce((s,a)=>s+(a.w+14)*(a.h+14),0)));
    let x=0,y=0,maxH=0,points=0;
    const paths=[];
    for(const part of items){
      if(x&&x+part.w>width){x=0;y+=maxH+14;maxH=0;}
      for(const ring of part.rings){
        points+=ring.length;
        if(points>350000||paths.length>=6000)error('Zu viele STEP-Schnittkonturen. Bitte die Baugruppe aufteilen.');
        paths.push({points:ring.map(([u,v])=>[x+u,y+v]),closed:true,layer:part.label});
      }
      x+=part.w+14;maxH=Math.max(maxH,part.h);
    }
    const version=/AP242/.test(header)?'STEP AP242':/AUTOMOTIVE_DESIGN|AP214/.test(header)?'STEP AP214':/CONFIG_CONTROL_DESIGN|AP203/.test(header)?'STEP AP203':'STEP';
    const thickness=depths.length===1?' · '+depths[0]+' mm Projektionstiefe':'';
    return {paths,...(options.preview?{meshes}:{}),details:items.map(p=>({layer:p.label,depth:p.depth,plane:p.name,mesh:p.meshIndex,face:options.faces?.[p.meshIndex]??null})),warnings:Array.from(notes),version,info:items.length+' Körper · '+axes+thickness};
  };
})();
