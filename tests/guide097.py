"""Offline context search, real PDF layout, keyboard access and settings."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os,sys
root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1] if len(sys.argv)>1 else root/'win/cm-nesting.html').resolve()
languages=json.loads((root/'languages/names.json').read_text())
assert len(languages)==20 and list(languages)[0]=='de' and 'hu' in languages
book=json.loads((root/'guide/de.json').read_text())
assert len(book)==31 and sum(len(c['topics']) for c in book)>=59
for lang in languages:
    other=json.loads((root/('guide/'+lang+'.json')).read_text())
    assert [(c['id'],[len(t['steps']) for t in c['topics']]) for c in other]==[(c['id'],[len(t['steps']) for t in c['topics']]) for c in book],lang
    assert all(c['title'] and c['intro'] and c['keywords'] and all(t['title'] and all(t['steps']) for t in c['topics']) for c in other)
def run():
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=b.new_page(offline=True,viewport=dict(width=1366,height=768))
    p.set_default_timeout(7000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    js=p.evaluate
    p.goto(src.as_uri())
    assert p.locator('html').get_attribute('lang')=='de'
    assert p.is_visible('#performanceBar') and p.is_visible('#preferences')
    p.click('#showStats');assert 'Desktopversion' in p.inner_text('#perfNote')
    p.keyboard.press('Escape')
    p.click('#zonesButton');p.wait_for_selector('#zones')
    p.keyboard.press('F1')
    assert p.inner_text('#bookPage h1')==next(s['title'] for s in book if s['id']=='zones')
    assert not js('cmReadyForUpdate(false)')
    for q in ['fraeser','fräser','DXF Estlcam','Reststück','Sperrflachen','cmnest','Prozessoren','RAM','Zoll','F1']:
      p.fill('#helpQuery',q)
      assert p.locator('#bookIndex button').count()>0,q
    p.fill('#helpQuery','<img src=x onerror=alert()>')
    assert p.locator('#guidePanel img').count()==0 and p.locator('#bookIndex button').count()==0
    p.keyboard.press('Escape')
    assert p.locator('#bookIndex button').count()==len(book)
    p.keyboard.press('ArrowDown');p.keyboard.press('Enter')
    assert js("document.activeElement.id==='bookPage'")
    p.keyboard.press('Escape');assert p.is_visible('#zones')
    p.click('#close')
    for selector,chapter in [('#versions098','history'),('#cadRevision','revisions'),('#dxfButton','professional')]:
      p.click(selector)
      if chapter=='professional':p.select_option('#dxProfile','estlcamPro')
      p.keyboard.press('F1')
      assert p.inner_text('#bookPage h1')==next(s['title'] for s in book if s['id']==chapter)
      p.click('#closeBook');p.click('#close')
    print('PASS F1 above a form, accent and keyword search, empty search, keyboard navigation, original form retained.')
    p.fill('#title','Material');before=js('projectJSON()')
    for lang in [*list(languages)[1:],'de']:
      p.click('#preferences')
      assert p.locator('#appLanguage option').count()==20
      p.select_option('#appLanguage',lang)
      p.click('#modalButtons .primary')
      assert js('document.documentElement.lang')==lang
      assert js('projectJSON()')==before and p.inner_text('[data-activate="0"]').endswith('Material')
      label=p.inner_text('#run')
      assert (label=='Teile anordnen')==(lang=='de'),(lang,label)
      p.click('#help')
      assert p.locator('#bookIndex button').count()==len(book)
      assert p.inner_text('#bookPage h1')==js('guideBooks[i18n.lang][0].title')
      p.fill('#helpQuery','DXF');assert p.locator('#bookIndex button').count()
      assert js("$('guidePanel').scrollWidth<=$('guidePanel').clientWidth")
      p.click('#closeBook')
      if lang=='hu':
        assert label=='Alkatrészek elrendezése'
        p.click('#optimize')
        assert p.is_visible('#cpuMode') and 'CPU' in p.inner_text('#modalBody')
        p.click('#close')
    assert not errors,errors
    print('PASS all 20 language choices and offline books, dynamic dialogues, preservation of projects and titles.')
    p.click('#preferences');p.uncheck('#showPerformance');p.select_option('#appLanguage','en');p.click('#modalButtons .primary')
    assert p.is_hidden('#performanceBar')
    js("changed=false;tabsOpen[0].changed=false")
    p.reload();assert p.inner_text('#run')=='Arrange parts' and p.is_hidden('#performanceBar')
    p.click('#preferences');p.select_option('#appLanguage','de');p.click('#close')
    assert p.inner_text('#run')=='Arrange parts'
    p.click('#help');p.fill('#helpQuery','DXF')
    js("window.print=()=>window.printed=document.querySelectorAll('#printBook article').length")
    p.click('#saveBook')
    assert js("window.printed===31&&!$('printBook')")
    print('PASS preferences persist, cancel preserves language, print includes all chapters despite search.')
    b.close()
if __name__=='__main__':run()
