"""Measure and pin dimensions on the real canvas, then follow a live search."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys
app=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=browser.new_page(locale='de-DE',viewport=dict(width=1366,height=768),offline=True)
    p.set_default_timeout(16000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(app.as_uri())
    js=p.evaluate
    def ready():
        p.locator('#busy').wait_for(state='hidden',timeout=30000)
        assert not errors,errors
        assert not p.is_visible('#modal'),p.inner_text('#modalBody')
        assert js("!worker&&!$('workspace').inert")
    def clickxy(x,y):
        px,py=js('([x,y])=>{const r=stage.getBoundingClientRect();return [r.x+view.x+view.scale*x,r.y+view.y+view.scale*y]}',[x,y])
        p.mouse.click(px,py)
    def pins():
        return js('encodePlan().dimensions')
    ready()
    assert js("$('ribbon').clientWidth===$('ribbon').scrollWidth")
    p.click('#measureButton')
    clickxy(60,40);clickxy(465,50)
    assert p.inner_text('#measureTip').startswith('8 mm'),p.inner_text('#measureTip')
    p.click('#keepMeasure')
    p.select_option('#measureMode','circle')
    clickxy(34,34)
    assert 'Ø 12 · R 6 mm' in p.inner_text('#measureTip'),p.inner_text('#measureTip')
    p.click('#keepMeasure')
    for mode,expected in [('x',160),('y',120),('point',200)]:
        p.select_option('#measureMode',mode)
        p.keyboard.down('Alt')
        clickxy(120,100);clickxy(280,220)
        p.keyboard.up('Alt')
        value=float(p.inner_text('#measureTip').split()[0].replace(',','.'))
        assert abs(value-expected)<2,(mode,value)
        p.click('#keepMeasure')
    p.click('#dropMeasure')
    p.keyboard.press('Escape')
    original=pins()
    assert len(original)==4 and p.locator('#stage [data-measure]').count()==4
    js('manualSelect([current()[0]]);manualLock();manualUndo(false);manualUndo(true);manualUndo(false)')
    assert pins()==original
    js('loadProject(new Blob([projectJSON()]))')
    ready()
    assert pins()==original and p.locator('#stage [data-measure]').count()==4
    # Delete one copy, renumber its sibling, then transfer the sibling to a
    # remaining plate. Neither a stale reference nor a changed sheet is OK.
    assert js("""()=>{
        const a={id:1,copy:0},b={id:1,copy:1},c={id:1,copy:2};
        const plan={sheets:[[a,b],[c]],dimensions:[
            {kind:'gap',from:'p1_0',to:'s0',page:0},
            {kind:'gap',from:'p1_1',to:'s1',page:0},
            {kind:'gap',from:'p1_2',to:'s2',page:1}]};
        const relink=dimensions.track(plan);
        plan.sheets=[[c,b]];b.copy=0;c.copy=1;relink(0);
        return plan.dimensions;
    }""")==[dict(kind='gap',page=0,**{'from':'p1_0','to':'s1'}),dict(kind='gap',page=0,**{'from':'p1_1','to':'s2'})]
    print('PASS shortest gap, radius, diameter, X/Y and point measurements, remove, undo, redo, copy numbering, project round trip')
    p.click('#help');p.click('#tryZones')
    p.locator('#acceptBest:enabled').wait_for()
    assert js("$('workspace').inert&&$('body').inert")
    assert js("liveJob.best.sheets.length>0&&+$('liveTrials').textContent>0")
    seconds=js('liveJob.seconds')
    p.click('#extendTime')
    assert js('liveJob.seconds')==seconds+30
    ready()
    n=js('variants.length')
    assert n>=2,n
    p.click('#compare')
    assert p.locator('#variantGrid canvas').count()==n
    p.click('[data-variant="1"]')
    ready()
    assert js('JSON.stringify(encodePlan().sheets)===JSON.stringify(variants[1].sheets.map(L=>L.map(({id,copy,x,y,angle})=>({id,copy,x,y,angle}))))')
    js('work.advanced=true;work.seconds=20;work.alternatives=8;calculate()')
    p.locator('#acceptBest:enabled').wait_for()
    displayed=js("""()=>{
        const n=liveJob.best.missing.length;
        const label=$('acceptBest').textContent;
        $('acceptBest').click();
        return [n,label];
    }""")
    assert displayed[1]==('Teilplan übernehmen' if displayed[0] else 'Beste übernehmen')
    ready()
    assert js("!liveJob&&variants.length===1") and js("decodePlan(encodePlan(),parts,cfg).missing.length")==displayed[0]
    before=js('encodePlan()')
    js('calculate()')
    p.click('#cancel')
    ready()
    assert before==js('encodePlan()') and js('!liveJob')
    print('PASS live search, input lock, +30 s, gallery with',n,'variants, early acceptance, cancel without changes')
    browser.close()
