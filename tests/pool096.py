"""Use independent workers in Chromium. Verify cancellation and shared rounds."""
from pathlib import Path
import os,sys
from playwright.sync_api import sync_playwright
app=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=b.new_page(viewport=dict(width=1366,height=768),offline=True)
    p.set_default_timeout(30000)
    js=p.evaluate
    failures=[]
    p.on('pageerror',lambda e:failures.append(str(e)))
    p.add_init_script("""Object.defineProperty(navigator,'hardwareConcurrency',{value:8});
        window.reg={started:[],stopped:0,rounds:[],shares:0};
        const Native=Worker;
        window.Worker=class extends Native{
          constructor(...args){super(...args);reg.started.push(args[1]?.name);}
          postMessage(data,...args){
            if(data.incumbent)reg.shares++;
            if(data.cfg)reg.rounds.push([data.cfg.round,data.cfg.lane,data.cfg.lanes,!!data.cfg.seed]);
            return super.postMessage(data,...args);
          }
          terminate(){reg.stopped++;super.terminate();}
        };
    """)
    def wait_until(condition):
        for _ in range(500):
            if js(condition):return
            p.wait_for_timeout(40)
        raise AssertionError((condition,p.inner_text('#modalBody')[:130] if p.is_visible('#modal') else ''))
    p.goto(app.as_uri())
    def ready():
        p.locator('#busy').wait_for(state='hidden')
        assert not p.is_visible('#modal'),p.inner_text('#modalBody')
        assert js('reg.started.length===reg.stopped&&!worker&&!liveJob')
        assert not failures,failures
    def mode(m,n=None,continuous=False):
        p.click('#optimize')
        p.select_option('#cpuMode',m)
        if n is not None:p.fill('#threadCount',str(n))
        p.set_checked('#keepSearching',continuous)
        p.fill('#seconds','12')
        p.locator('#modalButtons').get_by_text('Übernehmen',exact=True).click()
    def valid():
        return js("!decodePlan(encodePlan(),parts,cfg).missing.length&&geometrySummary().errors.length===0")
    ready()
    p.click('#optimize')
    assert p.input_value('#threadCount')=='4' and p.is_disabled('#threadCount')
    p.select_option('#cpuMode','max')
    assert p.input_value('#threadCount')=='8'
    p.select_option('#cpuMode','custom')
    for s in ('0','9','3.5',''):
        p.fill('#threadCount',s)
        assert p.is_disabled('#modalButtons .primary')
    p.click('#close')
    mode('eco')
    p.click('#run');ready()
    assert js('reg.started.length===1') and valid()
    assert js("variants.every(v=>v.rank.every(Number.isFinite))")
    mode('custom',4)
    p.click('#run');ready()
    assert valid()
    assert js("reg.started.length===5&&reg.shares>0")
    assert js("new Set(variants.map(planSignature)).size===variants.length")
    assert js("variants.every((v,i)=>!i||compareRank(v,variants[i-1])>=0)")
    print('PASS CPU presets, hardware detection, validation, 1 and 4 real threads, plan exchange, ranking and cancellation accounting.')
    p.reload();ready()
    assert js("cpuPreference().mode==='custom'&&cpuPreference().count===4")
    mode('custom',2,True)
    p.click('#run')
    wait_until('reg.rounds.some(r=>r[0]===1&&r[3])')
    assert js("worker.size===2&&worker.continuous&&liveJob.best.sheets.length>0")
    assert p.is_hidden('#extendTime')
    p.click('#acceptBest');ready()
    assert valid()
    baseline=js('projectJSON()')
    p.click('#run')
    wait_until('!!liveJob?.best')
    p.click('#cancel')
    ready()
    assert baseline==js('projectJSON()')
    print('PASS ongoing optimisation, propagation to the next round, early acceptance, cancel restores the existing plan.')
    js("work.advanced=false;delete work.continuous;cfg.thorough=true;calculate()")
    ready()
    assert valid() and js('reg.rounds.slice(-2).every(r=>r[2]===2)')
    js("""()=>{
        const Orig=Worker;let once=true;
        window.Worker=class extends Orig{
          constructor(...a){if(once&&a[1].name.endsWith('2')){once=false;throw Error('resource unavailable');}super(...a);}
        };
        work.advanced=true;calculate();
    }""")
    ready()
    assert valid() and js('reg.rounds.at(-1)[2]===1')
    print('PASS parallel quick search and single-worker fallback when creating a second worker fails.')
    b.close()
