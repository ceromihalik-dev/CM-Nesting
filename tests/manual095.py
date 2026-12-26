"""Plan edits run against the same selection, worker and file format as the desktop."""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
app=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    page=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
    js,click=page.evaluate,page.click
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(app.as_uri())
    def ready():
        page.locator('#busy').wait_for(state='hidden',timeout=20000)
        assert not errors,errors
        assert not page.locator('#modal').is_visible(),page.inner_text('#modalBody')
    def ok():
        click('#modalButtons .primary')
        ready()
    def pointer(i):
        b=page.locator(f'[data-piece="{i}"] path').bounding_box()
        return [b['x']+b['width']/2,b['y']+b['height']/2]
    def pick(i,ctrl=False):
        if ctrl:page.keyboard.down('Control')
        page.mouse.click(*pointer(i))
        if ctrl:page.keyboard.up('Control')
    def action(i,name):
        page.mouse.click(*pointer(i),button='right')
        click('[data-manual="'+name+'"]')
    def anchor(i,dx,dy):
        x,y=pointer(i);s=js('view.scale')
        page.mouse.move(x,y);page.mouse.down()
        page.mouse.move(x+dx*s,y+dy*s,steps=6)
        page.mouse.up()
    def snapshot():
        return js('encodePlan()')
    ready()
    js("""()=>{
        newProject();
        const text='<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="80mm" viewBox="0 0 100 80"><rect x="10" y="10" width="80" height="60"/></svg>';
        files=[makeFile({name:'Gruppe.svg',text})];
        indexParts();parts[0].qty=5;
        cfg.w=800;cfg.h=500;cfg.gap=10;cfg.margin=10;cfg.multi=true;
        const row=(x,y,copy)=>({id:0,copy,x,y,angle:0});
        result=decodePlan({sheets:[[row(20,40,0),row(220,100,1),row(540,150,2),row(200,350,3)],[row(25,75,4)]],missing:[]},parts,cfg);
        work.seconds=1;work.alternatives=1;
        setControls();setMode('plan');render();
    }""")
    start=snapshot()
    pick(0);pick(1,True);pick(2,True)
    assert page.locator('[data-picked=true]').count()==3
    click('#manualAlign');click('[data-align=t]')
    assert js('manualSelection().every(a=>a.y===40)')
    click('#manualAlign');click('[data-align=x]')
    assert js('current()[1].x')==280
    click('#manualAlign');page.check('#gapFixed');page.fill('#gapManual','25.5');click('[data-align=x]')
    assert js('current().slice(0,3).map(a=>a.x)')==[20,125.5,231]
    click('#manualPosition')
    page.fill('#manualX','53.25');page.fill('#manualY','90.5');ok()
    assert js('current().slice(0,3).map(a=>a.x)')==[53.25,158.75,264.25]
    placed=snapshot()
    anchor(0,150,260)
    assert placed==snapshot(),'collision changed a group'
    anchor(0,100,40)
    moved=snapshot()
    assert moved!=placed
    assert js('current().slice(0,3).every(a=>Math.abs(a.y-130.5)<2)')
    page.keyboard.press('Control+z')
    assert snapshot()==placed
    page.keyboard.press('Control+y')
    assert snapshot()==moved
    click('#lock')
    assert all(a['locked'] for a in snapshot()['sheets'][0][:3])
    anchor(0,20,20)
    click('#lock')
    assert snapshot()==moved
    print('PASS multi-select, align, distribute, explicit spacing, exact XY, grouped drag, collision rejection, undo, redo and group locks.')
    page.keyboard.press('Escape')
    pick(0);click('#manualPosition')
    page.fill('#manualAngle','17.25')
    page.fill('#manualX','45.75');page.fill('#manualY','58.5')
    ok()
    assert js('[focus.angle,focus.x,focus.y]')==[17.25,45.75,58.5]
    rotated=snapshot()
    with page.expect_download() as save:click('#save')
    data=json.loads(save.value.path().read_bytes())
    js('async data=>await loadProject(new Blob([JSON.stringify(data)]))',data)
    ready()
    assert rotated==snapshot()
    pick(1);pick(2,True)
    action(1,'optimize');ready()
    optimized=snapshot()
    assert optimized!=rotated
    for i in [0,3]:assert optimized['sheets'][0][i]==rotated['sheets'][0][i]
    assert optimized['sheets'][1]==rotated['sheets'][1]
    action(1,'copy');ready()
    assert js('[count(),current().length,manualSelection().length]')==[7,6,2]
    click('#undo');assert js('count()')==5 and snapshot()==optimized
    click('#redo');assert js('count()')==7
    action(4,'move');ok()
    assert js('[sheet,result.sheets[0].length,result.sheets[1].length]')==[1,4,3]
    assert snapshot()['sheets'][0]==optimized['sheets'][0]
    click('#undo');click('#undo')
    assert snapshot()==optimized
    print('PASS free angle project round-trip, partial worker leaves other parts untouched, duplicate quantity, transfer between sheets and replay.')
    page.keyboard.press('Escape')
    pick(0)
    page.set_viewport_size(dict(width=980,height=620))
    click('#manualMore')
    box=page.locator('#manualMenu').bounding_box()
    assert box['x']>=0 and box['x']+box['width']<=980 and box['y']+box['height']<=620
    click('[data-manual=properties]');assert page.is_visible('#rename');click('#close')
    if js('manualSnap'):click('#manualSnap')
    assert not js('manualSnap');click('#manualSnap');assert js('manualSnap')
    js("""()=>{
        const plan=encodePlan();
        plan.sheets[0].push({id:0,copy:5,x:600,y:300,angle:0,filler:true},{id:0,copy:6,x:600,y:400,angle:0,filler:true});
        result=decodePlan(plan,parts,cfg);manualSelect([]);render();
    }""")
    action(4,'remove')
    assert js('[fillerCount(),current().at(-1).copy,count()]')==[1,5,5]
    click('#undo');assert js('fillerCount()')==2
    click('#redo');assert js('fillerCount()')==1
    page.keyboard.press('Escape')
    action(0,'fill')
    assert page.locator('#fillPanel').is_visible() and page.is_checked('#allow0')
    click('#close')
    assert not errors,errors
    print('PASS compact context menu, snap control, properties, filler selection and individual removal with copy renumbering.')
    page.select_option('#which','1')
    before=snapshot()
    anchor(0,-12,0)
    assert js('current()[0].x')==10
    click('#undo')
    assert snapshot()==before
    page.keyboard.down('Alt')
    anchor(0,-12,0)
    page.keyboard.up('Alt')
    assert 11<js('current()[0].x')<15
    click('#undo')
    assert snapshot()==before
    action(0,'optimize');ready()
    assert len(snapshot()['sheets'][1])==1 and snapshot()['sheets'][0]==before['sheets'][0]
    click('#undo')
    assert snapshot()==before
    action(0,'move');ok()
    assert js('[sheet,result.sheets.length,current().length]')==[0,1,6]
    click('#undo')
    assert snapshot()==before and js('sheet')==1
    assert not errors,errors
    print('PASS magnetic snap, temporary Alt override, optimize an entire sheet, move the last item and undo.')
    browser.close()
