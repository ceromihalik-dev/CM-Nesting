"""Integration tests for the browser export functions. Needs node, Python and ezdxf."""
from pathlib import Path
from subprocess import run
from zipfile import ZipFile, ZIP_STORED
import csv
import io
import xml.etree.ElementTree as ET
import ezdxf

ROOT=Path(__file__).resolve().parents[1]
PROGRAM=r"""
const assert=require('node:assert/strict');
require('./export.js');
const E=globalThis.Exports;
const cfg={w:300,h:200.125};
const parts=[{name:'Rahmen; links "groß"',file:'Füße & Mehr.dxf'},
             {name:'  =2+2',file:'\t@DDE.svg'},
             {name:'-A',file:'+B.svg'}];
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const ringA={w:150,h:100,rings:[rect(0,0,150,100),rect(15,10,110,80)]};
const ringB={w:70,h:50,rings:[rect(0,0,70,50),rect(10,10,50,30)]};
const itemC={w:30,h:15,rings:[[[0,0],[30,15],[0,15]]]};
const lists=[[
  {id:0,copy:0,x:10.25,y:18.125,angle:0,s:ringA},
  {id:1,copy:0,x:40.25,y:38.125,angle:90,s:ringB},
  {id:2,copy:0,x:60.25,y:54.125,angle:270,s:itemC}
],[{id:2,copy:1,x:0,y:185.125,angle:0,s:itemC}]];
const entries=[
  {name:'Nesting/Platte-01.dxf',text:E.dxf(lists[0],cfg,parts)},
  {name:'Nesting/Platte-01.svg',text:E.svg(lists[0],cfg,parts)},
  {name:'Nesting/Platte-02.dxf',text:E.dxf(lists[1],cfg,parts)},
  {name:'Nesting/Stückliste.csv',text:E.csv(lists,cfg,parts)},
  {name:'Leer.txt',text:''}
];
assert.equal(E.zip([]).length,22);
assert.throws(()=>E.zip([{name:'../test',text:''}]));
assert.throws(()=>E.zip([entries[0],entries[0]]));
assert.throws(()=>E.svg([{x:NaN,y:1,s:ringA}],cfg,parts));
assert.throws(()=>E.dxf(lists[0],{w:1,h:NaN},parts));
process.stdout.write(E.zip(entries));
"""
def inspect_dxf(raw, layers):
    doc=ezdxf.read(io.StringIO(raw.decode("ascii"),newline=None))
    assert doc.dxfversion=="AC1015" and doc.units==4
    audit=doc.audit()
    assert not audit.errors, [e.message for e in audit.errors]
    assert not audit.fixes, [e.message for e in audit.fixes]
    assert doc.layers.has_entry("INNEN") and doc.layers.has_entry("AUSSEN")
    entities=list(doc.modelspace())
    assert [e.dxf.layer for e in entities]==layers
    assert all(e.dxftype()=="LWPOLYLINE" and e.closed for e in entities)
    return [[(float(x),float(y)) for x,y in e.get_points("xy")] for e in entities]

def check():
    buf=run(["node","-e",PROGRAM],cwd=ROOT,check=True,stdout=-1).stdout
    with ZipFile(io.BytesIO(buf)) as z:
        assert len(z.infolist())==5 and z.testzip() is None
        assert all(i.compress_type==ZIP_STORED and i.flag_bits & 0x800 for i in z.infolist())
        assert z.read("Leer.txt")==b""
        layers=["AUSSEN","INNEN","AUSSEN","INNEN","AUSSEN"]
        rings=inspect_dxf(z.read("Nesting/Platte-01.dxf"),layers)
        assert rings[0]==[(60.25,146),(90.25,131),(60.25,131)]
        assert rings[-1]==[(10.25,182),(160.25,182),(160.25,82),(10.25,82)]
        assert inspect_dxf(z.read("Nesting/Platte-02.dxf"),["AUSSEN"])==[[(0,15),(30,0),(0,0)]]
        svg=ET.fromstring(z.read("Nesting/Platte-01.svg"))
        assert svg.get("width")=="300mm" and svg.get("height")=="200.125mm"
        assert svg.get("viewBox")=="0 0 300 200.125"
        assert len(svg)==5 and [x.get("class") for x in svg]==layers
        for shape,expected in zip(svg,rings):
            assert shape.tag=="{http://www.w3.org/2000/svg}polygon" and len(shape)==0
            points=[tuple(map(float,p.split(','))) for p in shape.get("points").split()]
            assert [(x,200.125-y) for x,y in points]==expected
        table=z.read("Nesting/Stückliste.csv")
        assert table.startswith(b"\xef\xbb\xbf")
        rows=list(csv.reader(io.StringIO(table.decode("utf-8-sig")),delimiter=";"))
        assert len(rows)==5 and all(len(r)==13 for r in rows)
        assert rows[1]==["1","1","1",'Rahmen; links "groß"',"Füße & Mehr.dxf","0","10,25","82","150","100","1","300","200,125"]
        assert rows[2][5]=="90" and rows[4][:3]==["2","3","2"] and rows[4][6:8]==["0","0"]
        for row in rows[2:]:
            assert all(v.startswith("'") for v in row[3:5])
    print("Export OK: DXF R2000, SVG, CSV, UTF-8 ZIP, nested order, dimensions, escaping")

if __name__=="__main__":
    check()
