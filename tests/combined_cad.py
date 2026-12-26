"""Black-box mixed CAD workflow in the packed offline HTML.

Requires Chromium (CHROME_BIN), Python Playwright, Shapely and ezdxf.
Only clicks, file chooser, form inputs and downloads interact with the app.
No JavaScript injection or state changes through developer interfaces.
"""
from pathlib import Path
from io import BytesIO, StringIO
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import base64
import csv
import json
import os
import sys
import ezdxf
from playwright.sync_api import sync_playwright
from shapely.geometry import Polygon, box

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'win' / 'cm-nesting.html'
# (source drawing, outer dimensions, inner dimensions) in mm. The upright
# STEP insert is 82 x 18 mm in XY but must project to an 82 x 48 mm blank.
PARTS = [
    ('Rahmen.dwg', (360,240), [(270,150)]+[(12,12)]*4),
    ('Griff.dwg', (240,120), [(130,36)]+[(10,10)]*4),
    ('Lochplatte.step', (320,190), [(198,102)]+[(10,10)]*4),
    ('Einlagen.stp', (82,48), [(8,8)]*2),
    ('Einlagen.stp', (68,68), [(14,14)]),
    ('Zubehoer.svg', (264,264), [(176,176)]+[(12,12)]*4),
    ('Zubehoer.svg', (104,104), [(32,32)]),
    ('Zubehoer.svg', (135,130), [(6*2,6*2)]*3),
    ('Zubehoer.svg', (98,98), [(18,18)]),
]
SOURCES = {name:(ROOT/'demos'/name).read_bytes() for name,_,_ in PARTS}
W,H,MARGIN,GAP = 1200,800,15,7
EPS = 0.12  # mm, bounds of an approximated circle need not touch each extremum


def file(name,payload):
    return {'name':name,'mimeType':'application/octet-stream','buffer':payload}


def dims(shape):
    l,b,r,t=shape.bounds
    return tuple(sorted((r-l,t-b),reverse=True))


def close(a,b,epsilon=EPS):
    return len(a)==len(b) and all(abs(x-y)<=epsilon for x,y in zip(a,b))


def project(contents):
    data=json.loads(contents)
    assert data['format']=='CM-Nesting-3' and len(data['files'])==len(SOURCES)
    for entry,(name,original) in zip(data['files'],SOURCES.items()):
        assert entry['name']==name
        if name.endswith('.svg'):
            assert entry['text'].encode()==original
        else:
            assert base64.b64decode(entry['binary'],validate=True)==original
        assert len(entry['items'])==sum(part[0]==name for part in PARTS)
    assert len(data['plan']['sheets'])==1 and not data['plan']['missing']
    positions=data['plan']['sheets'][0]
    assert sorted((p['id'],p['copy']) for p in positions)==[(i,0) for i in range(len(PARTS))]
    assert [data['cfg'][k] for k in ('w','h','margin','gap')]==[W,H,MARGIN,GAP]
    return data


