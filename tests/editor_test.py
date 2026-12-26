"""Headless Chromium interactions with the actual CAD editor and geometry engine.

CHROME_BIN=/path/to/chrome-headless-shell python tests/editor_test.py
Use EDITOR_SOURCE_ONLY=1 during development to test before bundling.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import shutil
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'win' / 'cm-nesting.html'
CHROME = os.environ.get('CHROME_BIN') or shutil.which('chromium') or shutil.which('google-chrome')
if not CHROME:
    CHROME = str(ROOT / 'win/.tools/chrome-headless-shell-linux64/chrome-headless-shell')

def source_harness(folder):
    read = lambda name: (ROOT / name).read_text(encoding="utf-8")
    ui = read('ui.js').split("document.querySelectorAll('i[data-i]')")[0]
    csp = next(line for line in read('template.html').splitlines() if 'Content-Security-Policy' in line)
    fonts = read('template.html').split('<style>')[1].split('%%CSS%%')[0]
    import base64
    for label, fname in [('REGULAR','DMSans_400Regular.ttf'), ('BOLD','DMSans_700Bold.ttf'), ('MONO','DMMono_400Regular.ttf')]:
        fonts = fonts.replace(f'%%{label}%%',base64.b64encode((ROOT/'fonts'/fname).read_bytes()).decode())
    js = '\n'.join([read('vendor/step/lib/clipper.js'), read('geometry.js'), ui,
                    'let files=[]; const G=makeGeometry();function toolDiameter(){return 6;}',
                    'function commitDrawing(i,paths,name){window.saved={i,paths,name}}',read('editor.js')])
    html = '<!doctype html><html lang="de"><head><meta charset="utf-8">'+csp+'<style>'+fonts+read('style.css')+read('editor.css')+'</style></head><body><script>'+js+'</script></body></html>'
    path = Path(folder) / 'standalone.html'
    path.write_text(html,encoding='utf-8')
    return path

def exercise(browser, path, source_only):
    page=browser.new_page(viewport={'width':1366,'height':768}, locale='de-DE')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
    page.set_default_timeout(2500)
    page.set_default_navigation_timeout(30000)
    page.goto(path.as_uri())
    assert not errors,errors
    key=page.keyboard.press
    el=lambda id: page.locator('#ed-'+id)
    def click(id):
        el(id).click()
    def fill(**pairs):
        for id, value in pairs.items():
            el(id).fill(str(value))
    def draw(mode, **pairs):
        click('tool-'+mode)
        fill(**pairs)
        click('draw')
    def start(data=None):
        page.evaluate("""data=>{
          saved=null;
          if(data)files=[{name:"Prüfung.dxf",drawingPaths:data,items:[],open:[]}];
          openEditor(data?0:-1);
        }""", data)
        expect(el('stage')).to_be_visible()
        assert not errors,errors
    def screenshot(label):
        if 'EDITOR_SHOTS' in os.environ:
            page.screenshot(path=str(Path(os.environ['EDITOR_SHOTS'])/(label+'.png')))
    def count(n):
        expect(page.locator('#ed-paths [data-ed-id]')).to_have_count(n)
    def wait_closed():
        expect(page.locator('#cadEditor')).to_have_count(0)
        assert not errors,errors
    def save(warn=False):
        click('commit')
        if warn:
            click('confirm')
        wait_closed()
        return page.evaluate('saved')
    def pt(x,y):
        return page.evaluate("""([x,y])=>{
          const m=document.getElementById('ed-paths').getScreenCTM();
          return [x*m.a+m.e,y*m.d+m.f];
        }""",[x,y])
    def at(x,y,double=False):
        (page.mouse.dblclick if double else page.mouse.click)(*pt(x,y))
    def drag(*points):
        page.mouse.move(*pt(*points[0]))
        page.mouse.down()
        for p in points[1:]:
            page.mouse.move(*pt(*p),steps=6)
        page.mouse.up()
    def exact(id, expected):
        val=float(el(id).input_value())
        assert abs(val-expected)<1e-4, (id,val,expected)
    def fit():
        click('fit')
        page.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
    page.evaluate("""()=>{
        window.saved=null;
        window.realCommit=commitDrawing;window.originalFiles=files;
        commitDrawing=(i,paths,name)=>{window.saved={i,paths,name}};
        window.leak=0;
        document.addEventListener("keydown",()=>window.leak++);
    }""")
    start()
    screenshot('editor-empty')
    draw('rect',x=0,y=0,w=200,h=100)
    count(1)
    draw('drill',x=25,y=25,diam=8)
    draw('circle',x=60,y=40,diam=25)
    draw('polygon',x=125,y=40,diam=40,sides=6,angle=0)
    count(4)
    fill(sides=5.5)
    click('draw')
    expect(el('alert')).to_contain_text('ganzzahlig')
    count(4)
    click('tool-select')
    screenshot('editor-geometrie')
    click('tab-2')
    click('inspect')
    expect(el('result')).to_contain_text('1 Werkstück · 3 Ausschnitte')
    click('tab-1')
    fill(layer='Taschen <Holz>')
    el('op').select_option('pocket')
    click('assign')
    expect(page.locator('[data-ed-layer="1"]')).to_contain_text('Taschen <Holz>')
    page.locator('[data-ed-show="1"]').uncheck()
    count(3)
    page.locator('[data-ed-show="1"]').check()
    count(4)
    page.locator('[data-ed-layer="1"]').click()
    click('tool-select')
    exact('width',40)
    click('tab-2')
    click('inspect')
    expect(el('result')).to_contain_text('2 Ausschnitte')
    fill(name='Musterplatte')
    model=save()
    assert model['name']=='Musterplatte' and model['i']==-1
    paths=model['paths']
    assert [p['operation'] for p in paths]==['cut','drill','cut','pocket']
    assert len(paths[3]['points'])==6
    assert paths[0]['points']==[[0,0],[200,0],[200,100],[0,100]]
    print('Numeric shapes, bores, layer visibility and assignment, diagnostics and commit passed.')

    start(paths)
    count(4)
    fit()
    at(100,70,double=True)
    expect(el('summary')).to_contain_text('4 gewählt')
    key('Control+g')
    click('ungroup')
    expect(el('ungroup')).to_be_disabled()
    click('group')
    at(-5,-5)
    at(25,25)
    expect(el('summary')).to_contain_text('4 gewählt')
    click('rotate')
    exact('width',100)
    exact('height',200)
    click('mirrorX')
    click('mirrorY')
    fill(left=10,top=20,width=150,height=300)
    click('resize')
    exact('top',20)
    exact('width',150)
    click('dup')
    count(8)
    click('remove')
    count(4)
    click('undo')
    count(8)
    click('redo')
    count(4)
    key('Control+z')
    count(8)
    key('Control+y')
    count(4)
    fit()
    key('Control+a')
    key('ArrowDown')
    exact('top',25)
    saved=save()
    assert saved['i']==0
    assert len(set(p['group'] for p in saved['paths']))==1
    print('Selection, grouping, rotation, mirrors, resizing, duplication, history and nudging passed.')

    start(paths[:2])
    fit()
    key('l')
    drag((5,5),(45,5),(45,45),(5,45),(5,5))
    expect(el('summary')).to_contain_text('1 gewählt')
    exact('width',8)
    key('v')
    drag((25,25),(35,40))
    exact('left',31)
    exact('top',36)
    click('tool-measure')
    drag((0,0),(200,100))
    expect(el('form')).to_contain_text('223,6068 mm')
    draw('measure',x=12,y=10,x2=15,y2=14)
    expect(el('form')).to_contain_text('5 mm')
    click('plus')
    expect(el('zoom')).to_have_text('130 %')
    click('minus')
    expect(el('zoom')).to_have_text('100 %')
    click('tool-pan')
    a=pt(0,0)
    drag((50,20),(70,30))
    page.wait_for_timeout(40)
    b=pt(0,0)
    assert b[0]>a[0] and b[1]>a[1]
    fit()
    el('dim').uncheck()
    el('snap').uncheck()
    el('grid').select_option('0')
    page.mouse.move(*pt(100,50))
    page.mouse.wheel(0,-120)
    expect(el('zoom')).to_have_text('113 %')
    click('cancel')
    click('back')
    expect(el('stage')).to_be_visible()
    click('cancel')
    click('confirm')
    wait_closed()
    assert not page.evaluate('saved')
    print('Lasso, pointer move, measurements, zoom and pan, grid, cancellation passed.')



    # Construct an entire part by mouse, including a closed polyline inside it.
    start()
    fit()
    key('r')
    drag((5,5),(205,105))
    count(1)
    fit()
    key('c')
    at(25,25);at(35,25)
    count(2)
    key('b')
    at(50,25)
    count(3)
    key('p')
    drag((90,25),(105,25))
    count(4)
    key('f')
    at(130,20);at(150,20);at(150,55);at(130,20)
    count(5)
    at(20,65);at(70,80)
    key('Enter')
    count(6)
    key('v')
    click('tab-1')
    el('op').select_option('engrave')
    fill(layer='Beschriftung')
    click('assign')
    model=save()
    assert [len(p['points']) for p in model['paths'] if len(p['points'])<=10]==[4,6,3,2]
    assert [p['closed'] for p in model['paths']]==[True]*5+[False]
    assert model['paths'][-1]['operation']=='engrave'
    assert model['paths'][0]['points']==[[5,5],[205,5],[205,105],[5,105]]
    print('Freehand rectangle, circle, bore, polygon, open and closed chains passed.')

    start([paths[0]])
    fit()
    key('k')
    at(100,0)
    exact('vx',100)
    fill(vx=105,vy=10)
    click('vertex')
    exact('vx',105)
    drag((105,10),(120,5))
    exact('vx',120)
    exact('vy',5)
    click('remove')
    at(0,0)
    click('split')
    expect(el('summary')).to_contain_text('1 offen')
    at(200,0)
    click('split')
    count(2)
    click('tab-2')
    click('join')
    count(1)
    click('close')
    expect(el('summary')).to_contain_text('0 offen')
    click('explode')
    count(4)
    click('opens')
    expect(el('summary')).to_contain_text('4 gewählt')
    click('tab-2')
    click('all')
    count(1)
    click('inspect')
    expect(el('result')).to_contain_text('Keine Konturfehler')
    m=save()
    assert m['paths'][0]['closed'] and len(m['paths'][0]['points'])==4
    print('Node insert, move, remove, split, join, close, explode and repair passed.')

    reverse={**paths[0],'points':[[200,100],[200,0],[0,0],[0,100]]}
    start([paths[0], reverse])
    click('tab-2')
    click('clean')
    count(1)
    expect(el('alert')).to_contain_text('entfernt · 1')
    save()
    lines=[{'points':points,'closed':False,'layer':'A','operation':'cut'} for points in [
      [[0,0],[200,0]],[[200,0],[200,100]],[[200,100],[0,100]],[[0,100],[0,.05]]
    ]]
    start(lines)
    click('tab-2')
    fill(tol=0.01)
    click('join')
    count(1)
    expect(el('summary')).to_contain_text('1 offen')
    fill(tol=.06)
    click('join')
    expect(el('summary')).to_contain_text('0 offen')
    save()
    start(lines[:2])
    click('commit')
    expect(el('question')).to_be_visible()
    click('back')
    expect(el('stage')).to_be_visible()
    click('cancel')
    wait_closed()
    print('Reversed duplicate cleanup, tolerance limits and warning confirmation passed.')

    rect={'points':[[20,20],[80,20],[80,60],[20,60]],'layer':'Innen','operation':'cut','closed':True}
    for method in ('dog','first','second'):
        start([paths[0],rect])
        fit()
        at(40,40)
        click('tab-2')
        fill(cutter=6)
        el('reliefType').select_option(method)
        click('relief')
        expect(el('alert')).to_contain_text('4 Freistellungen')
        if method=='dog':
            screenshot('editor-dogbone')
        m=save()
        inner=m['paths'][1]['points']
        assert len(inner)>20
        assert min(x for x,y in inner)<20 or min(y for x,y in inner)<20
        assert page.evaluate('a=>Math.abs(G.signed(a))',inner)>2400
    angular={**rect,'points':[[0,0],[100,0],[100,30],[50,30],[50,80],[0,80]]}
    start([angular])
    click('selectAll')
    click('tab-2')
    fill(cutter=60)
    click('relief')
    expect(el('alert')).to_contain_text('Keine rechtwinklige')
    fill(cutter=8)
    click('relief')
    expect(el('alert')).to_contain_text('1 Freistellung')
    poly=save()['paths'][0]['points']
    assert 5300<page.evaluate('a=>Math.abs(G.signed(a))',poly)<5500
    print('Dogbone and both T-Bone orientations on inner contours, concave outer corner, oversized tool passed.')

    # Cancellation and failed project commit must leave edits available in the modal.
    start()
    draw('rect',x=-10,y=0,w=20,h=35)
    page.evaluate("""()=>{window.stub=commitDrawing;commitDrawing=()=>{throw Error("Prüffehler");}}""")
    click('commit')
    expect(el('alert')).to_have_text('Prüffehler')
    count(1)
    page.evaluate('()=>{commitDrawing=stub;document.documentElement.classList.add("light")}')
    page.set_viewport_size({'width':990,'height':650})
    click('tool-select')
    fit()
    screenshot('editor-light')
    assert page.evaluate("()=>document.getElementById('cadEditor').scrollWidth<=document.getElementById('cadEditor').clientWidth")
    click('cancel')
    click('confirm')
    wait_closed()
    assert page.evaluate('leak')==0, 'Keyboard shortcuts leaked into project.'
    start([paths[0],rect])
    fit()
    at(40,40)
    fill(offset=2)
    click('applyOffset')
    exact('width',64)
    exact('height',44)
    fill(offset=-30)
    click('applyOffset')
    expect(el('alert')).to_contain_text('Kontur teilen oder entfernen')
    exact('width',64)
    fill(offset=-2)
    key('Enter')
    exact('width',60)
    exact('height',40)
    save()
    print('Parallel offsets, geometry collapse rejection and numeric Enter shortcut passed.')

    start([paths[0]])
    draw('line',x=0,y=115,x2=200,y2=115)
    click('tab-1')
    fill(layer='Hilfsgeometrie')
    el('op').select_option('guide')
    click('assign')
    click('tool-select')
    key('Control+s')
    wait_closed()
    assert page.evaluate('saved.paths.at(-1).operation')=='guide'
    print('Guide lines and save shortcut passed.')

    if not source_only:
        page.evaluate('()=>{commitDrawing=realCommit;files=originalFiles}')
        page.locator('#drawNew').click()
        expect(el('stage')).to_be_visible()
        draw('rect',x=0,y=0,w=220,h=110)
        draw('drill',x=28,y=20,diam=8)
        click('commit')
        wait_closed()
        assert page.evaluate("()=>files.at(-1).items[0].rings.length") == 2
        page.locator('#editor').click()
        count(2)
        expect(el('name')).not_to_be_editable()
        click('cancel')
        wait_closed()
        print('Ribbon commands, real project commit and re-opening passed.')
    assert not errors,errors
    print('Commit error, light mode, compact layout, keyboard isolation passed.')


def main():
    source_only=bool(os.environ.get('EDITOR_SOURCE_ONLY'))
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
        try:
            exercise(browser,source_harness(folder) if source_only else APP,source_only)
        finally:
            browser.close()

if __name__=='__main__':
    main()

