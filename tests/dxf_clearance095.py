from pathlib import Path
from io import StringIO
import os,sys,ezdxf
from ezdxf import path
from playwright.sync_api import sync_playwright
from shapely.geometry import LineString,box
from shapely.ops import unary_union
APP=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
    p.set_default_timeout(16000)
    p.on("pageerror",lambda e: print("ERROR",e,flush=True))
    p.goto(APP.as_uri())
    p.click('#help')
    p.click('#tryZones')
    p.locator('#busy').wait_for(state='hidden',timeout=30000)
    assert not p.is_visible("#modal"),p.inner_text("#modalBody")
    stock,zones,gap=p.evaluate('[{w:cfg.w,h:cfg.h},work.zones,cfg.gap]')
    print(stock,zones,'Gap',gap,flush=True)
    distances={}
    for curves in [True,False]:
        print('Curves enabled',curves)
        p.click('#dxfButton')
        p.select_option('#dxProfile','estlcam')
        if not curves:
            p.uncheck('#dxCurves')
        with p.expect_download() as save:p.click('#modalButtons .primary')
        doc=ezdxf.read(StringIO(save.value.path().read_bytes().decode('ascii'),newline=None))
        assert doc.dxfversion=='AC1009'
        lines=[]
        for e in doc.modelspace():
            assert e.dxf.layer in ['AUSSEN','INNEN']
            v=list(e.flattening(.00001)) if e.dxftype() in ('ARC','CIRCLE') else list(path.make_path(e).flattening(distance=.00005,segments=12))
            lines.append(LineString([(p.x,p.y) for p in v]))
        cut=unary_union(lines)
        print('DXF bounds',cut.bounds)
        assert box(0,0,stock['w'],stock['h']).buffer(.0001).contains(cut)
        for z in zones:
            left=z['x']
            top=stock['h']-z['y']
            d=cut.distance(box(left,top-z['h'],left+z['w'],top))
            print(z['type'],'mm',round(d,5),'minimum separation in R12')
            assert d+.0001>=gap
            if not curves:
                assert abs(distances[z['type']]-d)<=.0201
            else: distances[z['type']]=d
        print('PASS independent DXF keepout check on',len(lines),'cut entities')
    browser.close()
