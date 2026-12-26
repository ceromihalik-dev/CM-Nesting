"""Offline catalog persistence, interchange and placement in a new project."""
from pathlib import Path
import json
import os
import sys
from playwright.sync_api import sync_playwright,expect

APP=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
        p.set_default_timeout(12000)
        err=[]
        p.on('pageerror',lambda e:err.append(str(e)))
        p.goto(APP.as_uri())
        js=p.evaluate
        def ready():
            p.locator('#busy').wait_for(state='hidden',timeout=30000)
            assert not err,err
            assert not p.is_visible('#modal'),p.inner_text('#modalBody')
        def ok():
            p.click('#modalButtons .primary')
        def check_count(n):
            expect(p.locator('[data-lib-item]')).to_have_count(n)
        def upload(raw):
            p.set_input_files('#libFile',dict(name='CM.cmteile',mimeType='application/json',buffer=raw))
        ready()
        p.click('#partsLibrary')
        p.click('#libNew')
        p.select_option('#libSource','7')
        p.fill('#libFolderName','Lautsprecher')
        p.fill('#libCatName','Beschläge')
        p.fill('#libDefault','3')
        p.check('#libFav')
        ok()
        check_count(1)
        p.click('#libNew');p.select_option('#libSource','6')
        p.fill('#libName','Winkel A')
        p.select_option('#libMaterial',label='Sperrholz · Pappel · 6 mm')
        ok()
        check_count(2)
        p.click('#libFavorites')
        check_count(1)
        assert p.inner_text('.libActions h3')=='Scheibe'
        p.click('#libFavorites')
        p.select_option('#libFolder','Lautsprecher')
        check_count(1)
        p.select_option('#libFolder','')
        p.select_option('#libCategory','Allgemein')
        check_count(1)
        assert p.inner_text('.libActions h3')=='Winkel A'
        p.select_option('#libCategory','')
        p.fill('#libQ','Pappel')
        check_count(1)
        p.click('#libEdit');p.fill('#libName','Winkel B');ok()
        expect(p.locator('.libActions h3')).to_have_text('Winkel B')
        p.reload();ready()
        p.set_viewport_size(dict(width=980,height=620))
        p.click('#partsLibrary')
        check_count(2)
        assert js("$('modalBody').scrollWidth===$('modalBody').clientWidth")
        with p.expect_download() as save:p.click('#libExport')
        data=save.value.path().read_bytes()
        assert save.value.suggested_filename.endswith('.cmteile')
        package=json.loads(data)
        assert len(package['entries'])==2 and package['entries'][0]['paths'][0]['arcSpans']
        p.click('#libRemove');ok()
        check_count(1)
        upload(data)
        expect(p.locator('#modalTitle')).to_have_text('Bibliothek ergänzen?')
        ok()
        check_count(2)
        upload(data)
        expect(p.locator('#toast')).to_have_text('Alle Bauteile sind bereits vorhanden.')
        package['entries'][0]['paths'][0]['points'][0]=['not a point',1]
        upload(json.dumps(package).encode())
        expect(p.locator('#modalTitle')).to_have_text('Import nicht übernommen')
        p.click('#modalButtons button')
        check_count(2)
        print('PASS catalog persistence, material, favorites, folder, category, edits, mixed/repeated import, invalid input and compact layout.')
        p.click('#close');p.click('#new')
        p.click('#partsLibrary')
        p.fill('#libQ','Scheibe')
        ok();ready()
        assert js("parts.length===1&&parts[0].name==='Scheibe'&&parts[0].qty===3&&!!Exports.ringCurve(parts[0].rings[0])")
        p.click('#run');ready()
        before=js('encodePlan().sheets[0]')
        p.click('#fillSpace');p.click('#fillLibrary')
        p.fill('#libQ','Scheibe')
        ok()
        assert p.is_checked('#allow1') and p.input_value('#cap1')=='3'
        ok();ready()
        assert js('[count(),fillerCount(),parts[1].on]')==[3,3,False]
        assert js('encodePlan().sheets[0].filter(a=>!a.filler)')==before
        data=js('projectJSON()')
        p.click('#partsLibrary');p.fill('#libQ','Scheibe')
        p.click('#libRemove');ok();check_count(1)
        p.click('#close')
        js('async data=>await loadProject(new Blob([data]))',data)
        ready()
        assert js('fillerCount()===3&&parts[1].fillRule.max===3&&!!Exports.ringCurve(parts[1].rings[0])')
        print('PASS original circle, new order, extra-only copies, preservation of existing placements and independent project after catalog removal.')
        browser.close()

if __name__=='__main__':main()
