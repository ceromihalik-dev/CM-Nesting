"""Round-trip editor operations and nested, rotated parts through the built app.

Requires playwright, Chromium (CHROME_BIN) and ezdxf. Run after build.py.
"""
from collections import Counter
import io
import math
import os
from pathlib import Path
import shutil
import xml.etree.ElementTree as ET

import ezdxf
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'win' / 'cm-nesting.html'
CHROME = os.environ.get('CHROME_BIN') or shutil.which('chromium') or shutil.which('google-chrome')
if not CHROME:
    CHROME = str(ROOT / 'win/.tools/chrome-headless-shell-linux64/chrome-headless-shell')


def rect(x,y,w,h):
    return [(x,y),(x+w,y),(x+w,y+h),(x,y+h)]


def circle(cx,cy,r):
    return [(cx+r*math.cos(i*math.pi/24),cy+r*math.sin(i*math.pi/24)) for i in range(48)]


# The layer names deliberately do not identify their manufacturing function.
# In particular, part A contains two different closed shapes on the same layer.
ORIGINS = [(40,30),(450,30)]
OPERATIONS = [
    (0,'AUSSEN',True, rect(0,0,320,200)),
    (0,'INNEN',True, rect(175,45,120,110)),
    (0,'BOHRUNG',True, circle(40,50,8)),
    (0,'TASCHE',True, rect(65,20,50,24)),
    (0,'GRAVUR',True, [(120,65),(130,75),(120,85),(110,75)]),
    (0,'GRAVUR',False, [(40,110),(80,135),(120,120)]),
    (1,'AUSSEN',True, rect(0,0,70,50)),
    (1,'TASCHE',True, rect(20,15,20,10)),
    (1,'GRAVUR',False, [(5,40),(50,39)]),
]
CLASSES = {'AUSSEN':'cut','INNEN':'cut','BOHRUNG':'drill','TASCHE':'pocket','GRAVUR':'engrave'}


def fixture():
    paths=[]
    for part,layer,closed,points in OPERATIONS:
        x,y=ORIGINS[part]
        paths.append({'layer':'Montage','closed':closed,'operation':CLASSES[layer],
                      'group':'Teil '+str(part+1),'points':[[x+u,y+v] for u,v in points]})
    paths.append({'layer':'Hilfslinien','operation':'guide','closed':True,'points':rect(0,0,800,400)})
    return paths


def key(layer,closed,points):
    return layer,closed,tuple((round(x,5),round(y,5)) for x,y in points)


def expected():
    # Independently compute the transforms. The 270° part is entirely inside
    # the 90° part's cut-out. Both must retain their own machining operations.
    return Counter(key(layer,closed,[(50+200-y,40+x) if not part else (125+y,240+70-x) for x,y in points])
                   for part,layer,closed,points in OPERATIONS)


def validate_export(data):
    doc=ezdxf.read(io.StringIO(data['dxf'],newline=None))
    assert doc.units==4
    audit=doc.audit()
    assert not audit.errors,audit.errors
    entities=list(doc.modelspace())
    assert all(e.dxftype()=='LWPOLYLINE' for e in entities)
    dxf=[key(e.dxf.layer,e.closed,[(x,data['h']-y) for x,y in e.get_points('xy')]) for e in entities]
    root=ET.fromstring(data['svg'])
    assert root.attrib['width']==str(data['w'])+'mm'
    assert root.attrib['height']==str(data['h'])+'mm'
    svg=[]
    for el in root:
        kind=el.tag.split('}')[-1]
        assert kind in ('polygon','polyline'),kind
        points=[tuple(map(float,p.split(','))) for p in el.attrib['points'].split()]
        svg.append(key(el.attrib['class'],kind=='polygon',points))
    cam=[key(o['layer'],o['closed'],o['ring']) for o in data['cam']]
    for what,paths in [('DXF',dxf),('SVG',svg),('CAM',cam)]:
        assert Counter(paths)==expected(),(what,'unexpected',Counter(paths)-expected(),'missing',expected()-Counter(paths))
        cut_order=[layer for layer,_,_ in paths if layer not in ('GRAVUR','TASCHE')]
        # A bore is independent of the nested part. A distance-based CAM planner
        # may perform it at any point before the host's final outside cut.
        assert cut_order[-1]=='AUSSEN' and cut_order.index('AUSSEN')<cut_order.index('INNEN'),(what,cut_order)
        assert all(layer in ('GRAVUR','TASCHE') for layer,_,_ in paths[:5])
        # A small part inside the host cut-out must be finished before its support.
        small=next(pts for layer,_,pts in paths if layer=='AUSSEN')
        assert max(x for x,y in small)==175
    assert [o['id'] for o in data['cam'] if o['layer'] in ('AUSSEN','INNEN')]==[1,0,0]
    assert all((len(o['tabs'])>0)==(o['layer']=='AUSSEN') for o in data['cam'])


