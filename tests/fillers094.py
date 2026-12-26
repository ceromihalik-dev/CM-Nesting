"""Verify the second nesting pass and exported extras on an actual working plan."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from io import StringIO
import os, json, csv, sys, ezdxf
APP=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
    p.set_default_timeout(12000)
    js=p.evaluate
    err=[]
    p.on('pageerror',lambda e:err.append(str(e)))
    p.goto(APP.as_uri())
    def ready():
        p.locator('#busy').wait_for(state='hidden',timeout=35000)
        assert not err,err
        assert not p.is_visible('#modal'),p.inner_text('#modalBody')
    def ok():
        p.click('#modalButtons .primary')
        ready()
    def choose(i,n):
        p.check('#allow'+str(i))
        p.fill('#cap'+str(i),str(n))
    def original():
        return js('encodePlan().sheets.map(L=>L.filter(a=>!a.filler))')
    def plan():
        return js('encodePlan()')
    p.click('#help');p.click('#tryZones');ready()
    js("result.sheets[0][0].locked=true;render()")
    before=plan()
    p.click('#fillSpace')
    assert p.is_disabled('#modalButtons .primary')
    choose(7,500)
    assert p.is_disabled('#modalButtons .primary')
    choose(7,2.1)
    assert p.is_disabled('#modalButtons .primary')
    choose(7,15)
    p.fill('#fillFilter','Scheibe')
    assert p.locator('.fillRow:visible').count()==1
    ok()
    added=plan()
    assert original()==before['sheets']
    assert js('fillerCount()')==15
    assert js('[count(),result.missing.length,result.sheets.length,geometrySummary().errors.length]')==[14,0,1,0]
    assert p.locator('[data-filler=true] path[fill="#26DCC3"]').count()==15
    assert js('result.sheets[0].filter(a=>a.filler).every(a=>G.valid(a.s,a.x,a.y,zoneShapes(sheetInfo(0)),cfg))')
    assert js('machining(0).some(a=>a.filler)')
    table=list(csv.reader(StringIO(js('Exports.csv(result.sheets,cfg,parts,sheetInfo)')),delimiter=';'))
    assert len(table)==30 and [r[-1] for r in table].count('Füllteil')==15
    p.click('#dxfButton');p.select_option('#dxProfile','estlcam')
    assert '15 zusätzliche Füllteile' in p.inner_text('#dxMessage')
    with p.expect_download() as save:ok()
    doc=ezdxf.read(StringIO(save.value.path().read_bytes().decode('ascii'),newline=None))
    assert not doc.audit().has_errors
    assert len(doc.modelspace().query('CIRCLE'))==106
    with p.expect_download() as save:p.click('#save')
    data=json.loads(save.value.path().read_bytes())
    assert data['plan']==added
    js('async data=>await loadProject(new Blob([JSON.stringify(data)]))',data)
    ready()
    assert plan()==added and js('fillerCount()===15&&!changed')
    p.click('#fillSpace');p.click('.clearExtras')
    assert plan()==before
    p.click('#undo');assert plan()==added
    p.click('#run');assert 'Füllteile' in p.inner_text('#modalBody')
    p.click('#close');assert plan()==added
    print('PASS 14 orders unchanged, 15 extras around keepouts, original lock, all 106 DXF circles, CSV, save, reopen, remove, undo.')
    assert js("""()=>{
        for(const patch of [{filler:false},{copy:399},{locked:true},{copy:0},{x:650,y:390}]){
            const plan=encodePlan();
            Object.assign(plan.sheets[0].at(-1),patch);
            try{decodePlan(plan,parts,cfg);return false;}catch{}
        }
        return true;
    }""")
    p.reload();ready()
    js("""()=>{
      for(const p of parts)p.on=p.id===0;
      parts[0].qty=2;
      parts[6].materialId=work.materials[1].id;
      cfg.w=620;cfg.h=580;cfg.holes=false;
      setControls();changedPlan();
    }""")
    p.click('#run');ready()
    assert js('result.sheets.length')==2
    before=plan()
    p.set_viewport_size(dict(width=980,height=620))
    p.click('#fillSpace')
    assert p.is_disabled('#allow6')
    assert js("$('modalBody').scrollWidth===$('modalBody').clientWidth")
    p.select_option('#fillTarget','0')
    choose(7,2);ok()
    first=plan()
    assert js('!parts[7].on&&count()===2&&fillerCount()===2')
    assert first['sheets'][1]==before['sheets'][1]
    assert original()==before['sheets']
    p.select_option('#which','1')
    p.click('#fillSpace');p.select_option('#fillTarget','1');choose(7,3);ok()
    assert js('fillerCount()===5&&geometrySummary().errors.length===0')
    assert plan()['sheets'][0]==first['sheets'][0]
    p.click('#fillSpace');p.select_option('#fillTarget','1');p.click('.clearExtras')
    assert plan()==first
    p.click('#fillSpace');p.select_option('#fillTarget','1');choose(0,20)
    p.click('#modalButtons .primary')
    p.locator('#busy').wait_for(state='hidden')
    assert p.inner_text('#modalTitle')=='Keine Füllteile platziert' and plan()==first
    p.click('#close')
    assert not err,err
    print('PASS filler-only type, no extra plate, limited scope, material mismatch, two plates, compact layout, unchanged plan on no fit.')
    browser.close()
