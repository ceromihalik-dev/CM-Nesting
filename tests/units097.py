"""Presentation units must never change physical dimensions in a project or DXF."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

app = (Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    page=browser.new_page(locale='de-DE',offline=True,viewport=dict(width=1366,height=768))
    page.set_default_timeout(12000)
    js,click=page.evaluate,page.click
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(app.as_uri())
    assert js("units.get()==='mm'&&cfg.w===1200&&!!result"),errors

    def choose(value, cancel=False):
        click('#preferences')
        page.select_option('#displayUnit',value)
        click('#close' if cancel else '#modalButtons .primary')
        page.locator('#modal').wait_for(state='hidden')
        if not cancel:
            assert js("units.get()") == page.inner_text('.unitTag') == value
            assert js("$('margin').nextElementSibling.textContent") == value

    def dxf():
        click('#dxfButton')
        page.select_option('#dxProfile','estlcam')
        with page.expect_download() as save:
            click('#modalButtons .primary')
        return save.value.path().read_bytes()

    base_dxf=dxf()
    click('#measureButton')
    for x,y in [(60,40),(465,50)]:
        page.mouse.click(*js('([x,y])=>{const r=stage.getBoundingClientRect();return [r.x+view.x+view.scale*x,r.y+view.y+view.scale*y]}',[x,y]))
    click('#keepMeasure')
    page.keyboard.press('Escape')
    baseline=js("projectJSON()")
    snapshot=js("[changed,dirtyPlan,historyStack.length]")
    choose('in',cancel=True)
    assert js("units.get()")== 'mm'
    choose('in')
    assert abs(float(page.input_value('#w')) - 1200/25.4)<.000001
    assert page.input_value('#format')=='1200x800'
    assert page.locator('.partRow .pname small').first.inner_text().endswith(' in')
    assert page.locator('#stage [data-measure]').first.get_attribute('data-measure')=='0,31496 in'
    assert page.locator('#stage text').first.text_content().endswith(' in')
    assert dxf()==base_dxf
    choose('cm')
    assert page.input_value('#h')=='80'
    assert page.locator('#stage [data-measure]').first.get_attribute('data-measure')=='0,8 cm'
    js("()=>{for(let i=0;i<8;i++){units.set('mm');units.set('in');units.set('cm')}}")
    assert js('projectJSON()')==baseline
    assert js("[changed,dirtyPlan,historyStack.length]")==snapshot
    print('PASS unit selection, cancel, pinned dimensions, unchanged DXF and project after repeated display changes')
    choose('in')
    page.select_option('#format','2440x1220')
    page.fill('#margin','0.125')
    page.fill('#gap','0.25')
    assert js('[cfg.w,cfg.h,cfg.margin,cfg.gap]')==[2440,1220,3.175,6.35]
    click('#swap')
    assert js('[cfg.w,cfg.h]')==[1220,2440]
    page.fill('#w','48')
    page.fill('#h','36')
    assert js('[cfg.w,cfg.h]')==[1219.2,914.4]
    page.fill('#gap','0')
    assert page.is_disabled('#run')
    page.fill('#gap','0.25')
    assert not page.is_disabled('#run')
    page.fill('#title','Platte 10 in · 20 mm')
    click('#run')
    page.locator('#busy').wait_for(state='hidden',timeout=30000)
    assert js("result.sheets.length>0&&result.missing.length===0"),errors
    with page.expect_download() as save:
        click('#save')
    payload=save.value.path().read_bytes()
    data=json.loads(payload)
    assert data['cfg']['w']==1219.2 and data['cfg']['margin']==3.175
    assert data['title']=='Platte 10 in · 20 mm'
    assert [f['unit'] for f in data['files']]==[f['unit'] for f in json.loads(baseline)['files']]
    page.reload()
    assert js('units.get()')=='in'
    page.set_input_files('#project',dict(name='test.cmnest',mimeType='application/json',buffer=payload))
    page.locator('#busy').wait_for(state='hidden')
    assert page.input_value('#w')=='48' and page.input_value('#h')=='36'
    choose('mm')
    assert json.loads(js('projectJSON()'))==data
    assert not errors,errors
    print('PASS inch and metric inputs, preset, swap, validation, nesting and persisted project with CAD units and names intact')
    browser.close()
