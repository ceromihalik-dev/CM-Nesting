/*
 * CM Nesting | SVG-Einleser
 * Reine Geometrie, in mm, mit y nach unten. Fremdes SVG bleibt in einem
 * inerten XML-Dokument. Keine Knoten werden in die Anwendung übernommen.
 */
(() => {
  'use strict';
  const UX = { mm: 1, cm: 10, m: 1000, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, q: .25, px: 25.4 / 96 };
  const EPS = 1e-8, TOL = .02, TAU = Math.PI * 2;
  const IDENTITY = [1, 0, 0, 1, 0, 0];
  const NUMBER = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
  const LENGTH = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-zA-Z]*|%)$/;
  const RENDERABLE = new Set(['path','polyline','polygon','rect','circle','ellipse','line']);
  const IGNORE = new Set(['defs','symbol','metadata','desc','title','marker','pattern','lineargradient',
      'radialgradient','clippath','mask','filter','namedview','view','script','font','cursor','style']);
  const attr = (el, name) => el.getAttribute(name);
  const local = el => el.localName.toLowerCase();
  const eq = (a,b) => Math.abs(a[0]-b[0]) <= EPS && Math.abs(a[1]-b[1]) <= EPS;
  const translation = (x,y) => [1,0,0,1,x,y];
  const mul = ([a,b,c,d,e,f],[u,v,w,h,x,y]) =>
    [a*u+c*v, b*u+d*v, a*w+c*h, b*w+d*h, a*x+c*y+e, b*x+d*y+f];
  const point = ([a,b,c,d,e,f],x,y) => [a*x+c*y+e,b*x+d*y+f];
  const mid = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2];
  class Limit extends Error {}
  function fail(msg) { throw new Error(msg); }
  function finite(n) {
    if (!Number.isFinite(n)) fail('ungültiger Zahlenwert');
    return n;
  }

  // Eigener Scanner, damit direkt aufeinanderfolgende Bogen-Flags wie
  // „A10 10 0 0110 20“ und Exponentialschreibweise korrekt gelesen werden.
  class Numbers {
    constructor(s) { this.s = s; this.i = 0; }
    trim() {
      while (this.i < this.s.length && /[\s,]/.test(this.s[this.i])) this.i++;
    }
    more() { this.trim(); return this.i < this.s.length; }
    next() {
      this.trim();
      NUMBER.lastIndex = this.i;
      const r = NUMBER.exec(this.s);
      if (!r) fail('unvollständige Zahlenfolge');
      this.i = NUMBER.lastIndex;
      return finite(Number(r[0]));
    }
    flag() {
      this.trim();
      const f = this.s[this.i++];
      if (f !== '1' && f !== '0') fail('Bogen-Flag muss 0 oder 1 sein');
      return f === '1';
    }
    list(limit) {
      const out = [];
      while (this.more()) {
        if (out.length >= limit) fail('zu viele Parameter');
        out.push(this.next());
      }
      return out;
    }
  }

  function transform(s) {
    if (!s || s.trim() === 'none') return IDENTITY;
    let m = IDENTITY, count = 0;
    const rx = /[\s,]*([a-z]+)\s*\(([^()]*)\)[\s,]*/iy;
    for (let i=0; i<s.length;) {
      rx.lastIndex = i;
      const r = rx.exec(s);
      if (!r || ++count > 128) fail('ungültige Transformation');
      i = rx.lastIndex;
      const p = new Numbers(r[2]).list(6), n = p.length, type = r[1].toLowerCase();
      const [x,y,z] = p, rad = x * Math.PI / 180;
      let t;
      if (type === 'matrix' && n === 6) t = p;
      else if (type === 'translate' && (n === 1 || n === 2)) t = translation(x, y ?? 0);
      else if (type === 'scale' && (n === 1 || n === 2)) t = [x,0,0,y ?? x,0,0];
      else if (type === 'rotate' && (n === 1 || n === 3)) {
        const c = Math.cos(rad), b = Math.sin(rad);
        t = [c,b,-b,c,0,0];
        if (n === 3) t = mul(translation(y,z),mul(t,translation(-y,-z)));
      } else if (type === 'skewx' && n === 1) t = [1,0,Math.tan(rad),1,0,0];
      else if (type === 'skewy' && n === 1) t = [1,Math.tan(rad),0,1,0,0];
      else fail('unbekannte Transformation oder falsche Parameterzahl');
      m = mul(m,t);
    }
    return m.map(finite);
  }

  // Abstand zur endlichen Sehne, damit auch zurücklaufende Béziers
  // mit kollinearen Kontrollpunkten nicht zur Geraden verschwinden.
  function chordDistance(p,a,b) {
    const x = b[0]-a[0], y = b[1]-a[1], den = x*x+y*y;
    const t = den ? Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/den)) : 0;
    return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);
  }
  function bezier(emit,a,b,c,d,depth=0) {
    if (chordDistance(b,a,d) <= TOL && chordDistance(c,a,d) <= TOL) { emit(d); return; }
    if (depth >= 22) fail('Bézierkurve außerhalb des zulässigen Größenbereichs');
    const ab = mid(a,b), bc = mid(b,c), cd = mid(c,d);
    const l = mid(ab,bc), r = mid(bc,cd), half = mid(l,r);
    bezier(emit,a,ab,l,half,depth+1);
    bezier(emit,half,r,cd,d,depth+1);
  }

  // Ellipsen als affine Bilder des Einheitskreises. Die größte Halbachse
  // im Zielsystem begrenzt den Sehnenfehler. X-/Y-Extrema bilden eigene
  // Stützpunkte, damit die Außenmaße auch nach Drehungen erhalten bleiben.
  function arc(emit,m,cx,cy,rx,ry,angle,start,span,last) {
    const co = Math.cos(angle), si = Math.sin(angle), o = point(m,cx,cy);
    const ax = rx*(m[0]*co + m[2]*si), ay = rx*(m[1]*co + m[3]*si);
    const bx = ry*(m[2]*co - m[0]*si), by = ry*(m[3]*co - m[1]*si);
    const r = finite((Math.hypot(ax+by,ay-bx)+Math.hypot(ax-by,ay+bx))/2);
    const step = Math.min(Math.PI/12, 4*Math.asin(Math.sqrt(Math.min(1,TOL/(2*r || 1)))));
    const length = Math.abs(finite(span)), sign = Math.sign(span), stops = [length];
    for (const t of [Math.atan2(bx,ax),Math.atan2(by,ay)]) {
      for (let i=0; i<2; i++) {
        const offset = ((t+i*Math.PI-start)*sign % TAU + TAU) % TAU;
        if (offset > 1e-10 && offset < length-1e-10) stops.push(offset);
      }
    }
    const first = emit.points().length-1;
    let from = 0;
    for (const to of stops.sort((a,b)=>a-b)) {
      const n = Math.ceil((to-from)/step);
      if (n > 350000) throw new Limit('SVG-Bogen ist zu groß. Einheiten prüfen.');
      for (let k=1; k<=n; k++) {
        const t = start + sign*(from + (to-from)*k/n), u = Math.cos(t), v = Math.sin(t);
        emit(last && to === length && k === n ? last : [o[0]+ax*u+bx*v, o[1]+ay*u+by*v]);
      }
      from = to;
    }
    globalThis.Exports?.traceArc?.(emit.points(),first,o,ax,ay,bx,by);
  }
  function endpointArc(emit,m,x,y,rx,ry,deg,big,sweep,X,Y) {
    if (x === X && y === Y) return;
    if (!rx || !ry) { emit(point(m,X,Y)); return; }
    rx = Math.abs(rx); ry = Math.abs(ry);
    const a = (deg%360)*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
    const dx = (x-X)/2, dy = (y-Y)/2, px = c*dx+s*dy, py = c*dy-s*dx;
    let q = finite(Math.hypot(px/rx,py/ry));
    if (q > 1) { rx *= q; ry *= q; q = 1; }
    const coeff = (big === sweep ? -1 : 1)*Math.sqrt(Math.max(0,1-q*q))/q;
    const u = coeff*rx*(py/ry), v = -coeff*ry*(px/rx);
    const start = Math.atan2((py-v)/ry,(px-u)/rx);
    let span = Math.atan2((-py-v)/ry,(-px-u)/rx) - start;
    if (sweep && span < 0) span += TAU;
    if (!sweep && span > 0) span -= TAU;
    arc(emit,m,(x+X)/2+c*u-s*v,(y+Y)/2+s*u+c*v,rx,ry,a,start,span,point(m,X,Y));
  }

  function parsePath(s,m,emit,finish,budget) {
    const scan = new Numbers(s);
    let x = 0, y = 0, sx = 0, sy = 0, cmd = '', previous = '', control;
    let started = false, first = true;
    const p = (X,Y) => point(m,X,Y);
    while (scan.more()) {
      budget();
      if (/[a-zA-Z]/.test(s[scan.i])) cmd = s[scan.i++];
      if (!cmd) fail('Pfadbefehl fehlt');
      const code = cmd.toUpperCase(), relative = code !== cmd;
      const X = () => scan.next() + (relative ? x : 0);
      const Y = () => scan.next() + (relative ? y : 0);
      if (first && code !== 'M') fail('Pfad muss mit M beginnen');
      first = false;
      if (code === 'Z') {
        finish(true);
        started = false; x = sx; y = sy; previous = 'Z'; cmd = '';
        continue;
      }
      if (!started && code !== 'M') { emit(p(x,y)); started = true; }
      let nx = x, ny = y;
      if (code === 'M') {
        finish(false);
        sx = nx = X(); sy = ny = Y(); started = true;
        emit(p(nx,ny)); cmd = relative ? 'l' : 'L';
      } else if (code === 'L' || code === 'H' || code === 'V') {
        if (code !== 'V') nx = X();
        if (code !== 'H') ny = Y();
        emit(p(nx,ny));
      } else if (code === 'C' || code === 'S') {
        const b = code === 'C' ? p(X(),Y()) :
          previous === 'C' || previous === 'S' ? p(2*x-control[0],2*y-control[1]) : p(x,y);
        control = [X(),Y()]; nx = X(); ny = Y();
        bezier(emit,p(x,y),b,p(...control),p(nx,ny));
      } else if (code === 'Q' || code === 'T') {
        control = code === 'Q' ? [X(),Y()] : previous === 'Q' || previous === 'T'
          ? [2*x-control[0],2*y-control[1]] : [x,y];
        nx = X(); ny = Y();
        const a = p(x,y), b = p(...control), d = p(nx,ny);
        const cp = q => [(q[0]+2*b[0])/3,(q[1]+2*b[1])/3];
        bezier(emit,a,cp(a),cp(d),d);
      } else if (code === 'A') {
        const rx = scan.next(), ry = scan.next(), angle = scan.next(), big = scan.flag(), sweep = scan.flag();
        nx = X(); ny = Y();
        endpointArc(emit,m,x,y,rx,ry,angle,big,sweep,nx,ny);
      } else fail('unbekannter Pfadbefehl');
      previous = code; x = nx; y = ny;
    }
    finish(false);
  }

  globalThis.readSVG = function readSVG(text,unitOverride='auto') {
    if (typeof text !== 'string' || !text.trim()) fail('Leere SVG-Datei.');
    if (text.length > 16*1024*1024) fail('SVG zu groß. Bitte auf mehrere Dateien verteilen.');
    if (!['auto','mm','cm','m','in'].includes(unitOverride)) fail('Unbekannte SVG-Einheit.');
    const manual = unitOverride !== 'auto', scale = manual ? UX[unitOverride] : UX.px;
    if (/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(text)) fail('SVG mit eigenen XML-Entitäten wird nicht unterstützt.');
    // Auch bei älteren Exporten mit externer DTD bleibt der Import offline.
    text = text.replace(/<!DOCTYPE\s+svg\b[^>]*>/gi,'').replace(/<\?xml-stylesheet\b[^>]*\?>/gi,'');
    if (/<!DOCTYPE/i.test(text)) fail('Nicht unterstützte SVG-Dokumentdeklaration.');
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), root = doc.documentElement;
    if (local(root) !== 'svg' || doc.getElementsByTagName('parsererror').length)
      fail('Ungültige SVG-Datei. Bitte als eigenständige SVG-Datei exportieren.');
    const all = doc.getElementsByTagName('*');
    if (all.length > 100000) throw new Limit('SVG enthält zu viele Elemente.');
    let nNodes=0, nSteps=0, nPoints=0, nChars=0, nSkipped=0, uses=0;
    let unit = unitOverride;
    const paths = [], notes = new Set(), ids = new Map(), active = new Set();
    function warn(note) { if (notes.size < 12) notes.add(note); }
    function budget() {
      if (++nSteps > 700000) throw new Limit('SVG enthält zu viele Pfadsegmente.');
    }
    for (const el of all) {
      if (el.id && !ids.has(el.id)) ids.set(el.id,el);
      if (local(el) === 'style' && /(?:transform|display|visibility|clip-path|\bd)\s*:|@import\b/i.test(el.textContent))
        warn('CSS-Regeln zu Form, Position oder Sichtbarkeit bleiben unberücksichtigt.');
    }
    function dimension(value,base,fallback) {
      if (value == null || value.trim() === '' || value.trim() === 'auto') return fallback;
      const match = LENGTH.exec(value.trim());
      if (!match) fail('unbekanntes Längenformat');
      const n = finite(Number(match[1])), u = match[2].toLowerCase();
      if (!u || u === 'px') return n;
      if (u === '%') return base == null ? fallback : n*base/100;
      if (!Object.hasOwn(UX,u)) fail('nicht unterstützte Maßeinheit');
      return n*UX[u]/scale;
    }
    function view(el,m,parent,overrides) {
      const top = root === el;
      const raw = attr(el,'viewBox') || attr(el,'viewbox');
      const vb = raw ? new Numbers(raw).list(4) : null;
      if (vb && (vb.length !== 4 || vb[2] <= 0 || vb[3] <= 0)) fail('ungültige SVG-viewBox');
      const aw = overrides?.width ?? attr(el,'width'), ah = overrides?.height ?? attr(el,'height');
      let w = dimension(aw,parent?.[0],null), h = dimension(ah,parent?.[1],null);
      if (!top) {
        m = mul(m,translation(dimension(attr(el,'x'),parent[0],0),dimension(attr(el,'y'),parent[1],0)));
        w ??= parent[0]; h ??= parent[1];
      }
      if (vb && w == null && h != null) w = vb[2]*h/vb[3];
      if (vb && h == null && w != null) h = vb[3]*w/vb[2];
      w ??= vb?.[2] ?? 300; h ??= vb?.[3] ?? 150;
      if (w <= 0 || h <= 0) fail('Breite und Höhe müssen positiv sein');
      if (top && !manual) {
        const u = [aw,ah].map(a=>a?.trim().match(/(mm|cm|m|in|pt|pc|q)$/i)?.[1]?.toLowerCase()).find(Boolean);
        unit = u && vb ? u : 'px';
        if (!u || !vb) warn('SVG ohne eindeutigen Maßstab. Zahlenwerte basieren auf 96 px/Zoll. Maße prüfen und bei Bedarf die Einheit vorgeben.');
      }
      if (top && manual) return [m,vb ? vb.slice(2) : [w,h]];
      if (!vb) return [m,[w,h]];
      let sx = w/vb[2], sy = h/vb[3], dx = 0, dy = 0;
      const aspect = (attr(el,'preserveAspectRatio') || 'xMidYMid meet').trim().replace(/^defer\s+/,'');
      if (!/^none\b/.test(aspect)) {
        const slice = /\bslice\b/.test(aspect);
        sx = sy = slice ? Math.max(sx,sy) : Math.min(sx,sy);
        dx = (w-vb[2]*sx) * (aspect.includes('xMin') ? 0 : aspect.includes('xMax') ? 1 : .5);
        dy = (h-vb[3]*sy) * (aspect.includes('YMin') ? 0 : aspect.includes('YMax') ? 1 : .5);
        if (slice) warn('SVG-Beschnitt ignoriert. Auch Konturen außerhalb der Ansicht wurden übernommen.');
      }
      m = mul(m,[sx,0,0,sy,dx-vb[0]*sx,dy-vb[1]*sy]);
      return [m,[w/sx,h/sy]];
    }

    function shape(el,type,m,viewport,layer) {
      const staging = [];
      let current = [];
      const emit = p => {
        if (++nPoints > 350000) throw new Limit('SVG enthält über 350.000 Konturpunkte. Bitte vereinfachen oder aufteilen.');
        if (!(Math.abs(p[0]) <= 1e8 && Math.abs(p[1]) <= 1e8)) fail('Koordinaten außerhalb des zulässigen Bereichs');
        if (!current.length || !eq(current.at(-1),p)) current.push(p);
      };
      emit.points = () => current;
      const finish = closed => {
        if (current.length > 2 && eq(current[0],current.at(-1))) { current.pop(); closed = true; }
        if (current.length >= (closed ? 3 : 2)) {
          if (paths.length+staging.length >= 50000) throw new Limit('Über 50.000 Pfade. Bitte die Zeichnung aufteilen.');
          const op=({GRAVUR:'engrave',BOHRUNG:'drill',TASCHE:'pocket'})[attr(el,'class')];
          staging.push({points:current,closed,layer:['BOHRUNG','GRAVUR','TASCHE','AUSSEN','INNEN'].includes(attr(el,'class'))?attr(el,'class'):layer,...(typeof op==='string'?{operation:op}:{})});
        }
        else if (current.length > 1) warn('Entartete SVG-Konturen wurden übersprungen.');
        current = [];
      };
      const [w,h] = viewport;
      const X = (name,d=0) => dimension(attr(el,name),w,d);
      const Y = (name,d=0) => dimension(attr(el,name),h,d);
      const to = (x,y) => emit(point(m,x,y));
      if (type === 'path') {
        parsePath(attr(el,'d') || '',m,emit,finish,budget);
      } else if (type === 'line') {
        to(X('x1'),Y('y1')); to(X('x2'),Y('y2')); finish(false);
      } else if (type === 'polygon' || type === 'polyline') {
        const scan = new Numbers(attr(el,'points') || '');
        while (scan.more()) to(scan.next(),scan.next());
        finish(type === 'polygon');
      } else if (type === 'rect') {
        const x = X('x'), y = Y('y'), a = X('width'), b = Y('height');
        if (a <= 0 || b <= 0) fail('fehlende oder ungültige Rechteckgröße');
        let rx = X('rx',null), ry = Y('ry',null);
        rx ??= ry ?? 0; ry ??= rx;
        if (rx < 0 || ry < 0) fail('negativer Eckradius');
        rx = Math.min(rx,a/2); ry = Math.min(ry,b/2);
        if (!rx || !ry) { to(x,y); to(x+a,y); to(x+a,y+b); to(x,y+b); }
        else {
          const quarter = (u,v,k) => arc(emit,m,u,v,rx,ry,0,k*Math.PI/2,Math.PI/2);
          to(x+rx,y); to(x+a-rx,y); quarter(x+a-rx,y+ry,-1);
          to(x+a,y+b-ry); quarter(x+a-rx,y+b-ry,0);
          to(x+rx,y+b); quarter(x+rx,y+b-ry,1);
          to(x,y+ry); quarter(x+rx,y+ry,2);
        }
        finish(true);
      } else {
        const x = X('cx'), y = Y('cy');
        let rx = X('rx',null), ry = Y('ry',null);
        if (type === 'circle') rx = ry = dimension(attr(el,'r'),Math.hypot(w,h)/Math.SQRT2,0);
        rx ??= ry; ry ??= rx;
        if (!(rx > 0 && ry > 0)) fail('fehlender oder ungültiger Radius');
        to(x+rx,y); arc(emit,m,x,y,rx,ry,0,0,TAU); finish(true);
      }
      if (!staging.length) fail('Knoten ohne verwertbare Kontur');
      for (const path of staging) paths.push(path);
    }

    function visit(el,m,viewport,layer,depth,overrides) {
      if (depth > 100 || ++nNodes > 150000) throw new Limit('SVG enthält zu viele verschachtelte Elemente.');
      const type = local(el);
      if (IGNORE.has(type) && !(overrides && type === 'symbol')) return;
      if (el.namespaceURI && el.namespaceURI !== 'http://www.w3.org/2000/svg') return;
      try {
        // Auch mehrfach referenzierte Gruppen und Attribute zählen zum Limit.
        for (const prop of el.attributes) nChars += prop.value.length + 1;
        if (nChars > 33554432) throw new Limit('Zu viele wiederholte SVG-Daten.');
        const style = attr(el,'style') || '';
        if (attr(el,'display') === 'none' || ['hidden','collapse'].includes(attr(el,'visibility')) ||
            /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\b/i.test(style)) return;
        if (/(?:^|;)\s*(?:transform|d)\s*:/i.test(style)) fail('CSS-Transformation oder CSS-Pfad');
        if (el.hasAttribute('clip-path') || el.hasAttribute('mask') || /(?:clip-path|mask)\s*:/i.test(style))
          warn('Masken und Beschnitt ignoriert. Konturen wurden unbeschnitten übernommen.');
        m = mul(m,transform(attr(el,'transform')));
        if (!m.every(Number.isFinite) || !(Math.abs(m[0]*m[3]-m[1]*m[2]) > 1e-20))
          fail('entartete Transformation');
        if (type === 'use') {
          const href = attr(el,'href') || el.getAttributeNS('http://www.w3.org/1999/xlink','href') || attr(el,'xlink:href') || '';
          const ref = href.startsWith('#') && ids.get(href.slice(1));
          if (!ref || active.has(ref)) fail('externe, fehlende oder zyklische Referenz');
          if (++uses > 12000) throw new Limit('SVG enthält zu viele Referenzen.');
          const x = dimension(attr(el,'x'),viewport[0],0), y = dimension(attr(el,'y'),viewport[1],0);
          active.add(ref);
          try {
            visit(ref,mul(m,translation(x,y)),viewport,layer,depth+1,
              {width:attr(el,'width'),height:attr(el,'height')});
          } finally { active.delete(ref); }
        } else if (type === 'svg' || type === 'g' || type === 'a' || type === 'symbol') {
          if (type === 'svg' || type === 'symbol') [m,viewport] = view(el,m,viewport,overrides);
          if (type === 'g') {
            layer = (el.getAttributeNS('http://www.inkscape.org/namespaces/inkscape','label') ||
              attr(el,'inkscape:label') || attr(el,'data-layer') || el.id || layer).slice(0,100);
          }
          for (const child of el.children) visit(child,m,viewport,layer,depth+1);
        } else if (RENDERABLE.has(type)) {
          shape(el,type,m,viewport,layer);
        } else {
          nSkipped++;
          if (type === 'text') warn('Text ignoriert. Für den Zuschnitt zuerst in Pfade umwandeln.');
          else if (type === 'image' || type === 'foreignobject') warn('Bilder und eingebettete Fremdinhalte ignoriert.');
          else warn('Nicht unterstützte SVG-Elemente ignoriert.');
        }
      } catch (e) {
        if (e instanceof Limit || el === root) throw e;
        nSkipped++;
        warn('SVG-Element übersprungen ('+e.message+').');
      }
    }

    visit(root,[scale,0,0,scale,0,0],null,'0',0);
    if (!paths.length) fail('Keine verwertbaren SVG-Konturen. ' + Array.from(notes).slice(-2).join(' '));
    if (nSkipped) notes.add(nSkipped+' SVG-Element(e) nicht importiert. Zeichnung vor dem Zuschnitt prüfen.');
    return {paths,warnings:Array.from(notes),unit};
  };
})();
