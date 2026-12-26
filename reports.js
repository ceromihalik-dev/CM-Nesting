/* CM Nesting 0.9 | Offline workshop documents. All options use one job snapshot. */
const CMReports=(()=>{
  'use strict';
  const mm=72/25.4, num=(n,d=2)=>Number(n).toLocaleString('de-DE',{maximumFractionDigits:d}),
    euro=n=>Number(n).toLocaleString('de-DE',{style:'currency',currency:'EUR'}),
    nr=i=>String(i+1).padStart(2,'0'), addr=a=>(a.filler?'F':'')+nr(a.id)+'.'+(a.copy+1),
    extraInfo=n=>n?' (davon '+n+(n===1?' Füllteil)':' Füllteile)'):'',
    size=(p,d=2)=>num(p.w,d)+' × '+num(p.h,d),
    round=n=>Number(n.toFixed(5));
  function snapshot(withOperations=false){
    if(!result?.sheets?.some(s=>s.length))throw Error('Bitte zuerst die Werkstücke anordnen.');
    const project=$('title').value.trim()||'Projekt',date=new Date().toLocaleDateString('de-DE');
    const estimate=jobEstimate(),index=new Map(),placed=[],missed=result.missing||[];
    function entry(id){
      if(!index.has(id)){
        const p=parts[id],m=materialFor(p);
        const area=p.area??Math.abs(G.signed(p.rings[0]))-p.rings.slice(1).reduce((a,r)=>a+Math.abs(G.signed(r)),0);
        index.set(id,{id,name:p.name,file:p.file||'',w:p.w,h:p.h,area,material:m.name,thickness:m.thickness,
          count:0,extra:0,missing:0,boards:new Set()});
      }
      return index.get(id);
    }
    const pages=result.sheets.map((list,i)=>{
      const s=sheetInfo(i),cost=estimate.sheets[i];
      let net=0;
      const items=list.map(a=>{
        const p=entry(a.id);
        if(a.filler)p.extra++;else p.count++;
        p.boards.add(i);net+=p.area;
        const row={...a,p,page:i,angle:a.angle??a.s.angle};
        placed.push(row);
        return row;
      });
      const extras=new Set(items.filter(a=>a.filler).map(a=>a.id+'.'+a.copy));
      const operations=withOperations?machining(i):[];
      for(const op of operations)if(extras.has(op.id+'.'+op.copy))op.filler=true;
      return {...s,items,cost,net,operations,extra:extras.size};
    });
    for(const a of missed)entry(a.id).missing++;
    const rows=[...index.values()].sort((a,b)=>a.id-b.id);
    const extra=pages.reduce((n,page)=>n+page.extra,0);
    return {project,date,pages,rows,estimate,placed,missed,extra,margin:cfg.margin,gap:cfg.gap};
  }
  // OOXML inline strings keep user-supplied names as data, including a leading "=".
  const xml=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  function xlsx(job){
    const {pages,project,estimate:e,rows,placed,missed}=job;
    const sheets=[],tint=new Map();
    const highlight=(data,col)=>tint.set(data.at(-1),col);
    function add(name,width,headers,styles=[]){
      const data=[headers];
      sheets.push({name,width,data,styles});
      return data;
    }
    const totals=add('Kalkulation',[33,34,19],['Kennzahl','Wert','Einheit']);
    const cut=pages.reduce((a,p)=>a+p.cost.cut,0),trip=pages.reduce((a,p)=>a+p.cost.travel,0);
    const net=pages.reduce((a,p)=>a+p.net,0),area=pages.reduce((a,p)=>a+p.w*p.h,0);
    totals.push(['Projekt',project],['Datum',job.date],['Platten',pages.length,'Stück'],
      ['Platziert',placed.length,'Stück'],['Nicht platziert',missed.length,'Stück'],
      ['Plattenfläche',area/1e6,'m²'],['Teilefläche netto',net/1e6,'m²'],
      ['Auslastung',100*net/area,'%'],['Rand',job.margin,'mm'],['Abstand',job.gap,'mm'],
      ['Schnittlänge',cut/1000,'m'],['Leerweg',trip/1000,'m'],['Bearbeitungszeit',e.minutes,'min'],
      ['Materialkosten',e.materialCost,'EUR'],['Maschinenkosten',e.machineCost,'EUR'],
      ['Gesamtkosten',e.total,'EUR'],['Zeit und Kosten','Schätzung für platzierte Teile'],
      ['Koordinaten','Ursprung links unten'],['Position','Linke untere Ecke des Hüllrechtecks'],
      ['Winkel','Im Uhrzeigersinn'],['Bearbeitungsfolge','Vorschlag für die CAM-Prüfung'] );
    if(job.extra){
      totals.push(['Auftrag gesamt',placed.length-job.extra+missed.length,'Stück'],
        ['Auftrag platziert',placed.length-job.extra,'Stück'],['Füllteile zusätzlich',job.extra,'Stück']);
      highlight(totals);
    }
    const bill=add('Stückliste',[10,34,33,23,14,16,16,18,12,job.extra?22:13,12,31,...(job.extra?[17,21]:[])],
      ['Pos.','Bezeichnung','Datei','Material','Dicke (mm)','Breite (mm)','Höhe (mm)','Netto (m²/Stk.)','Soll',
        job.extra?'Auftrag platziert':'Platziert','Fehlt','Platten',...(job.extra?['Füllteile','Gesamt platziert']:[])]);
    for(const r of rows){
      bill.push([nr(r.id),r.name,r.file,r.material,r.thickness,r.w,r.h,r.area/1e6,
        r.count+r.missing,r.count,r.missing,[...r.boards].map(i=>i+1).join(', '),...(job.extra?[r.extra,r.count+r.extra]:[])]);
      if(r.extra)highlight(bill,12);
    }
    const boards=add('Platten',[11,29,18,22,14,14,14,10,19,17,17,17,20,19],
      ['Platte','Material','Typ','Lagerort','Dicke (mm)','Breite (mm)','Höhe (mm)','Teile','Auslastung (%)',
       'Schnitt (m)','Leerweg (m)','Dauer (min)','Plattenpreis (EUR)','Sperrflächen']);
    const locations=add('Positionen',[11,13,31,16,16,14,17,17,14,21],
      ['Platte','Pos.Kopie','Werkstück','X (mm)','Y (mm)','Winkel (°)','Breite (mm)','Höhe (mm)','Fixiert','Ausschnitte']);
    const ops=add('Bearbeitungsfolge',[10,11,13,22,15,16,16,16,13],
      ['Platte','Schritt','Pos.Kopie','Ebene','Geschlossen','Start X (mm)','Start Y (mm)','Länge (mm)','Haltestege']);
    const areas=add('Sperrflächen',[11,25,15,15,16,16,25,15,15,20,22,25,25,60],
      ['Platte','Typ','X (mm)','Y (mm)','Breite (mm)','Länge (mm)','Überstand Z (mm)','Form','Winkel (°)','Zugabe (mm)',
       'Abstand gesamt (mm)','Hüllbreite (mm)','Hüllhöhe (mm)','Polygonecken (X/Y in mm, ab links unten)']);
    if(job.extra)for(const {data,width} of sheets){
      if(data===boards){width.push(22);data[0].push('Davon Füllteile');}
      if(data===locations||data===ops){width.push(16);data[0].push('Art');}
    }
    pages.forEach((s,i)=>{
      const {minutes,cut,travel,price}=s.cost;
      boards.push([i+1,s.material,s.kind,s.location,s.thickness,s.w,s.h,s.items.length,100*s.net/(s.w*s.h),
        cut/1000,travel/1000,minutes,price??s.price,(s.zones||[]).length,...(job.extra?[s.extra]:[])]);
      if(s.extra)highlight(boards,14);
      for(const a of s.items){
        locations.push([i+1,addr(a),a.p.name,round(a.x),round(s.h-a.y-a.s.h),
          a.angle,round(a.s.w),round(a.s.h),a.locked?'Ja':'Nein',a.s.rings.length-1,...(job.extra?[a.filler?'Füllteil':'Auftrag']:[])]);
        if(a.filler)highlight(locations);
      }
      for(const z of s.zones||[]){
        const ring=G.zoneRing(z),bounds=G.box(ring);
        const form=({rect:'Rechteck',polygon:'Polygon',circle:'Kreis',ellipse:'Ellipse'})[z.shape||'rect'];
        const corners=z.shape==='polygon'?ring.map(([x,y])=>num(x,4)+'/'+num(s.h-y,4)).join(' · '):'';
        areas.push([i+1,z.type||'Sperrfläche',round(bounds.l),round(s.h-bounds.b),z.w,z.h,z.height??0,
          form,z.angle??0,z.clearance??0,round(job.gap+(z.clearance??0)),round(bounds.w),round(bounds.h),corners]);
      }
      s.operations.forEach((o,j)=>{
        const r=o.ring;
        if(!r?.length)return;
        let length=0;
        for(let k=o.closed?0:1;k<r.length;k++){
          const a=r[k],b=r.at(k-1);
          length+=Math.hypot(a[0]-b[0],a[1]-b[1]);
        }
        ops.push([i+1,j+1,addr(o),o.layer,o.closed?'Ja':'Nein',round(r[0][0]),round(s.h-r[0][1]),round(length),o.tabs?.length||0,
          ...(job.extra?[o.filler?'Füllteil':'Auftrag']:[])]);
        if(o.filler)highlight(ops);
      });
    });
    const files=[],main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      pkg='http://schemas.openxmlformats.org/package/2006/relationships',
      type='application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const addXML=(name,text)=>files.push({name,text:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+text});
    const ids=fn=>sheets.map((s,i)=>fn(i+1,s)).join('');
    addXML('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/>'+
      '<Override PartName="/xl/styles.xml" ContentType="'+type+'styles+xml"/>'+
      ids(i=>'<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="'+type+'worksheet+xml"/>')+'</Types>');
    addXML('_rels/.rels','<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    addXML('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+
      ids((i,s)=>'<sheet name="'+xml(s.name)+'" sheetId="'+i+'" r:id="rId'+i+'"/>')+'</sheets></workbook>');
    addXML('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+pkg+'">'+
      ids(i=>'<Relationship Id="rId'+i+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+i+'.xml"/>')+
      '<Relationship Id="rIdStyles" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>');
    addXML('xl/styles.xml','<styleSheet xmlns="'+main+'">'+
      '<fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'+
      '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
      '<fill><patternFill patternType="solid"><fgColor rgb="FF146D66"/><bgColor indexed="64"/></patternFill></fill>'+
      '<fill><patternFill patternType="solid"><fgColor rgb="FF26DCC3"/><bgColor indexed="64"/></patternFill></fill></fills>'+
      '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
      '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'+
      '<xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'+
      '<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/></cellXfs>'+
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    sheets.forEach(({width,data},i)=>{
      const col=j=>String.fromCharCode(65+j);
      const ref='A1:'+col(width.length-1)+data.length;
      const rowXML=data.map((values,row)=>{
        const cells=values.map((v,j)=>{
          const a=col(j)+(row+1),isNumber=typeof v==='number';
          if(isNumber&&!Number.isFinite(v))throw Error('Ungültiger Zahlenwert in der Kalkulation.');
          const marked=tint.has(values)&&(tint.get(values)===undefined||tint.get(values)===j);
          const style=!row?1:marked?3:i===0&&j===1&&row>=13&&row<=16?2:0;
          const cell='<c r="'+a+'" s="'+style+'"';
          return isNumber?cell+'><v>'+v+'</v></c>':
            cell+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
        }).join('');
        return '<row r="'+(row+1)+'" ht="'+(row?17:24)+'" customHeight="1">'+cells+'</row>';
      }).join('');
      const cols=width.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('');
      addXML('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+main+'"><dimension ref="'+ref+'"/>'+
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
        '<cols>'+cols+'</cols><sheetData>'+rowXML+'</sheetData>'+(i?'<autoFilter ref="'+ref+'"/>':'')+
        '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>');
    });
    return Exports.zip(files);
  }
  // Interior anchor for the part number, avoiding holes and narrow material.
  function anchor(s){
    const tryPoint=(x,y)=>{
      if(!G.contains(s.rings,x,y))return null;
      let d2=Infinity;
      for(const ring of s.rings){
        let a=ring.at(-1);
        for(const b of ring){
          d2=Math.min(d2,G.pointSeg(x,y,a[0],a[1],b[0],b[1]));
          a=b;
        }
      }
      return {x,y,d:Math.sqrt(d2)};
    };
    let best=tryPoint(s.w/2,s.h/2);
    if(best&&best.d>=.22*Math.min(s.w,s.h))return best;
    const steps=s.rings[0].length>3000?4:8;
    for(let i=0;i<steps;i++)for(let j=0;j<steps;j++){
      const c=tryPoint((i+.5)*s.w/steps,(j+.5)*s.h/steps);
      if(c&&(!best||c.d>best.d))best=c;
    }
    return best;
  }
  async function pdf(job,kind='a4'){
    const P=PDFLib,doc=await P.PDFDocument.create();
    const regular=await doc.embedFont(P.StandardFonts.Helvetica),bold=await doc.embedFont(P.StandardFonts.HelveticaBold);
    doc.setTitle(job.project+' | '+(kind==='labels'?'Etiketten':kind==='bom'?'Stückliste':'Schnittplan'));
    doc.setAuthor('CM Nesting');
    const glyphs=new Set(regular.getCharacterSet());
    const display=t=>Array.from(String(t??'').normalize('NFC').replace(/[\x00-\x1F]/g,' '),
      c=>glyphs.has(c.codePointAt(0))?c:'?').join('');
    const rgb=h=>P.rgb(...h.match(/../g).map(s=>parseInt(s,16)/255));
    const ink=rgb('182D36'),soft=rgb('49626D'),mint=rgb('047365'),pale=rgb('E7F5F1'),paper=rgb('FAF7ED'),
          line=rgb('BBCBCF'),red=rgb('AE3D2B'),lightRed=rgb('FFE2DB'),white=rgb('FFFFFF'),turquoise=rgb('26DCC3');
    const colors=['B8DED9','BFD8F0','F4D6A9','D7CFEE','F1C6BF','D2E5B9','C7D1EA','F0D8EA'].map(rgb);
    const cache=new WeakMap();
    let page,w,h;
    const rowWarning=job.missed.length?'Teilplan  ·  '+job.missed.length+' nicht platziert':'';
    const newPage=(width,height)=>{w=width*mm;h=height*mm;page=doc.addPage([w,h]);};
    const box=(x,y,b,d,color,border,bw=.5)=>{
      if(!(b>0&&d>0))return;
      page.drawRectangle({x,y:h-y-d,width:b,height:d,color,borderColor:border,borderWidth:border?bw:0});
    };
    function text(t,x,y,size=9,font=regular,color=ink,width=Infinity,align='left'){
      let s=display(t);
      const measure=v=>font.widthOfTextAtSize(v,size);
      if(measure(s)>width){
        let lo=0,hi=s.length;
        while(lo<hi){
          const n=Math.ceil((lo+hi)/2);
          if(measure(s.slice(0,n)+'…')>width)hi=n-1;else lo=n;
        }
        s=s.slice(0,lo)+'…';
      }
      if(align==='right')x-=measure(s);else if(align==='center')x-=measure(s)/2;
      page.drawText(s,{x,y:h-y-size*.76,size,font,color});
    }
    const pad=30;
    function header(section,title,info){
      newPage(...(kind==='a3'?[420,297]:[297,210]));
      box(pad,24,11,11,mint);
      box(pad+4,28,7,7,white);
      text('CM NESTING',pad+18,26,10,bold,mint);
      text(section,pad+116,26,10,bold,soft,200);
      if(rowWarning)text(rowWarning,w-pad-115,26,10,bold,red,220,'right');
      text(job.date,w-pad,26,10,regular,soft,98,'right');
      text(title,pad,49,21,bold,ink,w-2*pad-238);
      text(job.project,w-pad,54,13,bold,mint,224,'right');
      text(info,pad,80,10,regular,soft,w-2*pad);
      box(pad,100,w-2*pad,.65,line);
    }
    function footer(s){
      box(pad,h-42,w-2*pad,.6,line);
      text(s,pad,h-32,8.5,regular,soft,w-2*pad-95);
      text('Seite '+doc.getPageCount(),w-pad,h-32,8.5,bold,soft,85,'right');
    }
    // Raw numeric PDF path operands keep memory bounded for finely sampled CAD
    // curves. No text from imported drawings is ever inserted in this stream.
    function path(stream){page.pushOperators(P.PDFOperator.of(stream));}
    const q=n=>Number(n.toFixed(4));
    function plan(s,i){
      const ratio=s.net/(s.w*s.h);
      const heading=(s.material||'Material')+'  ·  '+size(s)+' × '+num(s.thickness)+' mm';
      const properties=[s.kind,s.location,s.items.length+(s.items.length===1?' Teil':' Teile')+extraInfo(s.extra),num(100*ratio,1)+' % genutzt',
        'Rand '+num(job.margin)+' mm','Abstand '+num(job.gap)+' mm'].filter(Boolean).join('   /   ');
      header('PLATTE '+nr(i)+' VON '+job.pages.length,heading,properties);
      const availableW=w-2*pad-40,availableH=h-234;
      const scale=Math.min(availableW/s.w,availableH/s.h);
      const dw=s.w*scale,dh=s.h*scale,x0=(w-dw)/2,y0=133+(availableH-dh)/2;
      box(x0,y0,dw,dh,paper,soft,.9);
      const qx=x=>q(x0+x*scale),qy=y=>q(h-y0-y*scale);
      for(const z of s.zones||[]){
        const ring=G.zoneRing(z),b=G.box(ring),cx=b.l+b.w/2,cy=b.t+b.h/2;
        const defect=['Ast','Fehlstelle'].includes(z.type);
        page.pushOperators(P.pushGraphicsState(),P.setFillingColor(defect?lightRed:rgb('FFDE62')),
          P.setStrokingColor(defect?red:ink),P.setLineWidth(.6),P.setLineJoin(P.LineJoinStyle.Round));
        path(ring.map(([x,y],j)=>qx(x)+' '+qy(y)+(j?' l':' m')).join('\n')+' h B*');
        page.pushOperators(P.popGraphicsState());
        if(b.w*scale>12&&b.h*scale>12&&G.inside([cx,cy],ring)){
          const height=b.w*scale>40?'Z '+num(z.height||0,2):'×';
          text(height,x0+cx*scale,y0+cy*scale-4,height==='×'?11:8,bold,defect?red:ink,b.w*scale,'center');
        }
      }
      if(job.margin>0){
        const m=job.margin*scale;
        page.pushOperators(P.pushGraphicsState(),P.setStrokingColor(line),P.setLineWidth(.5));
        path('[3 2] 0 d '+[q(x0+m),q(h-y0-dh+m),q(dw-2*m),q(dh-2*m)].join(' ')+' re S');
        page.pushOperators(P.popGraphicsState());
      }
      for(const a of s.items){
        page.pushOperators(P.pushGraphicsState(),P.setFillingColor(a.filler?turquoise:colors[a.id%colors.length]),
          P.setStrokingColor(ink),P.setLineWidth(.55),P.setLineJoin(P.LineJoinStyle.Round));
        const op=[];
        for(const ring of a.s.rings){
          let first=true;
          for(const [x,y] of ring){
            op.push(qx(a.x+x)+' '+qy(a.y+y)+(first?' m':' l'));first=false;
          }
          op.push('h');
        }
        op.push('B*');path(op.join('\n'));
        page.pushOperators(P.popGraphicsState());
        if(!cache.has(a.s))cache.set(a.s,anchor(a.s));
        const center=cache.get(a.s);
        if(!center)continue;
        const id=(a.filler?'F':'')+nr(a.id),fs=Math.min(13,center.d*scale*1.65/Math.hypot(.56*id.length,1));
        if(fs>=5)text(id,x0+(a.x+center.x)*scale,y0+(a.y+center.y)*scale-fs*.4,fs,bold,ink,Infinity,'center');
      }
      for(const o of s.operations){
        if(!o.closed&&o.ring?.length){
          page.pushOperators(P.pushGraphicsState(),P.setStrokingColor(mint),P.setLineWidth(.9));
          path(o.ring.map(([x,y],k)=>qx(x)+' '+qy(y)+(k?' l':' m')).join('\n')+' S');
          page.pushOperators(P.popGraphicsState());
        }
        for(const [x,y] of o.tabs||[]){
          page.drawCircle({x:qx(x),y:qy(y),size:1.55,color:white,borderColor:mint,borderWidth:.8});
        }
      }
      text(num(s.w)+' mm',w/2,y0-17,9,bold,soft,Infinity,'center');
      page.drawText(num(s.h)+' mm',{x:x0-9,y:h-y0-dh/2-bold.widthOfTextAtSize(num(s.h)+' mm',9)/2,
          size:9,font:bold,color:soft,rotate:P.degrees(90)});
      const stats=[['Schnitt',num(s.cost.cut/1000)+' m'],['Leerweg',num(s.cost.travel/1000)+' m'],
        ['Zeit ca.',num(s.cost.minutes,1)+' min'],['Plattenpreis',euro(s.cost.price??s.price)]];
      const unit=(w-2*pad)/4;
      for(const [j,[k,v]] of stats.entries()){
        const x=pad+unit*j;
        box(x,h-78,unit-3,26,pale);
        text(k,x+9,h-69,9,regular,soft);
        text(v,x+unit-12,h-70,10,bold,mint,unit-87,'right');
      }
      footer(s.extra?'Maße in mm. Türkis (F) = Füllteile. Gelb = Spannmittel. Rot = Materialfehler. Grüne Punkte = Haltestege. Zahlen = Stückliste. Keine Schablone.':
        'Maße in mm. Gelb = Spannmittel. Rot = Materialfehler. Grüne Punkte = Haltestege. Zahlen = Stückliste. Übersicht zur Kontrolle, keine Schablone.');
    }
    function bill(){
      let offset=0;
      const e=job.estimate;
      do{
        header('STÜCKLISTE','Werkstücke und Material',
          [job.pages.length+(job.pages.length===1?' Platte':' Platten'),job.placed.length+' platziert'+extraInfo(job.extra),
            job.missed.length+(job.missed.length===1?' fehlt':' fehlen'),
            'Zeit ca. '+num(e.minutes,1)+' min','Kosten ca. '+euro(e.total)].join('   /   '));
        const heads=['Pos.','Bezeichnung','Material','Dicke (mm)','B × H (mm)','Soll',job.extra?'Auftrag':'Belegt','Fehlt',
          ...(job.extra?['Füllteile','Gesamt']:[]),'Platten'];
        const fractions=job.extra?[.05,.178,.137,.085,.12,.055,.075,.055,.073,.065,.107]:[.06,.22,.17,.095,.15,.06,.065,.06,.12];
        const tw=w-2*pad;
        function fields(values,y,isHead){
          let x=pad;
          for(let index=0;index<heads.length;index++){
            const wide=tw*fractions[index],right=index>=3&&index<heads.length-1;
            const extra=job.extra&&index===8&&!isHead&&values[index]>0;
            if(extra)box(x,y,wide,20,turquoise);
            const bad=index===7&&values[index]>0;
            text(values[index],right?x+wide-6:x+6,y+6,isHead?8.7:9,
              isHead||!index||bad||extra?bold:regular,isHead?white:bad?red:ink,wide-12,right?'right':'left');
            x+=wide;
          }
        }
        box(pad,113,tw,21,mint);fields(heads,113,true);
        let y=134;
        while(y+20<=h-92&&offset<job.rows.length){
          const a=job.rows[offset];
          if(!(offset%2))box(pad,y,tw,20,rgb('F2F6F6'));
          fields([nr(a.id),a.name,a.material,num(a.thickness),size(a),a.count+a.missing,a.count,
            a.missing,...(job.extra?[a.extra,a.count+a.extra]:[]),[...a.boards].map(i=>i+1).join(', ')||'–'],y,false);
          offset++;y+=20;
        }
        if(offset===job.rows.length){
          box(pad,h-78,w-2*pad,26,pale);
          text('Kalkulation für platzierte Teile',pad+9,h-69,9,bold,mint);
          text('Material  '+euro(e.materialCost)+'      Maschinenzeit  '+euro(e.machineCost)+'      Gesamt ca.  '+euro(e.total),
            w-pad-9,h-69,9.5,bold,ink,w-2*pad-180,'right');
        }
        footer(job.extra?'Auftrag = platzierte Sollteile. Füllteile (F) sind zusätzlich. Gesamt = Auftrag + Füllteile. Maße vor der Drehung, Kosten geschätzt.':
          'B und H vor der Drehung. Zeiten und Kosten sind Schätzwerte. Vollständige Bezeichnungen und Positionen stehen in der Excel-Datei.');
      }while(offset<job.rows.length);
    }
    function qr(textData,x,y,side){
      const qr=qrcode(0,'M'),old=qrcode.stringToBytes;
      try{
        qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];
        qr.addData(textData,'Byte');qr.make();
      }finally{qrcode.stringToBytes=old;}
      const n=qr.getModuleCount(),u=side/(n+8),op=[];
      for(let j=0;j<n;j++)for(let k=0;k<n;){
        if(!qr.isDark(j,k)){k++;continue;}
        const start=k++;
        while(k<n&&qr.isDark(j,k))k++;
        op.push([q(x+(start+4)*u),q(h-y-(j+5)*u),q((k-start)*u),q(u)].join(' ')+' re');
      }
      path('q 0 g\n'+op.join('\n')+'\nf Q');
    }
    function label(a,i){
      if(i%14===0){
        newPage(210,297);
        text('CM NESTING   /   ETIKETTEN',10*mm,5.5*mm,8,bold,mint);
        if(rowWarning)text(rowWarning,w/2,5.5*mm,8,bold,red,195,'center');
        text('Bogen '+doc.getPageCount(),w-10*mm,5.5*mm,8,bold,soft,100,'right');
        text('A4   /   94 × 37 mm   /   100 % Druckgröße',w/2,h-7*mm,8,regular,soft,300,'center');
      }
      const col=i%2,row=Math.floor(i%14/2),p=a.p;
      const x=(10+col*96)*mm,y=(13+row*39)*mm;
      box(x,y,94*mm,37*mm,white,line,.45);
      const trim=s=>Array.from(String(s)).slice(0,27).join('');
      const payload=['CM Nesting',trim(job.project),'Platte '+(a.page+1),'Pos. '+addr(a),
        trim(p.name),trim(p.material),size(p)+' x '+num(p.thickness)+' mm',...(a.filler?['Füllteil']:[])].join('\n');
      qr(payload,x+mm,y+2.5*mm,32*mm);
      const left=x+34*mm,wide=57*mm;
      text(job.project,left,y+10,8,regular,soft,wide);
      text(p.name,left,y+25,12,bold,ink,wide);
      if(a.filler)box(left-3,y+40,wide+6,16,turquoise);
      text((a.filler?'Füllteil ':'Pos. ')+addr(a)+'   /   Platte '+(a.page+1),left,y+44,a.filler?9.5:10,bold,a.filler?ink:mint,wide);
      text(p.material+' · '+num(p.thickness)+' mm',left,y+62,9,regular,ink,wide);
      text(size(p)+' mm  ·  '+num(a.angle)+'°',left,y+79,9,bold,ink,wide);
    }
    if(kind==='labels')job.placed.forEach(label);
    else{
      if(kind!=='bom')job.pages.forEach(plan);
      bill();
    }
    return doc.save();
  }
  return {snapshot,xlsx,pdf};
})();
function openReports(){
  if(!result?.sheets?.some(s=>s.length)){toast('Bitte zuerst die Werkstücke anordnen.');return;}
  const choices=[
    ['a4','Schnittplan und Stückliste · PDF A4','Querformat mit einer Seite je Platte und einer gemeinsamen Stückliste.','Platten-A4'],
    ['a3','Schnittplan und Stückliste · PDF A3',' Größere Darstellung für die Werkstatt.','Platten-A3'],
    ['bom','Stückliste · PDF A4','Material, Maße, Sollmenge und fehlende Teile.','Stueckliste'],
    ['labels','QR-Etiketten · PDF A4','14 Etiketten pro Bogen, je 94 × 37 mm. Mit 100 % Druckgröße ausgeben.','Etiketten'],
    ['dxf','DXF · Schnittplan und Einzelteile','R12, R2000 und Estlcam mit Ebenen, Nullpunkt und Vorschau.','DXF'],
    ['xlsx','Kalkulation und Stückliste · Excel','Kosten, Zeiten, Platten, Positionen, Bearbeitungsfolge und Sperrflächen.','Kalkulation']
  ];
  const lost=result.missing?.length||0;
  const note=lost?'<p class="caution"><strong>'+lost+' Werkstücke sind nicht platziert.</strong> Etiketten und Kalkulation beziehen sich nur auf platzierte Teile.</p>':'';
  dialog('Werkstattunterlagen',note+choices.map(([id,n,t],i)=>
    '<label class="choice"><input type="radio" name="cmDoc" value="'+id+'" '+(i===0?'checked':'')+'><span><strong>'+n+'</strong><small>'+t+'</small></span></label>').join('')+
    '<p class="muted">Zeiten und Kosten sind Schätzwerte. Maßstab und Bearbeitungsfolge im CAM prüfen. PDF-Pläne dienen zur Übersicht.</p>',
    [['Abbrechen'],['Datei erstellen',async()=>{
      try{
        const id=document.querySelector('input[name=cmDoc]:checked').value;
        if(id==='dxf')return openDxfPanel();
        const filename=baseName()+'-'+choices.find(a=>a[0]===id)[3];
        const job=CMReports.snapshot(['a4','a3','xlsx'].includes(id));
        if(id==='xlsx')download(filename+'.xlsx',CMReports.xlsx(job),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        else download(filename+'.pdf',await CMReports.pdf(job,id),'application/pdf');
      }catch(e){dialog('Ausgabe fehlgeschlagen','<p>'+esc(e.message||e)+'</p>',[['Schließen']]);}
    },'primary']]);
}
if(typeof module!=='undefined')module.exports={CMReports,openReports};
