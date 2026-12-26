"""Offline shop workflow via Playwright. Build cm-nesting.html first.

Only direct UI actions edit the application. Read-only snapshots allow independent
GEOS checks on the job returned by the worker and restored from disk.
"""
from io import BytesIO
from pathlib import Path
import json
import os
import shutil
import zipfile

import fitz
import openpyxl
from playwright.sync_api import sync_playwright
from shapely import affinity
from shapely.geometry import Polygon, box

from interaction import FRAME, data
ROOT = Path(__file__).resolve().parents[1]
APP = ROOT/'win'/'cm-nesting.html'
CHROME = ROOT.parent/'win'/'.tools'/'chrome-headless-shell-linux64'/'chrome-headless-shell'


def check_layout(payload):
    plan,parts,inventory,cfg=payload
    assert len(plan['sheets'])==len(plan['stockIds'])==2, plan
    assert not plan['missing'] and len(set(plan['stockIds']))==2, plan
    assert sum(len(s) for s in plan['sheets'])==sum(p['qty'] for p in parts)
    want={(i,k) for i,p in enumerate(parts) for k in range(p['qty'])}
    for placements,sid in zip(plan['sheets'],plan['stockIds']):
        stock=next(s for s in inventory if s['id']==sid)
        assert stock['qty']==1
        shapes=[box(z['x'],z['y'],z['x']+z['w'],z['y']+z['h']) for z in stock['zones']]
        assert len(shapes)==1
        for a in placements:
            item=parts[a['id']]
            want.remove((a['id'],a['copy']))
            assert item['mat']==stock['materialId']
            assert a['angle']%(item['step'] or cfg['step'])==0
            q=Polygon(item['rings'][0],item['rings'][1:])
            q=affinity.rotate(q,a['angle'],origin=(0,0))
            q=affinity.translate(q,a['x']-q.bounds[0],a['y']-q.bounds[1])
            x,y,r,b=q.bounds
            assert min(x,y,stock['w']-r,stock['h']-b)>=cfg['margin']-1e-6
            assert all(q.distance(other)>=cfg['gap']-1e-6 for other in shapes)
            shapes.append(q)
    assert not want


