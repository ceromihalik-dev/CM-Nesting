"""Offline geometry review and staged editor repairs in the built desktop UI."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
def path(points, closed=True, layer='Fräsen', operation='cut'):
    return dict(points=points, closed=closed, layer=layer, operation=operation)
def rect(x,y,w,h):
    return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]

def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p = browser.new_page(offline=True, viewport={'width':1024, 'height':660}, locale='de-DE')
        p.set_default_timeout(12000)
        failures=[]
        p.on('pageerror',lambda e: failures.append(str(e)))
        p.goto((ROOT/'win/cm-nesting.html').as_uri())
        js=p.evaluate
        assert not js('geometrySummary({partId:0}).warnings.length')
        assert js("geometrySummary({partId:6}).warnings.some(w=>w.includes('Winkel'))")
        def drawing(paths):
            js("""paths=>{newProject();commitDrawing(-1,paths,'Überprüfung <Probe>');}""",paths)
        def review():
            p.click('#geometryCheck')
            expect(p.locator('#modalTitle')).to_have_text('Geometrieprüfung')
            assert js("!cmReadyForUpdate(false)")
            assert p.locator('#geoCanvas').evaluate('el=>el.width>0 && el.height>0')
        def item(key):
            return p.locator('[data-issue][data-kind="'+key+'"]')
        def close_editor():
            expect(p.locator('#cadEditor')).to_have_count(0)
        box=rect(1,1,30,30)
        twin=box[1:]+box[:1]
        drawing([path(box),path(twin[::-1]),path(rect(45,5,20,20))])
        review()
        expect(item('duplicate')).to_have_count(1)
        p.click('#geoZoom')
        expect(p.locator('#geoZoom')).to_have_text('Übersicht')
        original=js('projectJSON()')
        p.click('#geoActions .primary')
        expect(p.locator('#ed-summary')).to_contain_text('2 Pfade')
        p.click('#ed-undo')
        expect(p.locator('#ed-summary')).to_contain_text('3 Pfade')
        p.click('#ed-cancel')
        close_editor()
        assert js('projectJSON()')==original
        review()
        p.click('#geoActions .primary')
        p.click('#ed-commit')
        close_editor()
        assert js('parts.length===2 && files[0].drawingPaths.length===2')
        assert js('geometrySummary().warnings.length')==0
        # A duplicate in a different group, layer or operation is ambiguous.
        drawing([path(box),path(twin,layer='Andere Ebene')])
        review()
        expect(item('duplicate')).to_have_count(1)
        expect(p.locator('#geoActions .primary')).to_have_count(0)
        p.click('#close')
        # An open chain made from individual line entities and a real sub-mm gap.
        chain=[[50,0],[90,0],[90,40],[50,40],[50,.08]]
        drawing([path(box)]+[path([a,b],False) for a,b in zip(chain,chain[1:])])
        review()
        item('open').click()
        expect(p.locator('#geoAdvice')).to_contain_text('0,08 mm')
        p.click('#geoActions .primary')
        expect(p.locator('#ed-summary')).to_contain_text('0 offen')
        p.click('#ed-commit')
        close_editor()
        assert js('parts.length===2 && files[0].open.length===0')
        assert js('geometrySummary().warnings.length')==0
        # Deliberately open engraving, a gap too wide for auto-repair, a
        # self-intersection with zero net area and two overlapping contours.
        drawing([path(box),path([[3,4],[12,7]],False,operation='engrave'),
                 path([[45,10],[60,10],[60,20]],False),
                 path([[80,0],[95,15],[80,15],[95,0]]),
                 path(rect(100,0,20,20)),path(rect(110,9,20,21))])
        review()
        expect(item('open')).to_have_count(1)
        item('open').click()
        expect(p.locator('#geoActions .primary')).to_have_count(0)
        expect(item('overlap')).to_have_count(1)
        item('self').click()
        p.click('#geoActions button')
        expect(p.locator('#ed-summary')).to_contain_text('1 gewählt')
        p.click('#ed-cancel')
        close_editor()
        print('PASS duplicate cleanup, undo/cancel, staged multi-path repair, self-intersection, overlap and engraving')
        drawing([path(rect(1,1,100,60)),path(rect(9,8,2,7)),path(rect(40,6,3,7),operation='pocket')])
        review()
        assert 'Öffnung oder Tasche zu klein · 2' in p.inner_text('#geoList')
        p.click('#close')
        drawing([path(box)])
        js("""()=>{
            cfg.gap=2;cfg.margin=8;parts[0].qty=2;
            work.zones=[{type:'Spannpratze',x:10,y:46,w:30,h:10,height:18}];
            result=decodePlan({sheets:[[{id:0,copy:0,x:10,y:12,angle:0},{id:0,copy:1,x:44,y:12,angle:0}]],missing:[]},parts,cfg);
            setMode('plan');
        }""")
        assert not js('geometrySummary().errors.length')
        assert not js('geometrySummary({partId:0}).warnings.length')
        assert js('geometrySummary({boardIndex:0}).warnings.length')>=2
        review()
        expect(item('distance')).to_have_count(1)
        item('zone').first.click()
        expect(p.locator('#geoAdvice')).to_contain_text('18 mm')
        p.click('#close')
        # Inject invalid positions: the check must reject collisions even
        # independently from the placement engine's normal validation.
        js("result.sheets[0][1].x=37; work.zones[0].y=26")
        errors=js('geometrySummary().errors')
        assert len(errors)>=2 and any('Spannpratze' in e for e in errors),errors
        js("""()=>{
          result.sheets.push([{...result.sheets[0][0],x:150,y:50}]);
          result.stockIds.push('base');
        }""")
        assert js('geometrySummary({boardIndex:0}).errors.length')>=2
        assert js('geometrySummary({boardIndex:1})')==dict(errors=[],warnings=[])
        assert js('geometrySummary({partId:0})')==dict(errors=[],warnings=[])
        p.set_viewport_size(dict(width=395,height=650))
        review()
        assert p.locator('#modalBody').evaluate('el=>el.scrollWidth<=el.clientWidth')
        p.click('#close')
        assert not failures,failures
        print('PASS tool warning, narrow pocket, part and clamp clearance, invalid plan detection, compact layout')
        browser.close()

if __name__=='__main__':
    main()
