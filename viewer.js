/* CM Nesting 0.9 | Orthographic, depth-buffered 3D inspection.
 * The renderer uses the same OCCT triangles as the silhouette generator.
 * It remains usable without WebGL or hardware acceleration. No scene parser
 * executes external content, and no mesh is saved in project files.
 */
(()=>{
  'use strict';
  const PI=Math.PI;
  const D=(v,d=2)=>Number(v).toLocaleString('de-DE',{maximumFractionDigits:d});
  const safe=t=>String(t??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
  const dimensions=(m)=>m.map(d=>D(d)).join(' × ')+' mm';
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=[[1,0,0],[0,1,0],[0,0,1]];
  const swatches=['#94c8ed','#81d9c1','#b7aced','#f6ac80','#89d4e5','#d8b1ce','#b4d685','#b2bfea'];
  const surfaces={
    birch:['Birke','#f4ce98','wood'],oak:['Eiche','#d39e65','wood'],walnut:['Nussbaum','#a87150','wood'],
    mdf:['MDF','#cdac87','solid'],plastic:['Kunststoff','#98c4df','solid'],metal:['Aluminium','#c1ccda','metal'],colors:['Teilefarben','','solid']
  };
  const presets={iso:[-60,42],top:[-90,90],front:[-90,0],side:[0,0],under:[-90,-90]};
  const paths={
    cube:'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10',
    face:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    fit:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6 M8 8h8v8H8z',
    close:'M5 5l14 14m0-14L5 19',plus:'M4 12h16M12 4v16',minus:'M4 12h16',
    arrow:'M4 12h16m-6-6 6 6-6 6',reset:'M4 5v6h6M4 11a8 8 0 1 1 2 7',
    orbit:'M12 5a7 7 0 1 1-7 7M7 3l-5 5 5 5M3 8h9',
    parts:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    check:'M4 13l5 5L20 6'
  };
  const svg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  function material(d){
    const t=[d.kind,d.material,d.name,d.material?.name].join(' ').toLowerCase();
    return /nuss|walnut/.test(t)?'walnut':/eich|oak/.test(t)?'oak':/mdf|hdf/.test(t)?'mdf':/kunsts|kunstst|plastic|acryl|plexi|pvc|polycar/.test(t)?'plastic':/alum|metall|steel|stahl/.test(t)?'metal':'birch';
  }
  function extents(pos,axes=unit){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<pos.length;i+=3)for(let k=0;k<3;k++){
      const a=axes[k],v=a[0]*pos[i]+a[1]*pos[i+1]+a[2]*pos[i+2];
      if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;
    }
    return {lo,hi,size:hi.map((n,k)=>n-lo[k])};
  }
  // Manual projections must be supported by an exterior plane. Duplicate
  // the worker's guard for immediate feedback before reprocessing the file.
  function projectedFrame(m,face){
    if(!face)return {...extents(m.position,m.baseAxes),axes:m.baseAxes};
    const box=extents(m.position,face.axes);
    const v=face.vertex*3,z=dot(face.axes[2],m.position.subarray(v,v+3));
    if(z-box.lo[2]>.001&&box.hi[2]-z>.001)return null;
    const axes=box.hi[2]-z<z-box.lo[2] ? [face.axes[0],face.axes[1].map(n=>-n),face.axes[2].map(n=>-n)] : face.axes;
    return {...(axes===face.axes?box:extents(m.position,axes)),axes};
  }
  function extrude(a,id,d){
    const rings=a.s.rings,flat=[],hole=[],rim=[],pz=d.thickness;
    for(const r of rings){
      const offset=flat.length/2;
      if(offset)hole.push(offset);
      for(let j=0;j<r.length;j++){
        flat.push(r[j][0]+a.x,d.h-a.y-r[j][1]);rim.push([offset+j,offset+(j+1)%r.length]);
      }
    }
    const tris=cmEarcut(flat,hole,2),n=flat.length/2;
    if(!tris.length||cmEarcut.deviation(flat,hole,2,tris)>1e-4)throw Error('Das Werkstück '+(a.id+1)+' konnte in der Vorschau nicht sauber trianguliert werden.');
    const position=new Float64Array(n*6);
    for(let i=0;i<n;i++)for(let k=0;k<2;k++){
      const ix=(i+n*k)*3;position[ix]=flat[i*2];position[ix+1]=flat[i*2+1];position[ix+2]=pz*k;
    }
    const indices=new Uint32Array(2*tris.length+6*rim.length),triFaces=new Int32Array(indices.length/3);
    let at=0;
    for(let i=0;i<tris.length;i+=3){
      const l=tris[i],b=tris[i+1],c=tris[i+2];
      triFaces[at/3]=0;indices[at++]=l+n;indices[at++]=b+n;indices[at++]=c+n;
      triFaces[at/3]=1;indices[at++]=l;indices[at++]=c;indices[at++]=b;
    }
    for(const [l,b] of rim){
      triFaces[at/3]=2;indices[at++]=l;indices[at++]=b;indices[at++]=l+n;
      triFaces[at/3]=2;indices[at++]=b;indices[at++]=b+n;indices[at++]=l+n;
    }
    const part=parts[a.id],color=a.filler?'#26DCC3':part?.color?.[0]||swatches[a.id%swatches.length];
    return {id,filler:!!a.filler,label:`${a.filler?'F':''}${String(a.id+1).padStart(2,'0')} · ${part?.name||'Teil'} (${a.copy+1})${a.filler?' · Füllteil':''}`,position,indices,triFaces,color,w:a.s.w,h:a.s.h,depth:pz,
      paper:`${a.filler?'Füllteil · ':''}${a.angle}° · ${D(rings.length-1,0)} ${rings.length===2?'Ausschnitt':'Ausschnitte'}`};
  }
  // The drawing uses top-left coordinates. In 3D, +Y points up the sheet
  // and a fixture starts on the *top* of the material, not the table.
  function obstacle(z,index,id,plate){
    const {w,h,x,y,height=0}=z,base=plate.thickness;
    const ring=G.zoneRing(z);
    const a={id:0,copy:0,x:0,y:0,s:{w,h,rings:[ring]}};
    const m=extrude(a,id,{...plate,thickness:height});
    for(let i=2;i<m.position.length;i+=3)m.position[i]+=base;
    // Keep the fill of thin defects visible even when material rendering is active.
    const color=zoneHex(z);
    return {...m,label:`S${String(index+1).padStart(2,'0')} · ${z.type} · Z ${D(height,3)} mm`,
      zone:z,color,stripeColor:toRGB(color),
      stripe:Math.max(.001,Math.max(w,h,height)/12,Math.min(w,h)/6),
      paper:`${zoneForms[z.shape||'rect']} · ${D(z.angle||0)}° · X ${D(x,3)} · Y ${D(y,3)} mm · ${height?'Überstand '+D(height,3)+' mm':'bündig'} · Abstand ${D(zoneGap(z),3)} mm`};
  }
  function camera(az,el){
    const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el);
    return [[-sa,ca,0],[-ca*se,-sa*se,ce],[ca*ce,sa*ce,se]];
  }
  const toRGB=hex=>{const n=parseInt(String(hex).replace('#',''),16);return [n>>16,(n>>8)&255,n&255];};
  // Every visible pixel carries a z coordinate, component ID and true
  // B-rep face number. Picks use these IDs, not rectangular hit boxes.
  class Raster {
    constructor(canvas){
      this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:true});
      if(!this.ctx)throw Error('Kein Zeichenkontext für die 3D-Vorschau verfügbar.');
    }
    reset(w,h){
      this.w=w;this.h=h;
      if(this.canvas.width!==w||this.canvas.height!==h||!this.image){
        this.canvas.width=w;this.canvas.height=h;
        this.image=this.ctx.createImageData(w,h);
        this.z=new Float32Array(w*h);this.body=new Int32Array(w*h);
        this.faces=new Int32Array(w*h);this.light=new Float32Array(w*h);
      }
      this.z.fill(-Infinity);this.body.fill(-1);
    }
    pick(x,y){
      if(!this.body||x<0||y<0||x>=1||y>=1)return null;
      const i=Math.floor(x*this.w)+Math.floor(y*this.h)*this.w;
      return this.body[i]<0?null:{id:this.body[i],face:this.faces[i]};
    }
    renderMesh(m,v,org,scale,x0,y0){
      const {z,body,faces,light,w,h}=this,{position:raw,indices,triFaces,id}=m;
      const p=m.projected||=(new Float64Array(raw.length)),[X,Y,Z]=v;
      for(let i=0;i<raw.length;i+=3){
        const x=(raw[i]-org[0])*scale,y=(raw[i+1]-org[1])*scale,k=(raw[i+2]-org[2])*scale;
        p[i]=x0+x*X[0]+y*X[1]+k*X[2];p[i+1]=y0-x*Y[0]-y*Y[1]-k*Y[2];p[i+2]=x*Z[0]+y*Z[1]+k*Z[2];
      }
      for(let j=0;j<indices.length;j+=3){
        const a=3*indices[j],b=3*indices[j+1],c=3*indices[j+2],x=p[a],y=p[a+1],d=p[a+2];
        const bx=p[b],by=p[b+1],cx=p[c],cy=p[c+1];
        const l=Math.max(0,Math.ceil(Math.min(x,bx,cx)-.5)),r=Math.min(w-1,Math.floor(Math.max(x,bx,cx)-.5));
        const top=Math.max(0,Math.ceil(Math.min(y,by,cy)-.5)),bot=Math.min(h-1,Math.floor(Math.max(y,by,cy)-.5));
        if(l>r||top>bot)continue;
        const u=bx-x,t=by-y,y1=cy-y,x1=cx-x,den=u*y1-x1*t;
        if(Math.abs(den)<1e-10)continue;
        const du=y1/den,dv=-t/den,su=-x1/den,sv=u/den;
        const db=p[b+2]-d,dc=p[c+2]-d,dx=db*du+dc*dv,dy=db*su+dc*sv;
        const lambert=(.84+.32*dx+.44*dy)/Math.sqrt(1+dx*dx+dy*dy);
        const intensity=.56+.47*Math.max(-.1,lambert)+.065/Math.sqrt(1+dx*dx+dy*dy);
        const face=triFaces[j/3];
        let f=(l+.5-x)*du+(top+.5-y)*su,g=(l+.5-x)*dv+(top+.5-y)*sv;
        for(let row=top;row<=bot;row++,f+=su,g+=sv){
          let k=row*w+l,U=f,V=g;
          for(let col=l;col<=r;col++,k++,U+=du,V+=dv){
            if(U<-.0000001||V<-.0000001||U+V>1.0000001)continue;
            const depth=d+U*db+V*dc;
            if(depth<=z[k])continue;
            z[k]=depth;body[k]=id;faces[k]=face;light[k]=intensity;
          }
        }
      }
    }
    shade(scene,v,org,scale,x0,y0,fade=false){
      const {z,body,faces,light,w,h,image}=this,pix=image.data;
      const [X,Y,Z]=v,theme=surfaces[scene.finish],wood=scene.board&&theme[2]==='wood';
      const palette=[],fixtures=[],green=[91,213,167],orange=[255,179,93],red=[238,117,99];
      for(const m of scene.meshes){
        if(m.zone)fixtures[m.id]=m;
        const base=scene.board&&!m.filler&&scene.finish!=='colors'?theme[1]:m.color||swatches[m.id%swatches.length];
        palette[m.id]=m.id===scene.selected&&(!scene.board||scene.highlight)?orange:toRGB(base);
      }
      const hover=scene.hover;
      let at=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++,at++){
        const id=body[at],px=at*4;
        if(fade&&!fixtures[id])continue;
        if(id===-1){pix[px+3]=0;continue;}
        if(scene.proof){
          const rim=(at>=w&&body[at-w]!==id)||(x&&body[at-1]!==id)||(at+w<w*h&&body[at+w]!==id)||(x+1<w&&body[at+1]!==id);
          pix[px]=rim?245:226;pix[px+1]=rim?176:152;pix[px+2]=rim?103:83;pix[px+3]=rim?255:168;continue;
        }
        const face=faces[at];
        const pointing=hover&&hover.id===id&&hover.face===face;
        let col=pointing?(hover.valid?green:red):scene.picks[id]===face?green:palette[id];
        let value=light[at];
        const fixture=fixtures[id];
        if(fixture){
          // Reconstruct local coordinates in the same basis as the mesh.
          // This keeps the stripes attached to the solid during orbit and zoom.
          const a=(x+.5-x0)/scale,b=(y0-y-.5)/scale,c=z[at]/scale;
          const u=org[0]+a*X[0]+b*Y[0]+c*Z[0]-fixture.position[0];
          const t=org[1]+a*X[1]+b*Y[1]+c*Z[1]-fixture.position[1];
          const k=org[2]+a*X[2]+b*Y[2]+c*Z[2]-fixture.position[2];
          const line=face<2?u-t:u-t-k;
          col=Math.floor(line/fixture.stripe)%2?[24,24,23]:fixture.stripeColor;
          value=.32+.68*value;
        }else if(wood){
          const a=(x+.5-x0)/scale,b=(y0-y-.5)/scale,c=z[at]/scale;
          const sx=org[0]+a*X[0]+b*Y[0]+c*Z[0],sy=org[1]+a*X[1]+b*Y[1]+c*Z[1],sz=org[2]+a*X[2]+b*Y[2]+c*Z[2];
          if(face===2)value*=.88+.09*Math.sin(sz*2.7);
          else{
            const line=sy+.74*Math.sin(.017*sx+.043*sy)+.008*sx;
            value*=.992+.023*Math.sin(line*.98)+.022*Math.sin(line*.24)+.011*Math.sin(line*2.4);
          }
        }else if(scene.board&&theme[2]==='metal')value*=.93+.09*Math.sin(.009*x-.004*y);
        const rim=(at>=w&&(body[at-w]!==id||faces[at-w]!==face))||(x&&(body[at-1]!==id||faces[at-1]!==face));
        if(rim)value*=.72;
        if(fade){
          // The first pass captured all opaque workpieces. Z testing during
          // this pass rejects obstacles behind those faces. Only the front
          // side of each visible obstacle contributes to the final pixel.
          const alpha=rim ? .88 : .46,base=(1-alpha)*pix[px+3]/255;
          for(let c=0;c<3;c++)pix[px+c]=(col[c]*value*alpha+pix[px+c]*base)/(alpha+base);
          pix[px+3]=255*(alpha+base);
        }else{
          pix[px]=col[0]*value;pix[px+1]=col[1]*value;pix[px+2]=col[2]*value;pix[px+3]=255;
        }
      }
      this.ctx.putImageData(image,0,0);
    }
    release(){this.canvas.width=1;this.canvas.height=1;this.image=this.z=this.body=this.faces=this.light=null;}
  }
  function cubeOutline(d){
    const w=d.w,h=d.h,z=d.thickness;
    return [[0,h,0],[w,h,0],[w,0,0],[0,0,0],[0,h,z],[w,h,z],[w,0,z],[0,0,z]];
  }


  function viewer({meshes,title,plate=null,index,faces={},enabled=null}){
    if(!meshes?.length)throw Error('Keine Körper für die 3D-Ansicht verfügbar.');
    const source=plate?null:files[index];
    const board=!!plate,ids=meshes.map(m=>m.id),byId=new Map(meshes.map(m=>[m.id,m]));
    const scene={
      board,meshes,selected:ids.find(id=>enabled==null||enabled.includes(id))??ids[0],
      visible:new Set(enabled==null?ids:ids.filter(i=>enabled.includes(i))),
      picks:{...faces},hover:null,highlight:false,finish:board?material(plate):'colors'
    };
    const dialog=document.createElement('dialog');
    dialog.id='cm3d';dialog.setAttribute('aria-labelledby','v3name');
    function blockImport(d){
      for(const type of ['dragenter','dragover','drop'])d.addEventListener(type,e=>{e.preventDefault();e.stopPropagation();});
    }
    blockImport(dialog);
    const $=selector=>dialog.querySelector(selector);
    const all=selector=>dialog.querySelectorAll(selector);
    const button=(id,icon,label,cls='icon')=>`<button type="button" class="${cls}" id="v3${id}" title="${label}" aria-label="${label}">${svg(icon)}</button>`;
    dialog.innerHTML=`
      <div class="v3head">
        <span class="v3symbol">${svg('cube')}</span>
        <div class="v3title"><h2 id="v3name">${board?'Zuschnitt in 3D':'STEP in 3D'}</h2><span>${safe(title)}</span></div>
        <div class="spacer"></div>
        <span class="v3tag">${board?dimensions([plate.w,plate.h,plate.thickness]):D(meshes.length,0)+' Körper'}</span>
        ${button('close','close','Schließen')}
      </div>
      <div class="v3body">
        <div class="v3viewport">
          <div class="v3stage">
            <canvas tabindex="0" aria-label="3D-Modell. Pfeiltasten zum Drehen, Plus und Minus zum Zoomen, F zum Einpassen."></canvas>
            <div class="v3views">
              ${Object.entries({iso:'3D',top:'Oben',front:'Vorn',side:'Rechts',under:'Unten'}).map(([k,t])=>`<button data-view="${k}">${k==='iso'?svg('cube'):''}${t}</button>`).join('')}
              ${board?'':'<button data-view="cut" title="Schnittkontur des gewählten Körpers prüfen">Kontur</button>'}
            </div>
            <svg id="v3axes" viewBox="-45 -45 90 90" aria-hidden="true"></svg>
            <div class="v3zoom">
              ${button('out','minus','Verkleinern')}<output id="v3scale">100 %</output>${button('in','plus','Vergrößern')}<span class="sep"></span>${button('fit','fit','Einpassen (F)')}
            </div>
            <div id="v3markers" aria-hidden="true"></div><div id="v3hint" role="status" hidden></div>
          </div>
          <div class="v3foot">${svg('orbit')}<span>Ziehen dreht · Umschalt + Ziehen verschiebt · Mausrad zoomt</span></div>
        </div>
        <div class="v3panel">
          <div class="v3block">
            <div class="v3line"><h3>${board?plate.zones?.length?'Plattenplan':'Werkstücke':'Körper'}</h3><span class="spacer"></span><span id="v3count"></span></div>
            <div class="v3line"><button class="link" id="v3all">Alle zeigen</button><button class="link" id="v3solo">Nur Auswahl</button></div>
          </div>
          <div id="v3list">${meshes.map(m=>`<div class="v3row${m.zone?' v3zone':''}" data-id="${m.id}">
            <input type="checkbox" aria-label="${safe(m.label)} einblenden">
            <button type="button" title="${safe(m.label)}">
              <i style="--zoneColor:${m.zone?m.color:'transparent'};background:${safe(m.color||swatches[m.id%swatches.length])}"></i>
              <span>${safe(m.label)}</span>
            </button></div>`).join('')}</div>
          <div class="v3properties v3block">
            <b id="v3label"></b>
            <div id="v3dims"></div>
            <div id="v3detail"></div>
            ${board?`<label class="v3field">Materialansicht
              <select id="v3finish">${Object.entries(surfaces).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('')}</select>
              </label><label class="v3check"><input type="checkbox" id="v3frame" checked> Plattenumriss</label>
              ${plate.zones?.length?`<label class="v3check"><input type="checkbox" id="v3fade"> Sperrflächen transparent</label>
              <label class="v3check"><input type="checkbox" id="v3heights" checked> Höhen anzeigen</label>
              <p>Gelb markiert Spannmittel, Rot markiert Materialfehler. Höhe ab Plattenoberseite.</p>`:'<p>Vorschau der Schnittkonturen in Plattenstärke. Die Ansicht ändert den Zuschnitt nicht.</p>'}`:
              `<div class="v3line v3actions">
                <button id="v3pick">${svg('face')} Auflage wählen</button>
                ${button('reset','reset','Flächenauswahl zurücksetzen')}
              </div>
              <label class="v3field">Projektionsfläche
                <select id="v3plane"></select>
              </label>
              <p>Die markierte Auflage liegt beim Zuschnitt unten. Nur sichtbare Körper und durchgehende Öffnungen werden übernommen.</p>`}
          </div>
          <div class="v3submit"><button id="v3apply" class="primary">
          ${board?'Schließen':'Für Zuschnitt übernehmen'} ${svg(board?'check':'arrow')}
          </button></div>
        </div>
      </div>`;
    const canvas=$('canvas'),raster=new Raster(canvas),stage=$('.v3stage'),hint=$('#v3hint');
    const rows=[...all('.v3row')],bounds=new Map(meshes.map(m=>[m.id,extents(m.position)]));
    const withZones=board&&plate.zones?.length>0;
    let selecting=false,frame=null,drag=null,mode='iso',az=-60*PI/180,el=42*PI/180,raf=0;
    let origin=[0,0,0],zoom=1,panX=0,panY=0,basex=1,basey=1,wire=board?cubeOutline(plate):null;
    const selected=()=>byId.get(scene.selected);
    const say=message=>{hint.hidden=!message;hint.textContent=message||'';};
    function measure(keepView=false){
      scene.proof=mode==='cut';
      if(scene.proof){
        const {lo,hi,size,axes}=frame;
        const center=lo.map((x,k)=>(x+hi[k])*.5);
        // Local camera basis rows are orthonormal. Their transpose transforms
        // the centre of the machining silhouette back to STEP coordinates.
        origin=unit.map((_,k)=>axes.reduce((s,row,j)=>s+center[j]*row[k],0));
        basex=Math.max(.001,size[0]);basey=Math.max(.001,size[1]);zoom=1;panX=panY=0;
        return;
      }
      let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      if(board&&$('#v3frame').checked){lo=[0,0,0];hi=[plate.w,plate.h,plate.thickness];}
      for(const [id,b] of bounds)if(scene.visible.has(id)||!scene.visible.size)for(let k=0;k<3;k++){
        lo[k]=Math.min(lo[k],b.lo[k]);hi[k]=Math.max(hi[k],b.hi[k]);
      }
      origin=lo.map((x,k)=>(x+hi[k])*.5);
      const v=camera(az,el),span=axis=>axis.reduce((s,n,i)=>s+Math.abs(n)*(hi[i]-lo[i]),0);
      basex=Math.max(.001,span(v[0]));basey=Math.max(.001,span(v[1]));
      if(!keepView){zoom=1;panX=panY=0;}
    }
    function repaint(){if(!raf&&dialog.open)raf=requestAnimationFrame(draw);}
    function fit(key){
      if(key==='cut'){cancelPick();mode=key;}
      else if(key){mode=key;az=presets[key][0]*PI/180;el=presets[key][1]*PI/180;}
      $('.v3foot span').textContent=mode==='cut'?'Schnittkontur der Auswahl · Ziehen verschiebt · Mausrad zoomt':'Ziehen dreht · Umschalt + Ziehen verschiebt · Mausrad zoomt';
      scene.hover=null;measure();repaint();
    }
    function guides(density,px,x0,y0){
      const ctx=raster.ctx,W=.5*basex*px,H=.5*basey*px;
      ctx.save();ctx.translate(x0,y0);ctx.scale(density,density);
      ctx.strokeStyle=ctx.fillStyle=getComputedStyle(stage).getPropertyValue('--dim');
      ctx.lineWidth=1;ctx.font='12px Mono, Consolas, monospace';ctx.textAlign='center';ctx.textBaseline='middle';
      function dimension(len,offset,n,side=1){
        const L=len/density,Y=offset/density+17*side;
        ctx.beginPath();
        for(const x of [-L,L]){
          ctx.moveTo(x,Y-11*side);ctx.lineTo(x,Y+6*side);
          ctx.moveTo(x-3,Y+3);ctx.lineTo(x+3,Y-3);
        }
        ctx.moveTo(-L,Y);ctx.lineTo(L,Y);ctx.stroke();ctx.fillText(D(n)+' mm',0,Y+12*side);
      }
      dimension(W,H,basex);ctx.rotate(-PI/2);dimension(H,-W,basey,-1);ctx.restore();
    }
    function draw(){
      raf=0;if(!dialog.open)return;
      const W=stage.clientWidth,H=stage.clientHeight;
      if(W<1||H<1)return;
      if(withZones&&mode===null)measure(true);
      const density=Math.min(Math.max(1.35,window.devicePixelRatio||1),Math.sqrt((drag?.moved?420000:1900000)/(W*H)));
      const w=Math.round(W*density),h=Math.round(H*density),v=scene.proof?frame.axes:camera(az,el);
      const px=zoom*Math.min(w*(scene.proof ? .77 : .86)/basex,h*(scene.proof ? .63 : .73)/basey),x0=w/2+panX*density,y0=h/2+panY*density;
      raster.reset(w,h);
      const translucent=withZones&&$('#v3fade').checked;
      for(const m of meshes)if(scene.visible.has(m.id)&&(!scene.proof||m.id===scene.selected)&&(!translucent||!m.zone))
        raster.renderMesh(m,v,origin,px,x0,y0);
      raster.shade(scene,v,origin,px,x0,y0);
      if(translucent){
        for(const m of meshes)if(m.zone&&scene.visible.has(m.id))raster.renderMesh(m,v,origin,px,x0,y0);
        raster.shade(scene,v,origin,px,x0,y0,true);
      }
      if(withZones){
        const tags=[],boxes=[];
        if($('#v3heights').checked){
          const visible=meshes.filter(m=>m.zone&&scene.visible.has(m.id));
          visible.sort((a,b)=>Number(b.id===scene.selected)-Number(a.id===scene.selected));
          for(const m of visible){
            const {lo,hi}=extents(m.projected);
            const x=(lo[0]+hi[0])/(2*density),y=lo[1]/density-9;
            const text='Z '+D(m.depth,3)+' mm',half=text.length*3.9+7;
            if(x<half||x>W-half||y<21||y>H-6||boxes.some(b=>Math.abs(x-b.x)<half+b.half&&Math.abs(y-b.y)<25))continue;
            boxes.push({x,y,half});
            tags.push(`<span style="left:${x}px;top:${y}px;color:${m.color}">${text}</span>`);
          }
        }
        $('#v3markers').innerHTML=tags.join('');
      }
      if(scene.proof)guides(density,px,x0,y0);
      if(board&&$('#v3frame').checked){
        const c=raster.ctx;
        const corners=wire.map(point=>{
          const p=point.map((n,k)=>n-origin[k]);
          return [x0+dot(p,v[0])*px,y0-dot(p,v[1])*px];
        });
        c.save();c.lineWidth=density;c.strokeStyle=getComputedStyle(stage).getPropertyValue('--dim');
        c.setLineDash([5*density,5*density]);c.globalAlpha=.6;c.beginPath();
        for(let i=0;i<8;i++){
          c.moveTo(...corners[i]);c.lineTo(...corners[i%4===3?i-3:i+1]);
          if(i<4){c.moveTo(...corners[i]);c.lineTo(...corners[i+4]);}
        }
        c.stroke();c.restore();
      }
      $('#v3axes').innerHTML=unit.map((_,k)=>{
        const x=+v[0][k]*27,y=-v[1][k]*27,col=['#f48076','#56c695','#68a9f6'][k];
        if(Math.hypot(x,y)<3)return '';
        return `<g fill="${col}"><path stroke="${col}" d="M0 0 L${x} ${y}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="2.3"/><text x="${1.37*x}" y="${1.37*y+3}" text-anchor="middle">${'XYZ'[k]}</text></g>`;
      }).join('')+'<circle cx="0" cy="0" r="3" fill="currentColor"/>';
      $('#v3scale').textContent=D(zoom*100,0)+' %';
      for(const b of all('[data-view]'))b.classList.toggle('on',b.dataset.view===mode);
    }
    function cancelPick(){
      selecting=false;scene.hover=null;canvas.classList.remove('v3picking');say('');
      $('#v3pick')?.classList.remove('on');
    }
    function validate(hit){
      if(!hit)return null;
      const m=byId.get(hit.id),f=m.planar.find(f=>f.id===hit.face);
      if(!f)return {...hit,valid:false,reason:'Eine gekrümmte Fläche ist keine ebene Auflage.'};
      if(!Object.hasOwn(f,'dims'))f.dims=projectedFrame(m,f)?.size;
      return {...hit,valid:!!f.dims,reason:'Die Auflage muss außen am Körper liegen.'};
    }
    function refresh(){
      const m=selected(),manual=scene.picks[m.id];
      $('#v3label').textContent=m.label;$('#v3label').title=m.label;
      $('#v3count').textContent=scene.visible.size+' / '+ids.length+' sichtbar';
      $('#v3apply').disabled=!board&&!scene.visible.size;
      for(const row of rows){
        const id=+row.dataset.id,visible=scene.visible.has(id);
        row.classList.toggle('v3selected',id===m.id);row.classList.toggle('v3off',!visible);
        row.querySelector('input').checked=visible;row.querySelector('button').setAttribute('aria-pressed',String(id===m.id));
      }
      if(board){
        $('#v3dims').textContent=dimensions([m.w,m.h,m.depth]);
        $('#v3detail').textContent=m.paper;
      }else{
        const plane=m.planar.find(p=>p.id===manual);
        frame=projectedFrame(m,plane)||projectedFrame(m);
        const dims=frame.size;
        $('[data-view="cut"]').disabled=!scene.visible.size;
        if(mode==='cut'){if(!scene.visible.size)fit('iso');else measure();}
        $('#v3dims').textContent=dimensions(dims||[m.w,m.h,m.depth]);
        $('#v3detail').textContent='Breite × Höhe × Tiefe';
        const s=$('#v3plane');
        const options=m.planar.slice(0,200);
        if(plane&&!options.includes(plane))options.push(plane);
        s.innerHTML=`<option value="">Dateivorgabe · ${safe(m.basePlane)}</option>`+
          options.map(f=>`<option value="${f.id}">Fläche ${f.id+1} · ${D(f.area)} mm²</option>`).join('');
        s.value=manual??'';
        s.disabled=!m.planar.length;$('#v3reset').disabled=manual==null;
        $('#v3pick').disabled=!scene.visible.size||!meshes.some(m=>scene.visible.has(m.id)&&m.planar.length);
      }
      repaint();
    }
    function select(id){
      scene.selected=id;scene.highlight=true;cancelPick();refresh();
      rows.find(row=>+row.dataset.id===id)?.scrollIntoView({block:'nearest'});
    }
    function choose(hit){
      const f=validate(hit);
      if(!f||!f.valid){say(f?.reason||'Bitte eine ebene Außenfläche anklicken.');return false;}
      scene.picks[hit.id]=hit.face;select(hit.id);return true;
    }
    function setVisible(ids){
      scene.visible=new Set(ids);cancelPick();
      if(scene.visible.size&&!scene.visible.has(scene.selected))scene.selected=ids[0];
      if(!scene.visible.size)say('Alle Körper sind ausgeblendet.');
      refresh();fit();
    }
    function zoomBy(factor,x=0,y=0){
      const next=Math.max(.05,Math.min(75,zoom*factor)),fraction=next/zoom;
      panX=x+(panX-x)*fraction;panY=y+(panY-y)*fraction;zoom=next;
      scene.hover=null;repaint();
    }

    const hitAt=e=>{
      const r=canvas.getBoundingClientRect();
      return raster.pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
    };
    canvas.oncontextmenu=e=>e.preventDefault();
    canvas.onpointerdown=e=>{
      if(drag||!e.isPrimary)return;
      e.preventDefault();canvas.focus({preventScroll:true});
      drag={x:e.clientX,y:e.clientY,az,el,panX,panY,pan:scene.proof||e.button!==0||e.shiftKey,id:e.pointerId};
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(!drag){
        if(!selecting)return;
        const raw=hitAt(e);
        if(scene.hover?.id===raw?.id&&scene.hover?.face===raw?.face)return;
        scene.hover=validate(raw);
        say(scene.hover?(scene.hover.valid?'Fläche '+(scene.hover.face+1)+' als Auflage wählen':scene.hover.reason):'Ebene Außenfläche anklicken');
        repaint();return;
      }
      if(e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<3)return;
      drag.moved=true;scene.hover=null;canvas.classList.add('v3drag');
      if(drag.pan){panX=drag.panX+dx;panY=drag.panY+dy;}
      else{mode=null;az=drag.az-dx*.009;el=Math.max(-PI/2,Math.min(PI/2,drag.el+dy*.009));}
      repaint();
    };
    canvas.onpointerleave=()=>{if(scene.hover){scene.hover=null;repaint();}};
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const was=drag;drag=null;canvas.classList.remove('v3drag');
      if(e.type==='pointerup'&&!was.moved&&!was.pan){
        const hit=hitAt(e);
        if(selecting)choose(hit);
        else if(hit)select(hit.id);
        else if(board)scene.highlight=false;
      }
      repaint();
    };
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();const r=canvas.getBoundingClientRect();
      zoomBy(Math.exp(-Math.max(-2,Math.min(2,e.deltaY*(e.deltaMode ? .04 : .0018)))),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
    },{passive:false});
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape'&&selecting){e.preventDefault();cancelPick();repaint();return;}
      if(e.target!==canvas)return;
      if(e.key==='+'||e.key==='=')zoomBy(1.25);
      else if(e.key==='-')zoomBy(.8);
      else if(e.key.toLowerCase()==='f')fit();
      else if(/^Arrow(Left|Right|Up|Down)$/.test(e.key)){
        if(scene.proof)fit('iso');
        mode=null;
        if(e.key==='ArrowLeft'||e.key==='ArrowRight')az+=e.key==='ArrowLeft' ? .15 : -.15;
        else el=Math.max(-PI/2,Math.min(PI/2,el+(e.key==='ArrowUp' ? .15 : -.15)));
        repaint();
      }else return;
      e.preventDefault();
    };
    $('#v3list').onclick=e=>{
      const row=e.target.closest('.v3row');if(!row)return;
      const id=+row.dataset.id;
      if(e.target.matches('input')){
        if(e.target.checked)scene.visible.add(id);else scene.visible.delete(id);
        setVisible([...scene.visible]);
      }else{
        if(!scene.visible.has(id)){scene.visible.add(id);fit();}
        select(id);
      }
    };
    for(const b of all('[data-view]'))b.onclick=()=>fit(b.dataset.view);
    $('#v3all').onclick=()=>setVisible(ids);$('#v3solo').onclick=()=>setVisible([scene.selected]);
    $('#v3fit').onclick=()=>fit();$('#v3in').onclick=()=>zoomBy(1.25);$('#v3out').onclick=()=>zoomBy(.8);
    if(board){
      $('#v3frame').onchange=()=>fit();
      if(withZones){
        $('#v3fade').checked=localRead('transparentZones',false)===true;
        $('#v3heights').checked=localRead('showZoneHeights',true)!==false;
        $('#v3fade').onchange=e=>{localWrite('transparentZones',e.target.checked);repaint();};
        $('#v3heights').onchange=e=>{localWrite('showZoneHeights',e.target.checked);repaint();};
      }
      $('#v3finish').value=scene.finish;
      $('#v3finish').onchange=e=>{scene.finish=e.target.value;scene.highlight=false;repaint();};
    }else{
      $('#v3pick').onclick=e=>{
        if(selecting)cancelPick();
        else{
          if(scene.proof)fit('iso');
          selecting=true;canvas.classList.add('v3picking');e.currentTarget.classList.add('on');
          say('Ebene Außenfläche anklicken · Esc bricht ab');
          canvas.focus({preventScroll:true});
        }
        repaint();
      };
      $('#v3reset').onclick=()=>{delete scene.picks[scene.selected];cancelPick();refresh();};
      $('#v3plane').onchange=e=>{
        if(e.target.value==='')$('#v3reset').click();
        else if(!choose({id:scene.selected,face:+e.target.value}))refresh();
      };
    }
    const observer=new ResizeObserver(repaint);
    function close(){
      if(raf)cancelAnimationFrame(raf);
      observer.disconnect();raster.release();dialog.close();dialog.remove();
    }
    dialog.oncancel=e=>{e.preventDefault();close();};
    $('#v3close').onclick=close;
    function confirmEdited(){
      return new Promise(resolve=>{
        const ask=document.createElement('dialog');
        blockImport(ask);ask.id='v3warning';ask.setAttribute('aria-labelledby','v3warnname');
        ask.innerHTML=`<h2 id="v3warnname">Zeichnung ersetzen?</h2>
          <p>Die neue STEP-Projektion ersetzt die bearbeitete Zeichnung samt manuellen Änderungen und setzt die Stückzahlen dieser Datei zurück. Der bisherige Zuschnitt wird verworfen.</p>
          <div><button autofocus>Abbrechen</button><button class="primary" id="v3replace">Zeichnung ersetzen</button></div>`;
        const finish=ok=>{ask.close();ask.remove();resolve(ok);};
        ask.oncancel=e=>{e.preventDefault();finish(false);};
        ask.onkeydown=e=>e.stopPropagation();
        ask.querySelector('button').onclick=()=>finish(false);
        ask.querySelector('#v3replace').onclick=()=>finish(true);
        document.body.append(ask);ask.showModal();
      });
    }
    $('#v3apply').onclick=async()=>{
      if(!board&&!scene.visible.size)return;
      if(!board&&source?.edited&&!(await confirmEdited()))return;
      if(!board&&source!==files[index]){close();toast('Die Datei hat sich geändert. Bitte die 3D-Ansicht erneut öffnen.');return;}
      close();
      if(!board){
        try{await applyStepSelection(index,{faces:scene.picks,visible:ids.filter(i=>scene.visible.has(i))});}
        catch(e){toast(e.message||'Die Auflage konnte nicht übernommen werden.');}
      }
    };
    document.body.append(dialog);dialog.showModal();
    observer.observe(stage);fit('iso');refresh();canvas.focus({preventScroll:true});
  }
  let loading=false;
  globalThis.openViewer=async index=>{
    if(loading||document.getElementById('cm3d'))return;
    loading=true;
    try{
      const f=files[index];
      if(!f)throw Error('Keine STEP-Datei ausgewählt.');
      const data=await previewStep(index);
      if(!data||f!==files[index])return;
      viewer({meshes:data.meshes,title:f.name,index,faces:f.faces,enabled:f.visible});
    }catch(e){toast(e.message||'Die STEP-Vorschau konnte nicht geöffnet werden.');}
    finally{loading=false;}
  };
  globalThis.openBoard3D=(preview=null)=>{
    if(loading||document.getElementById('cm3d'))return;
    try{
      const list=preview?[]:current();
      const plate={...(preview||sheetInfo(sheet))};
      const zones=plate.zones||[];
      if(!list.length&&!zones.length)throw Error('Für die 3D-Ansicht zuerst Werkstücke anordnen oder Sperrflächen eintragen.');
      if(!(plate.thickness>0))plate.thickness=18;
      const name=String(plate.material?.name||plate.material||plate.kind||'');
      const meshes=zones.map((z,i)=>obstacle(z,i,i,plate));
      list.forEach(a=>meshes.push(extrude(a,meshes.length,plate)));
      viewer({title:(preview?'Sperrflächen':'Platte '+(sheet+1))+(name?' · '+name:''),meshes,plate});
    }catch(e){toast(e.message||'Die Plattenvorschau konnte nicht geöffnet werden.');}
  };
})();
