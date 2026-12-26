'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
require('../dxf.js');
function section(name, ...tags) {
  return [0,'SECTION',2,name,...tags,0,'ENDSEC'];
}
function drawing(tags,unit=4,...before) {
  return [...(unit===null ? [] : section('HEADER',9,'$INSUNITS',70,unit)),
    ...before.flat(),...section('ENTITIES',...tags),0,'EOF',''].join('\r\n');
}
function near(a,b,epsilon=1e-8) {
  assert.ok(Math.abs(a-b)<epsilon, String(a)+' differs from '+b);
}
function at(p,x,y){ near(p[0],x); near(p[1],y); }
const square=[0,'LWPOLYLINE',8,'CUT',90,4,70,1,10,0,20,0,10,10,20,0,10,10,20,5,10,0,20,5];
const line=[0,'LINE',10,1,20,2,11,3,21,4];

test('Units and XY convention',()=>{
  let result=readDXF('\uFEFF'+drawing(square));
  assert.equal(result.unit,'mm');
  assert.equal(result.warnings.length,0);
  assert.equal(result.paths.length,1);
  assert.deepEqual(result.paths[0],{closed:true,layer:'CUT',points:[[0,0],[10,0],[10,-5],[0,-5]]});
  for (const [input,expected,factor] of [[1,'in',25.4],[5,'cm',10],[6,'m',1000],[4,'mm',1]]) {
    result=readDXF(drawing(line,input));
    assert.equal(result.unit,expected);
    at(result.paths[0].points[0],factor,-2*factor);
    assert.equal(result.paths[0].closed,false);
    result=readDXF(drawing(line,1),expected);
    at(result.paths[0].points[1],3*factor,-4*factor);
  }
  for(const unknown of [null,0]) {
    const d=drawing(line,unknown);
    assert.match(readDXF(d).warnings[0],/ohne Einheit/);
    assert.equal(readDXF(d,'mm').warnings.length,0);
  }
});

test('Circle approximation, endpoints of wraparound arc, ellipse',()=>{
  const {paths,warnings}=readDXF(drawing([0,'CIRCLE',10,5,20,0,40,120,
    0,'ARC',10,0,20,0,40,4,50,270,51,90,
    0,'ELLIPSE',10,0,20,0,11,10,21,0,40,0.5,41,0,42,2*Math.PI]));
  assert.equal(warnings.length,0);
  assert.equal(paths.length,3);
  assert.deepEqual(paths.map(p=>p.closed),[true,false,true]);
  const [circle,arc,ellipse]=paths.map(p=>p.points);
  near(Math.max(...circle.map(p=>p[0])),125);
  near(Math.min(...ellipse.map(p=>p[1])),-5);
  for(let i=0;i<circle.length;i++){
    const [x,y]=circle[i], [u,v]=circle[(i+1)%circle.length];
    assert.ok(120-Math.hypot((x+u)/2-5,(y+v)/2)<=0.02000001);
  }
  at(arc[0],0,4); at(arc.at(-1),0,-4);
  assert.ok(arc.every(p=>p[0]>=-1e-9));
});

test('Bulges on interior and closing segments, reversed normal, old POLYLINE',()=>{
  const tags=[0,'LWPOLYLINE',90,2,70,1,10,0,20,0,42,1,10,10,20,0,42,1,
    0,'POLYLINE',66,1,70,0,0,'VERTEX',10,0,20,0,
    0,'VERTEX',10,10,20,0,42,-1,0,'VERTEX',10,20,20,0,0,'SEQEND',
    0,'LWPOLYLINE',90,3,70,1,10,0,20,0,10,10,20,0,10,7,20,2,230,-1];
  const {paths,warnings}=readDXF(drawing(tags));
  assert.equal(warnings.length,0);
  const a=paths[0],b=paths[1],c=paths[2];
  assert.ok(a.closed && !b.closed && c.closed);
  assert.ok(a.points.length>20);
  for (const p of a.points) near(Math.hypot(p[0]-5,p[1]),5);
  at(b.points[1],10,0);at(b.points.at(-1),20,0);
  assert.ok(Math.min(...b.points.map(p=>p[1]))<-4.97);
  at(c.points[2],-7,-2);
});

test('Multi-insert and nested transformed block, layer inheritance',()=>{
  const blocks=section('BLOCKS',0,'BLOCK',2,'basic',10,1,20,2,...line,0,'ENDBLK',
    0,'BLOCK',2,'GROUP',10,0,20,0,
    0,'INSERT',2,'BASIC',10,0,20,0,41,2,42,3,50,90,0,'ENDBLK');
  const {paths,warnings}=readDXF(drawing([0,'INSERT',2,'group',8,'FRÄSEN',10,10,20,10,70,2,71,2,44,50,45,20],4,blocks));
  assert.equal(warnings.length,0);
  assert.equal(paths.length,4);
  assert.ok(paths.every(p=>p.layer==='FRÄSEN'));
  at(paths[0].points[0],10,-10);
  at(paths[0].points[1],4,-14);
  at(paths[3].points[1],54,-34);
});

test('Rational quadratic spline and nonplanar warning',()=>{
  const spline=[0,'SPLINE',70,4,71,2,72,6,73,3,
    40,0,40,0,40,0,40,1,40,1,40,1,41,1,41,Math.SQRT1_2,41,1,
    10,10,20,0,30,1,10,10,20,10,30,1,10,0,20,10,30,1];
  const {paths,warnings}=readDXF(drawing(spline));
  assert.equal(paths.length,1);
  assert.match(warnings[0],/XY-Projektion/);
  const a=paths[0].points;
  at(a[0],10,0); at(a.at(-1),0,-10);
  assert.ok(a.length>8);
  for (const p of a) near(Math.hypot(...p),10);
});

test('Skipped text, invisible and paper entities, unsupported geometry, no injection',()=>{
  const layers=section('TABLES',0,'LAYER',2,'OFF',62,-7,0,'LAYER',2,'FROZEN',70,1);
  const {paths,warnings}=readDXF(drawing([...square,...line,67,1,...line,60,1,...line,8,'off',
    ...line,8,'Frozen',...line,410,'Layout1',...line,210,1,230,0,
    0,'TEXT',1,'<script>var z=4;',0,'<img onerror=alert()>',0,'LINE',10,0],4,layers));
  assert.equal(paths.length,1);
  assert.ok(warnings.length>=4);
  assert.ok(!warnings.join('').includes('<'));
});

test('Malformed and cyclic inputs fail visibly and safely',()=>{
  assert.throws(()=>readDXF('AutoCAD Binary DXF\0'),/Binärdatei/);
  assert.throws(()=>readDXF('foo\nbar'),/Ungültiges/);
  assert.throws(()=>readDXF(drawing(square,120)),/Einheit/);
  const cycle=section('BLOCKS',0,'BLOCK',2,'A',0,'INSERT',2,'A',10,0,20,0,0,'ENDBLK');
  const {paths,warnings}=readDXF(drawing([0,'INSERT',2,'A',10,0,20,0, ...line],4,cycle));
  assert.equal(paths.length,1);
  assert.match(warnings[0],/rekursive/);
  assert.match(readDXF(drawing([0,'LWPOLYLINE',90,2,10,0,20,0,10,1])).warnings[0],/Zahlenwert/);
});
