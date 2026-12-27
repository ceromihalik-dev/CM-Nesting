/* CM Nesting / DXF input. No DOM, network, or external dependencies.
   Matrices operate in the source coordinate system. The root matrix converts
   the drawing units to mm and flips Y once at the output boundary. */
(() => {
  'use strict';
  const TAU = Math.PI * 2, RAD = Math.PI / 180, TOL = 0.02;
  const UNITS = {
    1:['in',25.4], 2:['ft',304.8], 3:['mi',1609344], 4:['mm',1],
    5:['cm',10], 6:['m',1000], 7:['km',1e6], 8:['µin',0.0000254],
    9:['mil',0.0254], 10:['yd',914.4], 11:['Å',1e-7], 12:['nm',1e-6],
    13:['µm',0.001], 14:['dm',100], 15:['dam',1e4], 16:['hm',1e5],
    21:['US-ft',1200000/3937], 22:['US-in',100000/3937],
    23:['US-yd',3600000/3937], 24:['US-mi',6336000000/3937]
  };
  class Invalid extends Error {}
  function check(condition, message='ungültige Geometrie') {
    if (!condition) throw new Invalid(message);
  }
  function number(s) {
    const n = Number(s);
    check(s !== '' && Number.isFinite(n), 'fehlende oder ungültige Zahlenwerte');
    return n;
  }
  const get = (e,c,def) => e.tags.get(c)?.[0] ?? def;
  const val = (e,c,def) => number(get(e,c,def));
  const values = (e,c) => (e.tags.get(c) || []).map(number);
  const xform = (m,x,y) => [m[0]*x + m[2]*y + m[4], m[1]*x + m[3]*y + m[5]];
  const mul = (a,b) => [
    a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1],
    a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
    ...xform(a,b[4],b[5])
  ];
  // Largest singular value. Keeps the arc tolerance valid after non-uniform scaling.
  const scaleMax = m => (Math.hypot(m[0]+m[3],m[1]-m[2]) +
                         Math.hypot(m[0]-m[3],m[1]+m[2])) / 2;
  const dist = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
  const segmentDistance = (p,a,b) => {
    const dx=b[0]-a[0], dy=b[1]-a[1];
    const t=Math.max(0, Math.min(1, ((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy || 1)));
    return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
  };

  function readDXF(text, unitOverride='auto') {
    if (typeof text!=='string' || /^(AutoCAD Binary DXF)/i.test(text) || text.includes('\0'))
      throw Error('Binärdatei oder falsche Kodierung. Bitte als ASCII-DXF speichern.');
    if (text.length>40000000) throw Error('Die DXF ist zu groß. Bitte in kleinere Zeichnungen teilen.');
    const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
    if (lines.length>2000000) throw Error('Zu viele DXF-Daten. Bitte die Zeichnung aufteilen.');
    const warnings=new Map(), paths=[],roles=new Map();
    const warn = msg => warnings.set(msg,(warnings.get(msg) || 0)+1);
    const blocks=new Map(), hidden=new Set(), model=[], loose=[];
    let ins=null, section='', inHeaderUnits=false, current=null, block=null, seq=null;
    let knownSection=false, records=0, end=false;
    function consume(e) {
      if (!e) return;
      const type=e.type;
      if (type==='SECTION') {
        knownSection=true;
        section=get(e,2,'').toUpperCase();
        return;
      }
      if (type==='ENDSEC' || type==='EOF') {
        section=''; block=seq=null;
        if (type==='EOF') end=true;
        return;
      }
      if (section==='TABLES' && type==='LAYER') {
        if (Number(get(e,62,7))<0 || (Number(get(e,70,0))&1))
          hidden.add(get(e,2,'').toUpperCase());
        return;
      }
      if (section==='BLOCKS' && type==='BLOCK') {
        block={entities:[],e};
        const name=get(e,2,get(e,3,'')).toUpperCase();
        if (name) blocks.set(name,block);
        seq=null;
        return;
      }
      if (type==='ENDBLK') { block=seq=null; return; }
      const list=section==='ENTITIES' ? model :
        section==='BLOCKS' ? block?.entities : !section && !knownSection ? loose : null;
      if (!list) return;
      if (type==='SEQEND') { seq=null; return; }
      if (type==='VERTEX' && seq) { seq.push(e); return; }
      seq=type==='POLYLINE' ? (e.vertices=[]) : null;
      list.push(e);
    }
    let i=0;
    while (i<lines.length && !lines[i].trim()) i++;
    for (;i<lines.length && !end;i+=2) {
      const key=lines[i].trim();
      if (!key && i>=lines.length-1) break;
      if (!/^\d{1,4}$/.test(key) || i+1>=lines.length)
        throw Error('Ungültiges ASCII-DXF bei Zeile '+(i+1)+'.');
      const code=Number(key), raw=lines[i+1].trim();
      if (code===999) {
        // Our own optional metadata travels as a plain DXF comment, so
        // external CAD software need not understand application-specific data.
        if(current?.type==='SECTION'&&get(current,2)==='HEADER'){
          const entry=/^CM-NESTING-LAYER-V1 (AUSSEN|INNEN|TASCHE|BOHRUNG|GRAVUR|PLATTE|TEXT) ([A-Za-z0-9_-]{1,255})$/.exec(raw);
          if(entry&&roles.size<4096)roles.set(entry[2].toUpperCase(),entry[1]);
        }
        continue;
      }
      if (code===0) {
        consume(current);
        if (end) break;
        if (++records>120000) throw Error('Zu viele DXF-Objekte. Bitte die Zeichnung aufteilen.');
        current={type:raw.toUpperCase(),tags:new Map()};
        inHeaderUnits=false;
        continue;
      }
      if (!current) throw Error('Kein lesbares ASCII-DXF gefunden.');
      if (current.type==='SECTION') {
        if (code===9) inHeaderUnits=raw.toUpperCase()==='$INSUNITS';
        if (code===70 && inHeaderUnits) { ins=Number(raw); inHeaderUnits=false; }
        if (code!==2) continue;
      }
      if (!current.tags.has(code)) current.tags.set(code,[]);
      current.tags.get(code).push(raw);
      // A bulge belongs to its own vertex. Missing tags mean straight segments.
      if (current.type==='LWPOLYLINE') {
        const verts=current.vertices ||= [];
        if (code===10) verts.push([raw,undefined,0]);
        else if (verts.length && (code===20 || code===42))
          verts[verts.length-1][code===20 ? 1 : 2]=raw;
      }
    }
    if (!end) consume(current);
    if (!records || (!knownSection && !loose.length)) throw Error('Kein lesbares ASCII-DXF gefunden.');
    if (!end) warn('DXF-Endmarke fehlt. Bitte die Vollständigkeit prüfen.');
    if (!knownSection) warn('DXF ohne Abschnittsstruktur. Bitte den Import prüfen.');
    const override=String(unitOverride).toLowerCase();
    let unitDef=UNITS[ins];
    if (override!=='auto') {
      unitDef=Object.values(UNITS).find(u=>u[0]===override);
      if (!unitDef) throw Error('Unbekannte DXF-Einheit.');
    } else if (!unitDef) {
      if (ins!==null && ins!==0) throw Error('DXF-Einheit nicht unterstützt. Bitte die Einheit selbst festlegen.');
      unitDef=UNITS[4];
      warn('DXF ohne Einheit. Millimeter angenommen, Maße bitte prüfen.');
    }
    const [unit,mm]=unitDef;
    let total=0, visited=0, budget=0;
    function spend(n) {
      budget+=n;
      if (budget>18000000) throw Error('DXF-Geometrie zu komplex. Bitte die Zeichnung vereinfachen.');
    }
    function append(points,p) {
      check(p.every(v=>Number.isFinite(v) && Math.abs(v)<=1e10),'Koordinaten außerhalb des gültigen Bereichs');
      if (++total>500000) throw Error('Über 500.000 DXF-Punkte. Bitte die Zeichnung vereinfachen.');
      if (!points.length || dist(points[points.length-1],p)>1e-9) points.push(p);
    }
    function save(points,closed,layer) {
      if (points.length>2 && dist(points[0],points[points.length-1])<1e-7) {
        points.pop(); closed=true;
      }
      check(points.length>=(closed ? 3 : 2),'zu wenige verschiedene Punkte');
      if (paths.length>=50000) throw Error('Über 50.000 Pfade. Bitte die Zeichnung aufteilen.');
      const role=roles.get(layer.toUpperCase());
      const op=role==='PLATTE'?'guide':role==='TEXT'?'engrave':
        ({GRAVUR:'engrave',BOHRUNG:'drill',TASCHE:'pocket'})[role||layer];
      paths.push({points,closed:!!closed,layer,...(typeof op==='string'?{operation:op}:{})});
    }
    function arc(points,m,cx,cy,ux,uy,vx,vy,t0,sweep,skipFirst=false) {
      const r=scaleMax(m)*Math.max(Math.hypot(ux,uy),Math.hypot(vx,vy));
      check(r>0 && Number.isFinite(r) && Math.abs(sweep)>1e-13,'ungültiger Bogen');
      const step=Math.min(Math.PI/16,4*Math.asin(Math.sqrt(Math.min(1,TOL/(2*r)))));
      let n=Math.max(1,Math.ceil(Math.abs(sweep)/step));
      if (Math.abs(Math.abs(sweep)-TAU)<1e-9) n=Math.ceil(n/4)*4;
      check(n<=50000,'Bogen zu groß oder zu komplex');
      const start=points.length-(skipFirst?1:0);
      for (let j=skipFirst?1:0;j<=n;j++) {
        const t=t0+sweep*j/n, c=Math.cos(t), s=Math.sin(t);
        append(points,xform(m,cx+ux*c+vx*s,cy+uy*c+vy*s));
      }
      // Retain the source of each sampled edge. The exporter checks both axes
      // after the full transform, so a scaled ellipse can never become a circle.
      globalThis.Exports?.traceArc?.(points,start,xform(m,cx,cy),
        m[0]*ux+m[2]*uy,m[1]*ux+m[3]*uy,m[0]*vx+m[2]*vy,m[1]*vx+m[3]*vy);
    }
    function poly(points,m,v,closed) {
      check(v.length>=2,'zu wenige Stützpunkte');
      append(points,xform(m,v[0][0],v[0][1]));
      for (let j=0;j<v.length-(closed?0:1);j++) {
        const [x,y,b]=v[j], [u,w]=v[(j+1)%v.length], dx=u-x, dy=w-y;
        const chord=Math.hypot(dx,dy), target=xform(m,u,w);
        if (b && chord>0 && Math.abs(b)*chord*scaleMax(m)/2>TOL) {
          const f=(1/b-b)/4, cx=x+dx/2-dy*f, cy=y+dy/2+dx*f;
          const r=chord*(1+b*b)/(4*Math.abs(b));
          arc(points,m,cx,cy,r,0,0,r,Math.atan2(y-cy,x-cx),4*Math.atan(b),true);
          points[points.length-1]=target;
        } else append(points,target);
      }
    }
    function spline(points,m,e) {
      const d=val(e,71), knots=values(e,40), xs=values(e,10), ys=values(e,20), weights=values(e,41);
      const n=xs.length;
      check(Number.isInteger(d) && d>=1 && d<=12 && n>d && ys.length===n,'Kontrollpunkte oder Grad ungeeignet');
      check(knots.length===n+d+1 && knots[n]>knots[d] &&
        knots.every((x,j)=>!j || x>=knots[j-1]),'ungültiger Knotenvektor');
      check(!weights.length || (weights.length===n && weights.every(w=>w>0)),'ungültige Gewichte');
      const cp=xs.map((x,j)=>{
        const w=weights[j] ?? 1, p=xform(m,x,ys[j]);
        return [p[0]*w,p[1]*w,w];
      });
      // de Boor in homogeneous coordinates, separately on each nonempty knot span.
      function evaluate(k,t) {
        spend((d+1)*(d+1));
        const a=cp.slice(k-d,k+1).map(p=>p.slice());
        for (let r=1;r<=d;r++) for (let j=d;j>=r;j--) {
          const lo=knots[k-d+j], hi=knots[k+j+1-r], f=(t-lo)/(hi-lo);
          for (let l=0;l<3;l++) a[j][l]=(1-f)*a[j-1][l]+f*a[j][l];
        }
        const [x,y,w]=a[d];
        return [x/w,y/w];
      }
      function refine(k,t0,t1,a,b,depth) {
        const mid=(t0+t1)/2,c=evaluate(k,mid);
        if (segmentDistance(c,a,b)>TOL || segmentDistance(evaluate(k,(t0+mid)/2),a,b)>TOL ||
            segmentDistance(evaluate(k,(t1+mid)/2),a,b)>TOL) {
          check(depth<20,'Spline zu komplex');
          refine(k,t0,mid,a,c,depth+1);
          refine(k,mid,t1,c,b,depth+1);
        } else append(points,b);
      }
      for (let k=d;k<n;k++) {
        const start=knots[k], delta=knots[k+1]-start;
        if (!delta) continue;
        let t=start,a=evaluate(k,t);
        check(!points.length || dist(points[points.length-1],a)<1e-7,'unterbrochener Spline');
        if (!points.length) append(points,a);
        for (let j=1;j<=d;j++) {
          const next=j===d ? knots[k+1] : start+j*delta/d;
          const b=evaluate(k,next);
          if (d===1) append(points,b); else refine(k,t,next,a,b,0);
          a=b; t=next;
        }
      }
      check(points.length>=2,'leerer Spline');
    }

    function draw(e,parent,inherited,ancestors) {
      if (++visited>150000) throw Error('Zu viele DXF-Objekte nach Blockauflösung.');
      const type=e.type, own=get(e,8,'0'), layer=own==='0'?inherited:own;
      if (val(e,67,0)===1 || get(e,410,'Model').toUpperCase()!=='MODEL') {
        warn('Objekte im Papierbereich ausgelassen.'); return;
      }
      if (val(e,60,0)===1 || hidden.has(layer.toUpperCase()) || hidden.has(own.toUpperCase())) {
        warn('Ausgeblendete Objekte ausgelassen.'); return;
      }
      if (!['LINE','ARC','CIRCLE','ELLIPSE','POLYLINE','LWPOLYLINE','SPLINE','INSERT'].includes(type)) {
        const label=/^[A-Z0-9_]{1,32}$/.test(type)?type:'Objekt';
        warn(label+' wird nicht als Schnittkontur importiert.'); return;
      }
      const nz=val(e,230,1);
      check(Math.abs(val(e,210,0))<1e-10 && Math.abs(val(e,220,0))<1e-10 && Math.abs(nz)>1e-10,
        'geneigte Zeichenebene');
      const flags=val(e,70,0);
      const ocs=['CIRCLE','ARC','LWPOLYLINE','INSERT'].includes(type) || (type==='POLYLINE' && !(flags&8));
      const m=ocs && nz<0 ? mul(parent,[-1,0,0,1,0,0]) : parent;
      const points=[];
      let closed=false;
      const z=type==='LWPOLYLINE' ? [val(e,38,0)] : type==='POLYLINE' ?
        [val(e,30,0),...e.vertices.map(v=>val(v,30,0))] :
        type==='LINE' ? [val(e,30,0),val(e,31,0)] : values(e,30);
      if (z.some(h=>Math.abs(h)>1e-10) || Math.abs(val(e,39,0))>1e-10)
        warn('Z-Koordinaten oder Objektdicken vorhanden. Nur die XY-Projektion wird verwendet.');
      if (type==='LINE') {
        append(points,xform(m,val(e,10),val(e,20)));
        append(points,xform(m,val(e,11),val(e,21)));
      } else if (type==='LWPOLYLINE' || type==='POLYLINE') {
        check((e.vertices?.length || 0)>=2,'zu wenige Stützpunkte');
        if (type==='POLYLINE') check(!(flags&(2|4|16|64)),'Netz oder geglättete Polylinie');
        else check(val(e,90,e.vertices.length)===e.vertices.length,'unvollständige Polylinie');
        const v=type==='LWPOLYLINE' ? e.vertices.map(p=>p.map(number)) :
          e.vertices.map(p=>[val(p,10),val(p,20),val(p,42,0)]);
        closed=!!(flags&1);
        poly(points,m,v,closed);
      } else if (type==='CIRCLE' || type==='ARC' || type==='ELLIPSE') {
        const ellipse=type==='ELLIPSE';
        const ux=ellipse?val(e,11):val(e,40), uy=ellipse?val(e,21):0;
        const ratio=ellipse?val(e,40)*(nz<0?-1:1):1;
        if (ellipse) check(Math.abs(val(e,31,0))<1e-10 && val(e,40)>0,'ungültige oder geneigte Ellipse');
        else check(ux>0,'ungültiger Radius');
        const t0=ellipse?val(e,41,0):type==='ARC'?val(e,50)*RAD:0;
        const t1=ellipse?val(e,42,TAU):type==='ARC'?val(e,51)*RAD:TAU;
        check(Math.abs(t1-t0)>1e-12,'Bogen ohne Öffnungswinkel');
        const sweep=(t1-t0)%TAU;
        closed=Math.abs(sweep)<1e-10 || Math.abs(sweep-TAU)<1e-10;
        arc(points,m,val(e,10),val(e,20),ux,uy,-uy*ratio,ux*ratio,t0,closed?TAU:sweep<0?sweep+TAU:sweep);
      } else if (type==='SPLINE') {
        spline(points,m,e);
        closed=!!(flags&3);
        if (closed) {
          check(dist(points[0],points[points.length-1])<=TOL,'offene Enden trotz Schließmarkierung');
          points[points.length-1]=points[0];
        }
      } else if (type==='INSERT') {
        const key=get(e,2,'').toUpperCase(), b=blocks.get(key);
        check(b && b.entities.length,'leerer oder fehlender Block');
        check(ancestors.length<24 && !ancestors.includes(key),'rekursive Blockreferenz');
        const sx=val(e,41,1), sy=val(e,42,1), angle=val(e,50,0)*RAD;
        const co=Math.cos(angle),si=Math.sin(angle), cols=val(e,70,1),rows=val(e,71,1);
        check(sx && sy && Number.isInteger(cols) && Number.isInteger(rows) &&
          cols>0 && rows>0 && cols*rows<=10000,'ungültige Blockanordnung');
        const base=mul(m,[co,si,-si,co,val(e,10),val(e,20)]);
        const bx=val(b.e,10,0), by=val(b.e,20,0), dx=val(e,44,0),dy=val(e,45,0);
        const chain=[...ancestors,key];
        for (let row=0;row<rows;row++) for (let col=0;col<cols;col++) {
          const sub=mul(base,[sx,0,0,sy,dx*col-bx*sx,dy*row-by*sy]);
          for (const entity of b.entities) render(entity,sub,layer,chain);
        }
        return;
      }
      save(points,closed,layer);
    }
    function render(e,m,layer,ancestors) {
      try {
        spend((e.vertices?.length || 0)+(e.tags.get(10)?.length||0)+1);
        draw(e,m,layer,ancestors);
      } catch (error) {
        if (!(error instanceof Invalid)) throw error;
        warn((/^[A-Z0-9_]{1,32}$/.test(e.type)?e.type:'Objekt')+' ausgelassen ('+error.message+').');
      }
    }
    const root=[mm,0,0,-mm,0,0];
    for (const e of knownSection?model:loose) render(e,root,'0',[]);
    if (!paths.length) warn('Keine verwendbaren Konturen im Modellbereich gefunden.');
    const messages=Array.from(warnings,([msg,n])=>n===1?msg:n+' × '+msg);
    if (messages.length>32) messages.splice(31,messages.length-31,'Weitere DXF-Hinweise gekürzt.');
    return {paths,warnings:messages,unit};
  }
  globalThis.readDXF=readDXF;
})();
