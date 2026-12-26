/* CM Nesting / offline file export. Coordinates are physical millimetres.
   Neither drawing contains the stock outline or dimension/label geometry. */
(() => {
  'use strict';
  function number(n, places = 8) {
    if (!Number.isFinite(n)) throw Error('Export abgebrochen. Ungültiger Zahlenwert.');
    const text = n.toFixed(places).replace(/\.?0+$/, '');
    return text === '-0' ? '0' : text;
  }

  // In a valid arrangement every parent ring has strictly greater absolute
  // area than each enclosed ring, including pieces placed in other cutouts.
  function contours(sheet) {
    const out = [];
    for (const {x, y, s} of sheet) {
      for(const op of s.operations||[])out.push({x,y,ring:op.points,area:0,layer:op.operation==='pocket'?'TASCHE':'GRAVUR',closed:op.closed});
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
        out.push({x, y, ring, area:Math.abs(twice), layer:s.drills?.includes(i)?'BOHRUNG':i ? 'INNEN' : 'AUSSEN'});
      });
    }
    return out.sort((a,b) => a.area-b.area);
  }

  function dxf(sheet, cfg, parts) {
    const curves = contours(sheet), lines = [];
    const hex = n => n.toString(16).toUpperCase();
    const pair = (...data) => lines.push(data.join('\r\n'));
    const w = number(cfg.w), h = number(cfg.h);
    pair(0,'SECTION',2,'HEADER',
         9,'$ACADVER',1,'AC1015',9,'$DWGCODEPAGE',3,'ANSI_1252',
         9,'$HANDSEED',5,hex(0x100+curves.length),
         9,'$INSBASE',10,0,20,0,30,0,
         9,'$EXTMIN',10,0,20,0,30,0,9,'$EXTMAX',10,w,20,h,30,0,
         9,'$LIMMIN',10,0,20,0,9,'$LIMMAX',10,w,20,h,
         9,'$LUNITS',70,2,9,'$LUPREC',70,6,9,'$INSUNITS',70,4,
         9,'$MEASUREMENT',70,1,0,'ENDSEC');
    pair(0,'SECTION',2,'CLASSES',0,'ENDSEC',0,'SECTION',2,'TABLES');
    const table = (name, id, n) =>
      pair(0,'TABLE',2,name,5,id,330,0,100,'AcDbSymbolTable',70,n);
    table('LTYPE','1',3);
    for (const [id,name] of [['2','ByBlock'],['3','ByLayer'],['4','Continuous']])
      pair(0,'LTYPE',5,id,330,'1',100,'AcDbSymbolTableRecord',100,'AcDbLinetypeTableRecord',
           2,name,70,0,3,name==='Continuous' ? 'Solid line' : '',72,65,73,0,40,0);
    pair(0,'ENDTAB');
    table('LAYER','5',6);
    for (const [id,name,color] of [['6','0',7],['7','INNEN',1],['8','AUSSEN',7],['a','BOHRUNG',4],['b','GRAVUR',5],['c','TASCHE',3]])
      pair(0,'LAYER',5,id,330,'5',100,'AcDbSymbolTableRecord',100,'AcDbLayerTableRecord',
           2,name,70,0,62,color,6,'Continuous',370,-3);
    pair(0,'ENDTAB');
    const spaces = [['10','*Model_Space'],['20','*Paper_Space']];
    table('BLOCK_RECORD','9',2);
    for (const [id,name] of spaces)
      pair(0,'BLOCK_RECORD',5,id,330,'9',100,'AcDbSymbolTableRecord',100,'AcDbBlockTableRecord',2,name);
    pair(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'BLOCKS');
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
    let handle = 0x100;
    for (const {x,y,ring,layer,closed=true} of curves) {
      pair(0,'LWPOLYLINE',5,hex(handle++),330,'10',100,'AcDbEntity',8,layer,
           100,'AcDbPolyline',90,ring.length,70,closed?1:0);
      for (const [u,v] of ring) pair(10,number(x+u),20,number(cfg.h-y-v));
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
    const decimal = n => number(n,6).replace('.',',');
    const rows = [
      'Platte;Teil-Nr.;Exemplar;Bezeichnung;Quelldatei;Drehung im Uhrzeigersinn (°);'+
      'X links (mm);Y unten (mm);Breite (mm);Höhe (mm);Ausschnitte;Plattenbreite (mm);Plattenhöhe (mm)'
    ];
    sheets.forEach((sheet,i) => {
      const cfg=getInfo?getInfo(i):defaults;
      for (const {id,copy,x,y,angle,s} of sheet) {
        const part = parts[id];
        rows.push([i+1, id+1, copy+1, cell(part.name), cell(part.file),
                   decimal(angle ?? s.angle ?? 0), decimal(x), decimal(cfg.h-y-s.h),
                   decimal(s.w), decimal(s.h), s.rings.length-1, decimal(cfg.w), decimal(cfg.h)].join(';'));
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
  globalThis.Exports = Object.freeze({dxf,svg,csv,zip});
})();
