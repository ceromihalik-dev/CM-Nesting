"""Sorted materials and project-scoped optimization in the real offline UI."""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
APP=(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'win/cm-nesting.html').resolve()

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.goto(APP.as_uri())
        js=p.evaluate
        def ready():
            p.locator('#busy').wait_for(state='hidden',timeout=30000)
            assert not errors,errors
            assert not p.locator('#modal').is_visible(),p.inner_text('#modalBody')
        def upload(data):
            p.set_input_files('#project',dict(name='test.cmnest',mimeType='application/json',buffer=json.dumps(data).encode()))
            ready()
        def options(id):
            return p.locator('#'+id+' option').evaluate_all('a=>a.map(e=>e.value)')
        ready()
        data=json.loads(js('projectJSON()'))
        # Include IDs that could otherwise be re-ordered by Object.entries().
        for key,name,thickness in [('29','Birke',7.916),('m7','Birke',1.2),('4','Birke',19),
                                   ('m8','Birke',.6),('m9','Birke',1.1),('a','Ahorn 10',2),('b','Ahorn 2',5)]:
            data['work']['materials'].append(dict(id=key,kind='Multiplex',name=name,thickness=thickness,rate=24))
        upload(data)
        ordered=['m4','m3','m2','m5','b','a','m8','m9','m7','29','m0','4','m1']
        assert options('baseMat')==ordered,options('baseMat')
        assert p.input_value('#baseMat')=='m0'
        assert js('work.materials')==data['work']['materials']
        assert '7,916 mm' in p.inner_text('#baseMat option[value="29"]')
        p.click('#properties')
        assert options('partMat')==['']+ordered
        p.click('#close')
        p.click('#stock');p.click('[data-stock="-1"]')
        assert options('sMaterial')==ordered
        p.click('#close')
        p.click('#materialLibrary')
        assert js("Array.from(document.querySelectorAll('[data-mat]'),a=>work.materials[+a.dataset.mat].id)")==ordered
        p.locator('[data-mat]').filter(has_text='7,916 mm').click()
        assert p.input_value('#thick')=='7.916'
        p.fill('#thick','0.45');p.click('#modalButtons .primary')
        p.click('#close')
        assert options('baseMat')[6]=='29'
        assert js('work.materials[6].thickness')==.45
        assert js('work.materials[0].thickness')==18
        print('PASS category, natural names, decimal thickness, numeric IDs, selections and sorted material edits.')

        p.reload();ready()
        assert p.input_value('#optGoal')=='quick'
        before=js('encodePlan()')
        p.press('#timeRange','ArrowRight')
        assert js('[work.advanced,work.seconds,work.alternatives]')==[True,7,3]
        assert p.input_value('#timeValue')=='7'
        assert p.input_value('#optGoal')=='waste'
        p.press('#timeRange','Home')
        assert js('work.seconds')==.1
        p.press('#timeRange','End')
        assert js('work.seconds')==3600
        p.press('#variantRange','End')
        assert p.input_value('#variantValue')=='12'
        p.press('#variantRange','Home')
        p.fill('#timeValue','15.375')
        p.select_option('#optGoal','remnant')
        p.click('#optDetails')
        assert [p.input_value('#'+k) for k in ('seconds','altCount','objective')]==['15.375','1','remnant']
        p.fill('#seconds','12.25')
        p.locator('#modalButtons').get_by_text('Übernehmen',exact=True).click()
        assert p.input_value('#timeValue')=='12.25'
        assert js('encodePlan()')==before
        p.fill('#variantValue','13')
        p.press('#variantValue','Enter')
        assert p.input_value('#variantValue')=='1'
        p.click('#addProject')
        assert p.input_value('#timeValue')=='6'
        p.click('[data-activate="0"]')
        assert p.input_value('#timeValue')=='12.25'
        p.click('#run');ready()
        assert js("variants.length===1 && result.sheets.flat().length===14 && !!searchInfo")
        with p.expect_download() as save:p.click('#save')
        project=json.loads(save.value.path().read_bytes())
        assert [project['work'][k] for k in ('objective','seconds','alternatives','advanced')]==['remnant',12.25,1,True]
        p.reload();upload(project)
        assert [p.input_value('#'+k) for k in ('optGoal','timeValue','variantValue')]==['remnant','12.25','1']
        p.select_option('#optGoal','quick')
        assert not js('work.advanced')
        p.select_option('#step','15')
        assert p.input_value('#optGoal')=='remnant'
        assert p.locator('#optGoal option[value="quick"]').is_disabled()
        print('PASS range keys, exact inputs, dialog sync, real solver limits, retained layout, project tabs, reload and mandatory optimization.')

        for width,height in [(1920,1080),(1366,768),(1024,640),(320,580)]:
            p.set_viewport_size(dict(width=width,height=height))
            if width<950:p.click('[data-pane="right"]')
            assert js("""()=>{
                const r=$('right').getBoundingClientRect();
                return ['timeRange','variantRange','optGoal','optDetails','timeValue','variantValue','run'].every(id=>{
                    const b=$(id).getBoundingClientRect();
                    return b.width>=48&&b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom;
                });
            }"""),(width,height)
        ready()
        print('PASS compact and desktop layouts.')
        browser.close()

if __name__=='__main__':main()