def verify_zip(blob,saved):
    with ZipFile(BytesIO(blob)) as z:
        assert not z.testzip() and len(z.namelist())==3
        content={Path(n).suffix:z.read(n) for n in z.namelist()}
    doc=ezdxf.read(StringIO(content['.dxf'].decode('ascii'),newline=None))
    audit=doc.audit()
    assert not audit.errors and not audit.fixes and doc.units==ezdxf.units.MM
    entities=list(doc.modelspace())
    assert len(entities)==sum(len(holes)+1 for _,_,holes in PARTS)==37
    svg=ET.fromstring(content['.svg'])
    assert svg.get('width')==str(W)+'mm' and svg.get('height')==str(H)+'mm'
    assert len(svg)==len(entities)
    # Verify both vector representations independently. Match every corner,
    # including the different DXF and SVG vertical axis conventions.
    outer=[]; inner=[]
    for e,poly in zip(entities,svg):
        assert e.dxftype()=='LWPOLYLINE' and e.closed
        assert e.dxf.layer in ('AUSSEN','INNEN') and poly.get('class')==e.dxf.layer
        xy=list(e.get_points('xy'))
        points=[tuple(map(float,p.split(','))) for p in poly.get('points').split()]
        assert len(points)==len(xy)
        assert all(close((x,H-y),p,1e-6) for (x,y),p in zip(xy,points))
        polygon=Polygon(xy)
        assert polygon.is_valid and polygon.area>0
        (outer if e.dxf.layer=='AUSSEN' else inner).append(polygon)
    assert len(outer)==len(PARTS)
    # Assign every hole to the smallest enclosing outer boundary. A cutout
    # can contain a separate workpiece with through holes of its own.
    holes=[[] for _ in outer]
    for hole in inner:
        parent=min((i for i,a in enumerate(outer) if a.contains(hole)),key=lambda i:outer[i].area)
        holes[parent].append(hole)
    usable=box(MARGIN,MARGIN,W-MARGIN,H-MARGIN).buffer(1e-6)
    material=[]; expected=list(PARTS); by_source=[]
    for shape,slots in zip(outer,holes):
        w,h=dims(shape)
        match=next((x for x in expected if close(x[1],(w,h))),None)
        assert match,(w,h,expected)
        expected.remove(match)
        measured=sorted([dims(s) for s in slots],reverse=True)
        desired=sorted(match[2],reverse=True)
        assert len(measured)==len(desired) and all(close(a,b) for a,b in zip(measured,desired)),(match[0],measured,desired)
        part=Polygon(shape.exterior.coords,[s.exterior.coords for s in slots])
        assert part.is_valid and usable.covers(part)
        assert all(part.distance(q)>=GAP-1e-6 for q in material)
        material.append(part)
        by_source.append((match[0],shape.bounds,len(slots)))
    placed_inside=sum(any(hole.contains(a) for hole in inner) for a in outer)
    assert not expected and placed_inside>=1
    # Cross-check the CSV and the persisted plan against the actual DXF.
    table=list(csv.reader(StringIO(content['.csv'].decode('utf-8-sig')),delimiter=';'))
    assert len(table)==len(outer)+1
    for row in table[1:]:
        assert row[0]=='1'
        _,x,y,width,height=map(lambda s:float(s.replace(',','.')),row[5:10])
        source=row[4]; bounds=(x,y,x+width,y+height)
        idx=next((i for i,(name,bb,n) in enumerate(by_source) if source==name
                  and close(bounds,bb,1e-5) and n==int(row[10])),None)
        assert idx is not None, (row,by_source)
        by_source.pop(idx)
        placement=next(p for p in saved['plan']['sheets'][0] if p['id']==int(row[1])-1)
        assert close((placement['x'],placement['y'],placement['angle']),(x,H-y-height,float(row[5])),1e-5)
    assert not by_source
    return placed_inside,content


def run(app):
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        context=browser.new_context(viewport={'width':1540,'height':980},locale='de-DE',
                                    accept_downloads=True,offline=True)
        errors=[];network=[]
        context.on('request',lambda r:network.append(r.url) if not r.url.startswith(('blob:','data:','file:')) else None)
        page=context.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(12000)
        page.goto(app.as_uri())
        def ready(allow_alert=False):
            page.locator('#busy').wait_for(state='hidden',timeout=70000)
            if not allow_alert:
                assert not page.locator('#modal').is_visible(),page.inner_text('#modalBody')
        def choose(button,files,alert=False):
            with page.expect_file_chooser() as picker:page.click(button)
            picker.value.set_files(files)
            ready(alert)
        def download(button):
            with page.expect_download() as dl:page.click(button)
            return dl.value.path().read_bytes()
        def export():
            page.click('#export')
            page.locator('input[name=ex][value=zip]').check()
            return download('#modalButtons .primary')
        ready()
        choose('#import',[file(n,b) for n,b in SOURCES.items()])
        assert page.locator('#files [data-row]').count()==9,page.inner_text('#files')
        assert page.locator('#sourceFile option').count()==5
        for key,val in [('w',W),('h',H),('margin',MARGIN),('gap',GAP)]:
            page.fill('#'+key,str(val))
        page.click('#run')
        ready()
        assert page.locator('#stage [data-piece]').count()==9,page.inner_text('#stats')
        saved=download('#save')
        original=project(saved)
        inside,exported=verify_zip(export(),original)
        print('PASS: 5 original files including 2 DWGs, STEP, STP and SVG; 9 parts, '
              '37 closed boundaries,',inside,'nested. Verified units, cutouts, bounds, gap, CSV, SVG, DXF and coordinates.')
        page.click('#new')
        assert page.locator('#files [data-row]').count()==0
        choose('#load',file('mixed.cmnest',saved))
        assert page.locator('#stage [data-piece]').count()==9
        reopened=project(download('#save'))
        assert reopened==original
        assert verify_zip(export(),reopened)[1]==exported
        print('PASS: saved and reopened project, matching raw sources, coordinates and all three exported files.')
        # These malformed inputs have plausible signatures but truncated bodies.
        choose('#import',[file('Kaputt.dwg',b'AC1032'+bytes(120)),
                          file('Kaputt.step',b'ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n')],True)
        page.locator('#modal').wait_for()
        alert=page.inner_text('#modalBody')
        assert 'Kaputt.dwg' in alert and 'Kaputt.step' in alert,alert
        page.click('#close')
        assert project(download('#save'))==original
        assert not network and not errors,(network,errors)
        print('PASS: both malformed inputs rejected, current plan unchanged, offline with no remote requests.')
        browser.close()


if __name__=='__main__':
    run(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else APP)
