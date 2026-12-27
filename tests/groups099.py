"""Automatic grouping, material separation, stock, copies, cancellation and persistence."""
from pathlib import Path
import os, sys
from playwright.sync_api import sync_playwright

APP = (Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        page = browser.new_page(offline=True, locale='de-DE', viewport={'width':1366,'height':768})
        page.set_default_timeout(45000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script("""const OriginalWorker=Worker;window.loads=[];
            window.Worker=class extends OriginalWorker {
                postMessage(data,...args) {
                    if(data.cfg?.lane===0&&data.input)
                        loads.push(data.input.reduce((n,p)=>n+p.qty,0)-data.cfg.locks.length);
                    return super.postMessage(data,...args);
                }
            }""")
        page.goto(APP.as_uri())
        js = page.evaluate

        def run():
            js('loads.length=0')
            page.click('#run')
            page.locator('#busy').wait_for(state='hidden')
            assert not page.is_visible('#modal'), page.inner_text('#modalBody')
            assert js("!!result&&!!decodePlan(encodePlan(),parts,cfg)")
            assert js("variants.every(v=>!!decodePlan(v,parts,cfg))")
            assert not errors, errors
            return js('loads')

        js("""() => {
            newProject();
            commitDrawing(-1,[{points:[[0,0],[12,0],[12,9],[0,9]],closed:true,operation:'cut',layer:'Brett'}],'Brett');
            work.zones=[{x:170,y:172,w:32,h:34,height:65,clearance:5,type:'Spannvorrichtung'}];
            work.baseQty=1;work.seconds=1.5;work.alternatives=2;
            cfg={...cfg,w:400,h:400,gap:2,margin:1,step:180};
            localWrite('cpu',{mode:'eco',count:1});setControls();changedPlan()
        }""")
        assert js('groups099.plan([{qty:5000}]).map(g=>g.count)') == [500]*10
        assert js('() => {try{groups099.plan([{qty:5000},{qty:1}]);return false}catch{return true}}')
        page.fill('[data-count="0"]','501')
        assert run() == [500,1]
        assert js("result.sheets.length===1&&!result.missing.length&&new Set(result.sheets[0].map(a=>a.copy)).size===501")
        # A lock from a later group is already an obstacle during the first one.
        js('result.sheets[0].find(a=>a.copy===500).locked=true;render()')
        locked = 'encodePlan().sheets.flat().filter(a=>a.locked)'
        before = js(locked)
        assert len(before)==1 and before[0]['copy']==500
        assert run()[0]==500
        assert js(locked)==before and js('result.missing.length')==0
        original = js('JSON.stringify(encodePlan())')
        js("calculate();$('cancel').click()")
        assert js('!worker') and js('JSON.stringify(encodePlan())')==original
        with page.expect_download() as save:
            page.click('#save')
        project = save.value.path().read_bytes()
        page.reload()
        page.set_input_files('#project',dict(name='Groups.cmnest',mimeType='application/json',buffer=project))
        page.locator('#busy').wait_for(state='hidden')
        assert js('JSON.stringify(encodePlan())')==original
        # The second pass cannot allocate another copy of a depleted sheet.
        js("work.zones=[];cfg.w=40;cfg.h=40;setControls();changedPlan()")
        assert run()==[500,1]
        assert js("result.sheets.length===1&&result.missing.length>480&&result.missing.some(a=>a.copy===500)")
        js("""() => {
            newProject();
            commitDrawing(-1,[0,20].map(x=>({points:[[x,0],[x+10,0],[x+10,8],[x,8]],closed:true,operation:'cut',layer:'Teil'})),'Teile');
            parts[0].qty=250;parts[1].qty=296;parts[1].materialId='m1';
            work.stocks=[{id:'s',materialId:'m1',w:400,h:400,qty:1,zones:[],price:0,rest:false,location:'Test'}];
            work.baseQty=1;work.seconds=1;work.alternatives=2;
            cfg={...cfg,w:400,h:400,gap:2,margin:1,step:180,multi:true};
            setControls();changedPlan()
        }""")
        assert run()==[250,296]
        assert js('result.stockIds')==['base','s']
        assert js('result.sheets.map(l=>l.length)')==[250,296]
        js('result.sheets[1][0].locked=true;render()')
        before = js(locked)
        assert run()==[250,295]
        assert js('result.stockIds')==['base','s'] and js(locked)==before
        js('cfg.multi=false;setControls();changedPlan()')
        assert run()==[250]
        assert js('result.sheets.length===1&&result.missing.length===296&&result.missing.every(a=>a.id===1)')
        browser.close()
        print('OK · Gruppen, Plattenbestand, Kopien, Fixierungen, Sperrflächen, Abbruch, Projektdatei und Materialtrennung')

if __name__=='__main__':
    main()