def test(browser):
    page=browser.new_page(viewport={'width':1366,'height':768})
    page.set_default_navigation_timeout(30000)
    page.set_default_timeout(10000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(APP.as_uri())
    page.evaluate("""paths=>{
      newProject();commitDrawing(-1,paths,"Fräsprobe");openEditor(0)
    }""",fixture())
    page.locator('#ed-commit').click()
    page.locator('#cadEditor').wait_for(state='detached')
    state=page.evaluate("""async()=>{
      if(files[0].warnings.length)throw Error(files[0].warnings.join(' '));
      const raw={stockIds:['base'],missing:[],sheets:[[
        {id:0,copy:0,x:50,y:40,angle:90},{id:1,copy:0,x:125,y:240,angle:270}
      ]]};
      result=decodePlan(raw,parts,cfg);
      const project=projectJSON();
      const before=machining(0);
      newProject();
      await loadProject(new File([project],"Probe.cmnest"));
      if(modal.open)throw Error(modal.textContent);
      const q=current();
      return {warnings:files[0].warnings,edited:files[0].edited,items:files[0].items,
        before,cam:machining(0),dxf:Exports.dxf(q,cfg,parts),svg:Exports.svg(q,cfg,parts),w:cfg.w,h:cfg.h};
    }""")
    assert not errors,errors
    assert not state['warnings'],state['warnings']
    assert state['before']==state['cam']
    assert len(state['edited'])==10
    assert [p['operation'] for p in state['edited']]==[p['operation'] for p in fixture()]
    assert [p.get('group') for p in state['edited']]==[p.get('group') for p in fixture()]
    assert [len(p['rings']) for p in state['items']]==[3,1]
    assert [len(p['operations']) for p in state['items']]==[3,2]
    assert [p['drills'] for p in state['items']]==[[2],[]]
    assert state['items'][1]['area']==3500
    print('Editor commit, project reload, grouping, holes, guides and solid ownership passed.')
    validate_export(state)
    print('ezdxf, SVG and CAM verified against independent 90° / 270° transformations and inner-first order.')

    problems=[]
    for ext in ('dxf','svg'):
        actual=page.evaluate("""async({text,ext})=>{
          newProject();
          await importFiles([new File([text],"Fertigung."+ext)]);
          if(modal.open)throw Error(modal.textContent);
          return {warnings:files[0].warnings,layers:files[0].layers,objects:parts.map(p=>({
            w:p.w,h:p.h,rings:p.rings.length,drills:p.drills.length,
            operations:p.operations.map(o=>o.operation+(o.closed?'*':'')).sort()
          }))};
        }""",{'text':state[ext],'ext':ext})
        objects=[{'w':200,'h':320,'rings':3,'drills':1,'operations':['engrave','engrave*','pocket*']},
                 {'w':50,'h':70,'rings':1,'drills':0,'operations':['engrave','pocket*']}]
        if actual['warnings'] or actual['objects']!=objects or set(actual['layers'])!=set(CLASSES):
            problems.append((ext,actual))
        else:
            print(ext.upper(),'re-import retained all layers, operations, through holes and both solids.')
    assert not errors,errors
    assert not problems,problems
    assert page.evaluate("""()=>{
        const paths=[{points:[[0,0],[40,0],[40,30],[0,30]],closed:true,operation:'cut',layer:'Umriss'},
                     {points:[[50,10],[55,10],[55,15],[50,15]],closed:true,operation:'drill',layer:'Bohrung'}];
        const before=projectJSON();
        try{commitDrawing(-1,paths,'Fehler');return false;}
        catch(e){return e.message.includes('Bohrung')&&before===projectJSON();}
    }""")
    print('PASS orphan drill rejected, previous drawing unchanged.')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
        try:
            test(browser)
        finally:
            browser.close()

