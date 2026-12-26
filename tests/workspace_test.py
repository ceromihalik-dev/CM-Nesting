"""Verify project tabs, template reuse, recovery, panels, and shell bridge UI."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        p=browser.new_page(locale='de-DE',viewport={'width':1366,'height':768},offline=True)
        p.set_default_timeout(20000)
        err=[]
        p.on('pageerror',lambda e:err.append(str(e)))
        p.add_init_script("""window.savedCalls=[];window.desktopAPI={
          save:async(name,bytes)=>{savedCalls.push([name,bytes.length]);return window.acceptSave||false},
          onAction:fn=>{window.invoke=fn},newWindow:()=>window.created=true};""")
        p.goto((ROOT/'win/cm-nesting.html').as_uri())
        js=p.evaluate
        def button(n):
            p.locator('#modalButtons').get_by_role('button',name=n,exact=True).click()
        def verify():
            assert not err,err
            assert not p.locator('dialog[open]').count(),p.inner_text('#modalBody')
        verify()
        p.fill('#title','Projekt A')
        js("invoke('save')")
        p.wait_for_function('savedCalls.length==1')
        assert js('changed')
        js('window.acceptSave=true')
        p.click('#save')
        p.wait_for_function('!changed')
        assert js('savedCalls[1][0]')=='CM-Projekt-A.cmnest'
        p.click('#dock-left')
        p.wait_for_selector('#left.floatingPane')
        before=p.locator('#left').bounding_box()
        h=p.locator('#left h2').bounding_box()
        p.mouse.move(h['x']+8,h['y']+10)
        p.mouse.down();p.mouse.move(h['x']+120,h['y']+25,steps=6);p.mouse.up()
        assert p.locator('#left').bounding_box()['x']>before['x']+90
        p.click('#layouts');p.click('#saveLayout')
        p.click('#dock-left')
        p.click('#layouts');p.click('#recallLayout')
        assert p.is_visible('#left.floatingPane')
        p.click('#layouts');p.click('#mirrorLayout')
        p.click('#dock-left')
        assert p.locator('#left').bounding_box()['x']>900
        p.click('#layouts');p.click('#defaultLayout')
        assert p.locator('#left').bounding_box()['x']==0
        p.click('#layouts');p.click('#newWindow')
        assert js('window.created')
        p.fill('#title','Projekt A2')
        p.click('#addProject')
        assert js('count()')==0
        p.set_input_files('#cad',str(ROOT/'demos'/'Zubehoer.svg'))
        p.locator('.partRow').first.wait_for()
        p.fill('#title','Projekt B')
        p.select_option('#baseMat','m1')
        p.click('#optimize')
        button('Jetzt suchen')
        p.locator('#busy').wait_for(state='hidden')
        verify()
        p.click('#stock');button('Vorlage')
        p.check('#deduct')
        p.check('#rem0')
        button('Vorlage speichern')
        p.click('#addProject')
        assert js('[work.baseQty,work.stocks.length,work.stocks[0].rest,work.defaultMat]')==[499,1,True,'m1']
        p.click('[data-activate="0"]')
        assert p.input_value('#title')=='Projekt A2' and js('count()')==14
        assert js('work.defaultMat')=='m0'
        p.click('#layouts');button('Lokale Sicherungen')
        button('Jetzt sichern')
        p.wait_for_selector('[data-recover]')
        assert p.locator('[data-recover]').count()==2
        p.locator('[data-recover]').filter(has_text='Projekt B').click()
        p.locator('#busy').wait_for(state='hidden')
        assert js('count()')==4 and js('work.defaultMat')=='m1' and js('changed')
        assert p.input_value('#title')=='Projekt B'
        p.click('[data-unload="3"]');button('Schließen')
        assert js('tabsOpen.length')==3
        verify()
        # Verify the original 0.2 schema from a stock plan without new properties.
        legacy=json.loads((ROOT/'tests/legacy.cmnest').read_text())
        legacy['format']='CM-Nesting-2'
        p.set_input_files('#project',dict(name='test02.cmnest',mimeType='application/json',buffer=json.dumps(legacy).encode()))
        p.locator('#busy').wait_for(state='hidden')
        assert js('encodePlan()')==legacy['plan']
        assert js('count()')==14
        for width,height in [(1024,640),(1280,720),(1366,768),(1920,1080),(3840,2160)]:
            p.set_viewport_size(dict(width=width,height=height))
            p.wait_for_timeout(120)
            assert p.is_visible('#run') and p.locator('#run').bounding_box()['y']+25<height
            assert js("document.body.scrollWidth <= innerWidth")
            assert p.locator('#stage').bounding_box()['height']>240
        verify()
        browser.close()
        print('PASS project tabs, local recovery, catalog deduction, remnant, floating panels, layout restore, simulated shell saves, v2 project and 5 window sizes.')
if __name__=='__main__':main()

