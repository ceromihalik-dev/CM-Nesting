"""Use the on-screen controls to verify the new workspace and old project format."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json
root=Path(__file__).resolve().parents[1]
def main():
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        page=b.new_page(accept_downloads=True,offline=True,locale='de-DE',viewport={'width':1366,'height':768})
        page.set_default_timeout(30000)
        failure=[]
        page.on('pageerror',lambda e: failure.append(str(e)))
        page.goto((root/'win/cm-nesting.html').as_uri())
        def ready():
            page.locator('#busy').wait_for(state='hidden')
            assert not page.locator('#modal').is_visible(),page.inner_text('#modalBody')
        def save():
            with page.expect_download() as dl:page.click('#save')
            return json.loads(dl.value.path().read_bytes())
        page.click('#theme')
        assert page.locator('html').get_attribute('class')=='light'
        page.click('#wood')
        assert page.locator('#stage .piece path').first.get_attribute('fill')!='url(#grain)'
        page.click('#search')
        page.fill('#filter','WINKEL')
        assert page.locator('.partRow:visible').count()==1
        page.click('#search')
        assert page.locator('.partRow:visible').count()==8
        page.click('#expand')
        assert page.locator('#left').is_hidden() and page.locator('#right').is_hidden()
        page.keyboard.press('Escape')
        assert page.locator('#left').is_visible()
        page.click('#new')
        old=root/'tests'/'legacy.cmnest'
        page.set_input_files('#project',str(old))
        page.locator('.piece').first.wait_for()
        ready()
        assert save()['plan']==json.loads(old.read_bytes())['plan']
        page.click('#help')
        page.get_by_role('button',name='DWG & STEP testen').click()
        ready()
        assert page.locator('.partRow').count()==5
        page.click('#run')
        ready()
        stats=page.locator('.stat b').all_inner_texts()
        assert stats[1:]==['5 / 5','3','1'],stats
        page.click('#source')
        page.select_option('#sourceFile',label='Lochplatte.step')
        assert '320 × 190 × 18 mm' in page.inner_text('#files')
        page.select_option('#axisNow','xz')
        page.locator('#modalButtons .primary').click()
        ready()
        assert page.input_value('#axisNow')=='xz'
        assert '320 × 18 × 190 mm' in page.inner_text('#files'),page.inner_text('#files')
        cur=save()
        assert cur['files'][2]['axis']=='xz'
        page.click('#new')
        page.set_input_files('#project',dict(name='aktuell.cmnest',mimeType='application/json',buffer=json.dumps(cur).encode()))
        page.locator('#sourceFile').wait_for()
        ready()
        page.select_option('#sourceFile',label='Lochplatte.step')
        assert page.input_value('#axisNow')=='xz'
        page.select_option('#axisNow','auto')
        ready()
        assert '320 × 190 × 18 mm' in page.inner_text('#files')
        state=save()
        page.set_input_files('#cad',[str(root/'demos'/'Lochplatte.step')]*5)
        page.click('#cancel')
        ready()
        assert save()==state
        assert not failure,failure
        print('PASS: theme, material display, search, full work area, legacy 0.1.0, example, STEP reprojection and project reload, safe cancellation',stats)
        b.close()
if __name__=='__main__':main()
