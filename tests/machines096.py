"""Profile templates, repeat fixtures, work envelopes and portable job snapshots."""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

app=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    page=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
    js,click,fill=page.evaluate,page.click,page.fill
    page.set_default_timeout(12000)
    err=[]
    page.on('pageerror',lambda e:err.append(str(e)))
    page.goto(app.as_uri())
    def okay():
        page.locator('#busy').wait_for(state='hidden',timeout=30000)
        assert not err,err
        assert not page.is_visible('#modal'),page.inner_text('#modalBody')
    def primary():
        click('#modalButtons .primary')
    def prompt():
        return page.inner_text('#modalTitle')
    def pane(name):
        click('[data-machine-page="'+name+'"]')
    def load(job):
        js('job=>loadProject(new Blob([JSON.stringify(job)]))',job)
    def save():
        with page.expect_download() as save:
            click('#save')
        return json.loads(save.value.path().read_bytes())
    okay()
    before=js('JSON.parse(projectJSON())')
    assert before['work'].get('machine') is None
    click('#cnc');click('#cncMachines')
    assert page.is_disabled('#modalButtons .primary')
    click('#machineNew')
    fill('#machineName','Werkstatt & CNC')
    fill('#machineX','1600');fill('#machineY','1000')
    fill('#machineZ','0');primary()
    assert 'Arbeitsraum' in page.inner_text('#machineProblem')
    fill('#machineZ','160')
    page.select_option('#machineOrigin','br')
    page.select_option('#machinePart','center')
    page.select_option('#machineZOrigin','bottom')
    fill('#machineRapid','6000');fill('#machineRate','85.5')
    pane('tools')
    click('#machineAddTool')
    fill('#machineTool3','Schlichtfräser');fill('#machineD3','4.5')
    fill('#machineFeed3','1750');fill('#machinePass3','0')
    click('[name=machineDefault][value="3"]');primary()
    assert 'Vorschub' in page.inner_text('#machineProblem')
    fill('#machinePass3','2.5')
    click('[data-tool-remove="1"]')
    assert page.is_checked('[name=machineDefault][value="2"]')
    pane('setup')
    click('#machineSetup')
    click('#machineScrew');fill('#x0','20');fill('#y0','20')
    fill('#w0','14');fill('#height0','4')
    click('#machineClamp');fill('#x1','1450');fill('#y1','610');fill('#height1','64')
    primary();primary()
    assert page.is_disabled('#modalButtons .primary') and 'Standardplatte' in page.inner_text('#machineCheck')
    assert js('JSON.parse(projectJSON())')==before
    page.check('#machineResize')
    assert page.locator('#machinePreview .zoneShape').count()==2
    assert 'X -800 mm' in page.inner_text('#machinePreview')
    primary()
    assert 'neu anordnen' in prompt(),prompt()
    click('#close')
    assert js('JSON.parse(projectJSON())')==before
    print('PASS machine editor, invalid input, custom tools, removable slot, screw head, clamp, limits, cancel without changing project.')
    click('#machineSelect');page.check('#machineResize');primary();primary()
    okay()
    assert js('[cfg.w,cfg.h,work.machine.z,work.machine.machineOrigin,work.machine.origin,work.machine.zOrigin]')==[1600,1000,160,'br','center','bottom']
    assert js('[work.tool,toolDiameter(),work.tools[work.tool].feed,work.tools[work.tool].pass,work.rapid,work.hourly]')==[2,4.5,1750,2.5,6000,85.5]
    assert js('[work.zones.length,work.zones[0].type,work.zones[0].shape,work.zones[0].h,work.zones[1].type]')==[2,'Schraube','circle',14,'Spannpratze']
    click('#zonesButton');click('#addZone');page.select_option('#zone2','Ast')
    fill('#x2','852');fill('#y2','765');primary()
    click('#machineSelect');primary()
    assert js('work.zones.map(z=>z.type).sort()')==['Ast','Schraube','Spannpratze']
    click('#run');okay()
    assert js('!result.missing.length&&result.sheets.length>0&&geometrySummary().errors.length===0')
    assert js('machineStart(0)')==[800,500]
    assert js('runOptions().stocks[0].origin')=='center'
    js("result.dimensions=[{kind:'gap',from:'z0',to:'s3',page:0},{kind:'gap',from:'z1',to:'s1',page:0}]")
    assert js('Math.abs(jobEstimate().machineCost-jobEstimate().minutes*85.5/60)<1e-8')
    data=save()
    print('PASS profile applied, reapplication without duplicates, independent defect retained, real solver, work origin, time and machine rate.')
    click('#machineSelect')
    page.check('#machineAsk')
    click('#machineCopy')
    fill('#machineName','Kleine Tischfräse');fill('#machineZ','73')
    primary()
    assert 'Z mit Aufspannung' in page.inner_text('#machineCheck')
    primary();okay()
    assert js("machineIssues().length===1 && runOptions().stocks.length===0 && geometrySummary().errors.some(e=>e.includes('Aufspannung'))")
    click('#export')
    assert 'Arbeitsraum' in prompt()
    click('#close');click('#run')
    assert 'Arbeitsraum' in prompt()
    click('#close');click('#machineSelect');click('#machineEdit')
    fill('#machineZ','82');primary();primary()
    assert js('machineIssues().length===0')
    assert js('machineStocks([{w:1601,h:120,thickness:18,zones:[]},{w:500,h:1001,thickness:18,zones:[]},{w:1600,h:1000,thickness:82,zones:[]}]).length')==1
    print('PASS separate X/Y/Z envelope checks, thickness plus maximum protrusion, blocking incompatible jobs and export, inclusive exact boundary.')
    page.reload();okay()
    load(data)
    assert page.is_visible('#machineManager')
    assert page.locator('#machineList option').count()==2
    assert page.input_value('#machineList')==data['work']['machine']['id']
    page.uncheck('#machineAsk');click('#machineDelete');primary();click('#close')
    assert js('JSON.parse(projectJSON())')==data
    load(data);okay()
    assert js('machineStatus()')=='Werkstatt & CNC'
    assert js('JSON.parse(projectJSON())')==data
    click('#machineSelect')
    page.locator('#modalButtons').get_by_role('button',name='Profil lösen').click()
    primary();okay()
    assert js('!work.machine && work.zones.length===1 && work.zones[0].type==="Ast" && work.tool===2')
    assert js('result.dimensions.length===1 && result.dimensions[0].from==="z0"')
    bad=json.loads(json.dumps(data))
    bad['work']['machine']['origin']='unknown'
    load(bad)
    assert 'nicht geöffnet' in prompt()
    click('#close')
    assert js('!work.machine')
    load(before);okay()
    assert js('JSON.parse(projectJSON())')==before
    print('PASS local persistence, opt-in on open, profile deletion independent of saved job, detach, reject malformed input, old job unchanged.')
    page.set_viewport_size(dict(width=1000,height=670))
    click('#machineSelect');click('#machineEdit')
    for section in ['base','tools','setup']:
        pane(section)
        assert js("$('modalBody').scrollWidth===$('modalBody').clientWidth")
    assert not err,err
    browser.close()
