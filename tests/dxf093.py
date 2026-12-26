"""Cross-check DXF export against ezdxf and re-open each file with the real importer."""
import io
import os
from collections import Counter
from math import isclose
from pathlib import Path

import ezdxf
from playwright.sync_api import sync_playwright
from shapely.geometry import LineString, Polygon

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'win' / 'cm-nesting.html'


def drawing(text, version):
    doc = ezdxf.read(io.StringIO(text, newline=None))
    assert doc.dxfversion == ('AC1009' if version == 'R12' else 'AC1015')
    assert doc.units == 4
    audit = doc.audit()
    assert not audit.errors and not audit.fixes, audit.errors + audit.fixes
    if version == 'R12':
        assert 'LWPOLYLINE' not in text and 'AcDb' not in text
    return doc


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        page = browser.new_page(offline=True, locale='de-DE')
        page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(APP.as_uri())
        # The demo combines real DXF and SVG sources. Check both versions after
        # custom layer assignment and make sure plate/text do not turn into cuts.
        for version in ('R12', 'R2000'):
            result = page.evaluate("""version=>{
              const layers=structuredClone(Exports.layerDefaults);
              layers.INNEN.name='Inside'; layers.INNEN.color=31;
              layers.TEXT.name='Labels';layers.PLATTE.name='Stock';
              const a=Exports.makeDxf([{sheet:current(),w:cfg.w,h:cfg.h}],parts,
                {version,outline:true,numbers:true,names:true,layers});
              const f=makeFile({name:'Test.dxf',text:a.text});
              return {text:a.text,warnings:a.warnings.concat(f.warnings),items:f.items.length,
                cuts:f.items.reduce((n,p)=>n+p.rings.length,0),open:f.open.length,
                engravings:f.items.map(p=>p.operations.length),entities:a.entities.length};
            }""", version)
            assert result['warnings'] == [] and result['open'] == 0
            assert result['items'] == 14 and result['cuts'] == 88 and all(result['engravings'])
            doc = drawing(result['text'], version)
            entities = list(doc.modelspace())
            names = Counter(e.dxf.layer for e in entities)
            kinds = Counter(e.dxftype() for e in entities)
            assert kinds['CIRCLE'] == 76 and kinds['ARC'] == 38, kinds
            assert len(entities) == result['entities']
            assert names['STOCK' if version == 'R12' else 'Stock'] == 1
            assert names['LABELS' if version == 'R12' else 'Labels'] == sum(result['engravings'])
            assert doc.layers.get('Inside').color == 31

        # A D-shaped source with an exact circular bore, a closed pocket and
        # an open engraved line. The second plate has a different height.
        fixture = [0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC',
                   0, 'SECTION', 2, 'ENTITIES',
                   0, 'ARC', 10, 60, 20, 40, 40, 40, 50, 270, 51, 90,
                   0, 'LINE', 10, 60, 20, 80, 11, 0, 21, 80,
                   0, 'LINE', 10, 0, 20, 80, 11, 0, 21, 0,
                   0, 'LINE', 10, 0, 20, 0, 11, 60, 21, 0,
                   0, 'CIRCLE', 8, 'BOHRUNG', 10, 15, 20, 35, 40, 7,
                   0, 'CIRCLE', 8, 'TASCHE', 10, 38, 20, 42, 40, 8,
                   0, 'LINE', 8, 'GRAVUR', 10, 5, 20, 4, 11, 90, 21, 36, 0, 'ENDSEC', 0, 'EOF']
        page.evaluate("""text=>{
          const p=makeFile({name:'D.dxf',text}).items[0];
          p.name='ÖL-12';
          window.generate=o=>{
            const boards=[0,90].map((angle,index)=>({w:180,h:index?120:150,index,
              sheet:[{id:0,copy:index,angle,x:8,y:10,s:G.shape(p,angle,true)}]}));
            return Exports.makeDxf(boards,[p],{spacing:27,...o});
          };
        }""", '\n'.join(map(str, fixture)) + '\n')
        for origin, (dx, dy) in {'bl': (0, 0), 'br': (-387, 0), 'tl': (0, -150),
                                 'tr': (-387, -150), 'center': (-193.5, -75)}.items():
            data = page.evaluate('origin=>generate({origin,outline:true})', origin)
            doc = drawing(data['text'], 'R2000')
            assert data['bounds'] == dict(minX=dx, minY=dy, maxX=dx + 387, maxY=dy + 150)
            circles = list(doc.modelspace().query('CIRCLE[layer=="BOHRUNG"]'))
            assert len(circles) == 2 and all(abs(e.dxf.radius - 7) < 1e-8 for e in circles)
            # Original bore center: x=15 and 45 down from the top. After a
            # 90-degree rotation that becomes 35 across and 15 down.
            for c, (x, y) in zip(circles, [(23, 95), (250, 95)]):
                assert c.dxf.center.isclose((x + dx, y + dy, 0), abs_tol=1e-6), c.dxf.center
            arcs = list(doc.modelspace().query('ARC'))
            assert len(arcs) == 2
            for arc, angle in zip(arcs, [270, 180]):
                assert isclose(arc.dxf.radius, 40)
                assert abs((arc.dxf.start_angle - angle + 180) % 360 - 180) < 1e-7
                assert isclose((arc.dxf.end_angle - arc.dxf.start_angle) % 360, 180)
            assert len(doc.modelspace().query('LINE[layer=="GRAVUR"]')) == 2
            assert len(doc.modelspace().query('CIRCLE[layer=="TASCHE"]')) == 2

        flat = page.evaluate("""()=>generate({curves:false,layers:{BOHRUNG:{enabled:false}}})""")
        assert all(e['type'] not in ['CIRCLE', 'ARC'] and e['key'] != 'BOHRUNG' for e in flat['entities'])
        assert page.evaluate('()=>generate({names:true,labelHeight:900}).warnings.length') == 1

        # No guessing: a 32-sided shape and a nonuniformly scaled circle stay
        # polylines. A pair of bulge semicircles must become one true circle.
        classify = page.evaluate("""()=>{
          function classify(p){
            return Exports.makeDxf([{w:p.w,h:p.h,sheet:[{id:0,x:0,y:0,s:G.shape(p,0)}]}],[p]).entities[0].type;
          }
          const polygon=Array.from({length:32},(_,i)=>[50+40*Math.cos(i*Math.PI/16),50+40*Math.sin(i*Math.PI/16)]);
          const source=el=>makeFile({name:'p.svg',text:'<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">'+el+'</svg>'}).items[0];
          const bulge=makeFile({name:'b.dxf',text:[0,'SECTION',2,'ENTITIES',0,'LWPOLYLINE',90,2,70,1,
            10,0,20,0,42,1,10,20,20,0,42,1,0,'ENDSEC',0,'EOF'].join('\\n')}).items[0];
          const user=editedFile({name:'e.svg',edited:[{points:polygon,closed:true,layer:'Teil',circle:true}]}).items[0];
          return [classify(source('<polygon points="'+polygon.join(' ')+'"/>')),
            classify(source('<circle cx="40" cy="50" r="15" transform="scale(1.2,1)"/>')),
            classify(source('<circle cx="40" cy="50" r="15"/>')),classify(bulge),classify(user)];
        }""")
        assert classify == ['LWPOLYLINE', 'LWPOLYLINE', 'CIRCLE', 'CIRCLE', 'CIRCLE'], classify

        # Confirm actual stroke placement inside a ring and around a pocket.
        labels = page.evaluate("""()=>{
          const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
          const s={w:170,h:70,rings:[rect(0,0,170,70),rect(10,18,150,34)],
            operations:[{points:rect(1,1,165,14),closed:true,operation:'pocket'}]};
          return Exports.makeDxf([{w:170,h:70,sheet:[{x:0,y:0,s,id:0}]}],[{name:'ÖL-12 ÄÖÜ'}],
            {names:true,numbers:true,labelHeight:6}).entities.filter(e=>e.key==='TEXT');
        }""")
        inside = Polygon([(0, 0), (170, 0), (170, 70), (0, 70)],
                         [[(10, 18), (160, 18), (160, 52), (10, 52)], [(1, 55), (166, 55), (166, 69), (1, 69)]])
        assert labels
        for e in labels:
            assert inside.contains(LineString(e['points'] + e['points'][:int(e['closed'])]))
        invalid = page.evaluate("""()=>[
          {layers:{AUSSEN:{name:'bad\\n0'}}},{layers:{AUSSEN:{name:'Innen'}}},
          {layers:{AUSSEN:{color:256}}},{origin:'wrong'},{spacing:-2},
          {version:'R12',layers:{TEXT:{name:'x'.repeat(32)}}}
        ].map(o=>{try{generate(o);return false;}catch{return true;}})""")
        assert all(invalid) and not errors, errors

        # A non-geometric editor operation must preserve the actual source
        # arcs even after the edited paths have gone through project JSON.
        page.set_input_files('#cad', dict(name='D.dxf', mimeType='application/dxf',
                                          buffer=('\n'.join(map(str, fixture)) + '\n').encode()))
        page.locator('#busy').wait_for(state='hidden')
        page.click('#editor')
        page.click('#ed-tab-1')
        page.click('[data-ed-layer="0"]')
        page.click('#ed-tab-1')
        page.fill('#ed-layer', 'NeueEbene')
        page.click('#ed-assign')
        page.click('#ed-commit')
        with page.expect_download() as save:
            page.click('#save')
        project = save.value.path().read_bytes()
        page.click('#new')
        page.set_input_files('#project', dict(name='D.cmnest', mimeType='application/octet-stream',
                                              buffer=project))
        page.locator('#busy').wait_for(state='hidden')
        assert page.evaluate('parts[0].layer') == 'NeueEbene'
        edited = page.evaluate("""()=>{
          const s=G.shape(parts[0],0);
          return Exports.makeDxf([{w:s.w,h:s.h,sheet:[{id:0,s,x:0,y:0}]}],parts).text;
        }""")
        restored = drawing(edited, 'R2000')
        assert len(restored.modelspace().query('CIRCLE')) == 2
        assert len(restored.modelspace().query('ARC')) == 1
        assert not errors, errors
        print('PASS DXF R12/R2000 audit, true circles and arcs, roles, rotation, five origins, '
              'multiple boards, real engraving strokes, constrained labels and input validation')
        browser.close()


if __name__ == '__main__':
    main()