def run():
    chrome=os.environ.get('CHROME_BIN') or (str(CHROME) if CHROME.is_file() else shutil.which('chromium'))
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=chrome)
        p=browser.new_page(viewport={'width':1550,'height':1000},locale='de-DE',accept_downloads=True)
        p.context.set_offline(True)
        p.set_default_timeout(15000)
        p.set_default_navigation_timeout(30000)
        js=p.evaluate
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(APP.as_uri())
        def ready():
            p.locator('#busy').wait_for(state='hidden',timeout=30000)
            assert not p.locator('#modal').is_visible(),p.inner_text('#modalBody')
            assert not errors,errors
        def button(name):
            p.locator('#modalButtons').get_by_role('button',name=name,exact=True).click()
        def primary():
            p.click('#modalButtons .primary')
        def snapshot():
            return js('[encodePlan(),parts.map(a=>({rings:a.rings,qty:a.qty,step:a.step,mat:materialFor(a).id})),stockList(),cfg]')
        def zone(width):
            p.click('#addZone')
            p.select_option('#zone0','Spannpratze')
            p.fill('#w0',str(width)); p.fill('#h0',str(width))
        def download(trigger):
            with p.expect_download(timeout=12000) as dl:
                trigger()
            return dl.value.path().read_bytes()
        ready()
        p.click('#new')
        p.select_option('#baseMat','m1')
        p.fill('#w','520'); p.fill('#h','390'); p.fill('#gap','4')
        p.set_input_files('#cad',[data('Lochplatte.step',(ROOT/'demos'/'Lochplatte.step').read_bytes()),
                                  data('Formen.svg',FRAME)])
        ready()
        assert p.locator('.partRow').count()==4,js('parts.map(a=>a.name)')
        assert js('Math.abs(parts[0].depth-18)<.01 && materialFor(parts[0]).thickness===18')
        assert js('materialFor(parts[1]).thickness===6')
        p.click('#materialLibrary')
        assert 'Pappel' in p.inner_text('#modalBody')
        primary()
        p.click('[data-rename="2"]')
        p.fill('#rename','Einlage Ä')
        p.fill('#partQty','4')
        p.select_option('#partRotation','1')
        primary()
        p.click('#stock')
        p.click('[data-stock="-1"]')
        p.fill('#sQty','1'); zone(85)
        primary()
        button('Reststück')
        p.select_option('#sMaterial',js('parts[0].materialId'))
        p.fill('#sW','400'); p.fill('#sH','350'); p.fill('#sPrice','13.95')
        p.fill('#sLocation','Regal B')
        zone(42)
        primary(); primary()
        p.click('#cnc')
        p.check('#gapGuard'); p.check('#showTabs')
        p.fill('#hourly','81.50')
        primary()
        p.click('#optimize')
        p.select_option('#objective','cost')
        p.fill('#seconds','2'); p.fill('#altCount','4')
        primary()
        assert 'Werkzeugabstand' in p.inner_text('#modalTitle')
        primary(); ready()
        assert js('cfg.gap===6 && work.hourly===81.5 && work.showTabs')
        check_layout(snapshot())
        p.click('#compare')
        variants=p.locator('[data-variant]').count()
        assert variants>=2,p.inner_text('#modalBody')
        p.click('[data-variant="1"]')
        check_layout(snapshot())
        print('PASS STEP thickness, stock/prices, mixed materials, zones, 1° rotation, tool guard,',variants,'variants.',flush=True)
        p.click('[data-row="1"] .thumb')
        p.click('#lock')
        assert p.is_disabled('#turn')
        fixed=js('encodePlan().sheets.flat().find(a=>a.locked)')
        assert fixed and fixed['id']==1
        p.click('#run'); ready()
        check_layout(snapshot())
        assert js('encodePlan().sheets.flat().find(a=>a.locked)')==fixed
        p.click('#cnc')
        assert 'Schätzung' in p.inner_text('#modalBody')
        button('Schnittfolge')
        assert 'AUSSEN' in p.inner_text('#modalBody')
        button('Schließen')
        assert js('machining(sheet).some(a=>a.tabs.length>0)')
        saved=download(lambda:p.click('#save'))
        doc=json.loads(saved)
        assert doc['work']['hourly']==81.5 and doc['version']==json.loads((ROOT/'desktop/package.json').read_text())['version']
        assert doc['files'][1]['items'][1]['step']==1
        p.click('#new')
        p.set_input_files('#project',data('Werkstatt.cmnest',saved))
        ready()
        check_layout(snapshot())
        assert js('encodePlan()')==doc['plan']
        assert js('work')==doc['work']
        print('PASS fixation after re-packing, CNC suggestions, exact project round-trip.',flush=True)
        for option in ['a4','a3','bom','labels','xlsx']:
            p.click('#openReports')
            p.check('input[name=cmDoc][value="'+option+'"]')
            contents=download(primary)
            if option=='xlsx':
                book=openpyxl.load_workbook(BytesIO(contents))
                assert book['Positionen'].max_row==8
                assert book['Sperrflächen'].max_row==3
                assert book['Stückliste']['B4'].value=='Einlage Ä'
                assert abs(book['Kalkulation']['B17'].value-js('jobEstimate().total'))<1e-6
                assert book['Bearbeitungsfolge'].max_row>8
            else:
                with fitz.open(stream=contents,filetype='pdf') as pdf:
                    assert len(pdf)==(3 if option in ('a4','a3') else 1)
                    assert 'Einlage Ä' in ''.join(page.get_text() for page in pdf)
        p.click('#export')
        p.check('input[name=ex][value=zip]')
        files=download(primary)
        with zipfile.ZipFile(BytesIO(files)) as archive:
            assert archive.testzip() is None
            assert sum(n.endswith('.dxf') for n in archive.namelist())==2
            assert sum(n.endswith('.svg') for n in archive.namelist())==2
        assert not errors,errors
        print('PASS actual downloads of A4/A3 plans, PDF BOM, QR labels, Excel workbook, CAD ZIP.',flush=True)
        # A stock change outside the app must invalidate stale placements without
        # replacing the last good project, including its material assignments.
        for issue in ('zone','inventory','material'):
            clone=json.loads(saved)
            stock=clone['work']['stocks'][0]
            if issue=='zone':
                stock['zones'][0].update(x=0,y=0,w=stock['w'],h=stock['h'])
            elif issue=='inventory':
                stock['qty']=0
            else:
                stock['materialId']=clone['work']['defaultMat']
            p.set_input_files('#project',data(issue+'.cmnest',json.dumps(clone)))
            p.locator('#modal').wait_for(timeout=30000)
            assert 'nicht geöffnet' in p.inner_text('#modalTitle'),p.inner_text('#modalBody')
            p.click('#close')
            ready()
            assert js('encodePlan()')==doc['plan']
            assert js('work')==doc['work']
        print('PASS 3 invalid saved projects rejected without replacing the open plan.',flush=True)
        browser.close()

if __name__=='__main__':run()
