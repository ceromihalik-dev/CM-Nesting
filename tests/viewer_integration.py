"""Check 3D commands and STEP settings against the built, fully offline application."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
        page = browser.new_page(viewport={'width':1366,'height':768},offline=True)
        page.set_default_timeout(30000)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto((root/'win/cm-nesting.html').as_uri())
        page.locator('#board3D').click()
        page.wait_for_selector('#cm3d')
        count=page.locator('#cm3d .v3row').count()
        assert count>0 and count==page.evaluate('current().length')
        page.locator('#v3close').click()
        page.evaluate("()=>importFiles([new File([fromBase64(cadExamples['Lochplatte.step'])],'Lochplatte.step')])")
        page.locator('#viewer').click()
        page.wait_for_selector('#cm3d')
        page.locator('#cm3d [data-view="front"]').click()
        page.locator('#v3pick').click()
        page.locator('#cm3d canvas').click()
        assert page.inner_text('#v3dims')=='320 × 18 × 190 mm'
        face=int(page.input_value('#v3plane'))
        page.locator('#v3apply').click()
        page.wait_for_selector('#busy',state='hidden')
        state='files.map(f=>[f.name,f.faces,f.visible,f.items.map(p=>[p.w,p.h,p.depth])])'
        expected=[['Lochplatte.step',{'0':face},[0],[[320,18,190]]]]
        assert page.evaluate(state)==expected
        replaced=page.evaluate("""async()=>{
          const previous=files[0],project=new Blob([projectJSON()]);
          await loadProject(project);
          return files[0]!==previous && !modal.open && !changed;
        }""")
        assert replaced, page.locator('dialog[open]').all_text_contents()
        assert page.evaluate(state)==expected
        assert not errors,errors
        print('PASS 3D integration: '+str(count)+' placed pieces, STEP support face exported and reloaded with changed projection depth.')
        browser.close()

if __name__=='__main__':run()
