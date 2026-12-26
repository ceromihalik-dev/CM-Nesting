"""Priority ordering, hard minimum, reusable rest rectangle and auto-fill."""
from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright

APP=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1280,'height':720},offline=True)
        p.set_default_timeout(12000)
        js=p.evaluate
        err=[]
        p.on('pageerror',lambda e:err.append(str(e)))
        p.goto(APP.as_uri())
        def ready():
            p.locator('#busy').wait_for(state='hidden',timeout=35000)
            assert not err,err
            assert not p.is_visible('#modal'),p.inner_text('#modalBody')
        def fill():
            p.click('#modalButtons .primary');ready()
        def enable(i,priority,minimum,maximum):
            p.check('#allow'+str(i))
            p.fill('#cap'+str(i),str(maximum))
            p.fill('#minExtra'+str(i),str(minimum))
            p.select_option('#fillPrio'+str(i),str(priority))
        def placed():
            return js('current().filter(a=>a.filler).map(a=>a.id)')
        ready()
        js("""()=>{
          newProject();
          files=[editedFile({name:'Test.dxf',text:'',edited:[100,90,85].map((w,i)=>{
            const x=i*120;
            return {layer:'Teil '+i,operation:'cut',closed:true,points:[[x,0],[x+w,0],[x+w,100],[x,100]]};
          })})];
          indexParts();
          for(const p of parts){p.on=p.id===0;p.step=360;}
          Object.assign(cfg,{w:205,h:108,margin:2,gap:5});
          setControls();changedPlan();
        }""")
        p.click('#run');ready()
        p.click('#fillSpace')
        enable(1,1,0,1);enable(2,3,0,1)
        initial=js('projectJSON()')
        p.click('#fillLibrary')
        p.locator('#libList').wait_for()
        p.click('#modalButtons button:first-child')
        assert js('projectJSON()')==initial and p.input_value('#fillPrio1')=='1'
        assert p.is_checked('#allow2') and p.input_value('#cap2')=='1'
        fill()
        assert placed()==[2]
        assert '→' in p.inner_text('.fillTools')
        p.click('#fillSpace')
        p.fill('#minExtra1','1')
        p.check('#fillAuto')
        fill()
        assert placed()==[1]
        before=js('encodePlan()')
        p.click('#fillSpace')
        p.fill('#minExtra2','1')
        p.click('#modalButtons .primary')
        p.locator('#busy').wait_for(state='hidden')
        assert 'Mindestmenge' in p.inner_text('#modalBody')
        assert js('encodePlan()')==before
        p.click('#close')
        p.click('#fillSpace')
        p.fill('#minExtra2','0')
        p.fill('#reserveW','50')
        assert p.is_disabled('#modalButtons .primary')
        p.fill('#reserveH','50')
        p.click('#modalButtons .primary')
        p.locator('#busy').wait_for(state='hidden')
        assert js('encodePlan()')==before
        assert p.is_visible('#modal')
        p.click('#close')
        p.click('#fillSpace')
        p.fill('#reserveW','500')
        p.click('#modalButtons .primary')
        assert 'kein freies Rechteck' in p.inner_text('#modalBody')
        assert js('encodePlan()')==before
        p.click('#close')
        print('PASS higher priority, minimum before priority, rollback on unmet minima, reserved area and invalid dimensions.')
        p.click('#fillSpace')
        p.fill('#reserveW','80');p.fill('#reserveH','100')
        p.click('.saveFillRules');ready()
        p.fill('#w','299')
        p.click('#run');ready()
        assert placed()==[1],js('encodePlan()')
        assert js('count()===1&&result.sheets.length===1&&result.remnants[0].w>=80&&result.remnants[0].h>=100')
        data=js('projectJSON()')
        js('async data=>await loadProject(new Blob([data]))',data)
        ready()
        assert js('work.fillOptions.auto&&work.fillOptions.reserveW===80&&parts[1].fillRule.min===1')
        p.click('#run');ready()
        assert placed()==[1]
        p.click('#fillSpace')
        p.uncheck('#fillAuto')
        p.click('.saveFillRules');ready()
        p.click('#run')
        assert 'Füllteile' in p.inner_text('#modalBody')
        fill()
        assert not placed() and not err
        print('PASS positive reserve, automatic second pass after reordering, project persistence and opt-out.')
        browser.close()

if __name__=='__main__':main()
