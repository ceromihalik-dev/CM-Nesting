"""Exercise the actual DXF UI and audit its downloads with ezdxf."""
from pathlib import Path
from io import BytesIO, StringIO
import os, sys, zipfile, ezdxf, openpyxl
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
APP=(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'win/cm-nesting.html').resolve()

def audit(data,version='AC1015'):
    doc=ezdxf.read(StringIO(data.decode('ascii'),newline=None))
    issues=doc.audit()
    assert not issues.errors and not issues.fixes and doc.dxfversion==version
    assert len(doc.modelspace())>0
    return doc

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
        p.set_default_timeout(12000)
        err=[]
        p.on('pageerror',lambda e:err.append(str(e)))
        p.goto(APP.as_uri())
        def ready():
            p.locator('#busy').wait_for(state='hidden',timeout=30000)
            assert not p.locator('#modal').is_visible(),p.inner_text('#modalBody')
            assert not err,err
        def download():
            with p.expect_download() as save:
                p.click('#modalButtons .primary')
            data=save.value.path().read_bytes()
            ready()
            return data
        def bundle(count):
            with zipfile.ZipFile(BytesIO(download())) as archive:
                names=archive.namelist()
                assert len(set(names))==len(names)==count
                assert all(n.endswith('.dxf') and '/' not in n for n in names)
                return [audit(archive.read(n)) for n in names]
        ready()
        p.click('#openReports')
        p.check('input[name=cmDoc][value=dxf]')
        p.click('#modalButtons .primary')
        p.select_option('#dxProfile','estlcam')
        assert p.input_value('#dxVersion')=='R12' and p.input_value('#dxOrigin')=='bl'
        assert p.is_checked('#dxCurves') and not p.is_checked('#dxOutline')
        p.click('#dxPlus');p.click('#dxMinus');p.click('#dxFit')
        doc=audit(download(),'AC1009')
        assert {e.dxf.layer for e in doc.modelspace()}=={'AUSSEN','INNEN'}
        assert doc.modelspace().query('CIRCLE') and doc.modelspace().query('ARC')
        p.click('#export');p.check('input[name=ex][value=dxf]');p.click('#modalButtons .primary')
        p.click('#dxLayers summary')
        p.fill('#dxNameAUSSEN','INNEN')
        save=p.locator('#modalButtons .primary')
        expect(save).to_be_disabled()
        expect(p.locator('#dxMessage')).to_contain_text('eindeutig')
        p.fill('#dxNameAUSSEN','Profil')
        p.fill('#dxColorAUSSEN','256')
        expect(p.locator('#dxMessage')).to_contain_text('Farbindex')
        p.fill('#dxColorAUSSEN','32')
        p.uncheck('#dxOnINNEN')
        p.uncheck('#dxCurves')
        p.check('#dxOutline')
        p.select_option('#dxOrigin','center')
        p.click('#dxStore')
        doc=audit(download())
        assert doc.layers.get('Profil').color==32
        assert {e.dxf.layer for e in doc.modelspace()}=={'Profil','PLATTE'}
        assert not doc.modelspace().query('CIRCLE')
        assert list(doc.modelspace().query('LWPOLYLINE[layer=="PLATTE"]')[0].get_points('xy'))==[(-600,-400),(600,-400),(600,400),(-600,400)]
        p.reload()
        p.click('#dxfButton')
        assert p.input_value('#dxNameAUSSEN')=='Profil' and p.input_value('#dxOrigin')=='center'
        p.click('#dxReset');p.click('#dxStore')
        p.select_option('#dxScope','parts')
        bundle(8)
        print('PASS Estlcam preset, R12, output menu, zoom, invalid layers, colours, selective export, saved preset, 8 individual parts.')
        p.uncheck('#holes')
        p.click('#run');ready()
        assert p.evaluate('result.sheets.length')==2
        p.click('#dxfButton');p.select_option('#dxScope','each')
        p.select_option('#dxItem','1');bundle(2)
        p.click('#dxfButton');p.select_option('#dxScope','combined')
        p.fill('#dxSpace','37.5');p.check('#dxOutline')
        doc=audit(download())
        frames=list(doc.modelspace().query('LWPOLYLINE[layer=="PLATTE"]'))
        assert len(frames)==2 and frames[1].get_points('xy')[0][0]==1237.5
        p.check('#holes')
        assert not p.evaluate('result')
        p.click('#dxfButton');assert p.input_value('#dxScope')=='part'
        p.select_option('#dxItem','0')
        p.check('#dxNames');p.check('#dxNumbers')
        p.set_viewport_size(dict(width=980,height=620))
        assert p.locator('#modalBody').evaluate('el=>el.scrollWidth===el.clientWidth')
        doc=audit(download())
        assert any(e.dxf.layer=='TEXT' for e in doc.modelspace())
        print('PASS separate plates, combined plan at chosen spacing, single part before nesting, engraving and compact view.')
        p.click('#help');p.click('#tryZones');ready()
        assert p.evaluate('tabsOpen.length')==2
        assert p.evaluate('[work.zones.length,work.zones[0].height,work.zones[1].height]')==[2,145,0]
        assert p.evaluate('result.sheets.flat().length')==14
        assert p.evaluate('geometrySummary().errors.length')==0
        p.click('#dxfButton')
        doc=audit(download())
        assert {e.dxf.layer for e in doc.modelspace()}=={'INNEN','AUSSEN'}
        p.click('#openReports');p.check('input[value=xlsx]')
        table=openpyxl.load_workbook(BytesIO(download()))['Sperrflächen']
        assert table['G2'].value==145 and table['G3'].value==0 and table['D2'].value==485
        p.click('[data-activate="0"]')
        assert p.evaluate('work.zones.length')==0
        assert not err,err
        print('PASS zone sample opens independently, 14 placements, DXF excludes fixtures, Excel reports the correct Z and Y.')
        browser.close()

if __name__=='__main__':main()
