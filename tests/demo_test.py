"""Verify the bundled example and the complete exported cut files in Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from io import BytesIO, StringIO
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import ezdxf, csv, os, sys, tempfile
root=Path(__file__).resolve().parents[1]
def main():
    app=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'win/cm-nesting.html'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768})
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(app.as_uri())
        def ready():
            p.locator('#busy').wait_for(state='hidden',timeout=25000)
            assert not p.locator('#modal').is_visible(),p.inner_text('#modalBody')
            return p.locator('.stat b').all_inner_texts()
        assert ready()==['79,7 %','14 / 14','8','1']
        p.uncheck('#holes')
        p.click('#run')
        stats=ready()
        assert stats[1:]==['14 / 14','0','2'],stats
        p.check('#holes')
        p.click('#run')
        stats=ready()
        assert stats==['79,7 %','14 / 14','8','1'],stats
        p.click('#export')
        with p.expect_download() as dl:
            p.click('#modalButtons .primary')
        with ZipFile(BytesIO(dl.value.path().read_bytes())) as z:
            assert z.testzip() is None
            drawings=[]
            for name in z.namelist():
                data=z.read(name)
                if name.endswith('.dxf'):
                    with tempfile.TemporaryDirectory() as work:
                        drawing=Path(work)/'sheet.dxf'
                        drawing.write_bytes(data)
                        doc=ezdxf.readfile(drawing)
                    audit=doc.audit()
                    print('audit', doc.units,[(x.message) for x in audit.errors[:5]],[(x.message) for x in audit.fixes[:5]])
                    assert not audit.errors and not audit.fixes and doc.units==4
                    assert len(doc.modelspace())==88,len(doc.modelspace())
                    assert all(e.closed for e in doc.modelspace())
                if name.endswith('.svg'):
                    svg=ET.fromstring(data)
                    assert svg.get('width')=='1200mm' and len(svg)==88
                if name.endswith('.csv'):
                    assert len(list(csv.reader(StringIO(data.decode('utf-8-sig')),delimiter=';')))==15
                else:
                    drawings.append({'name':name,'mimeType':'application/octet-stream','buffer':data})
        p.click('#new')
        if p.locator('#modal').is_visible():p.click('#modalButtons .primary')
        p.set_input_files('#cad',drawings)
        p.wait_for_selector('#sourceFile')
        counts=p.evaluate('files.map(f=>[f.items.length,f.items.reduce((s,p)=>s+p.rings.length,0),f.warnings.length])')
        assert counts==[[14,88,0],[14,88,0]],counts
        assert not errors,errors
        print('PASS: demo 14/14, 8 nested, 1 vs 2 sheets, 79.7%, 88 closed contours per drawing after DXF audit, SVG check and reimport.')
        browser.close()
if __name__=='__main__':main()
