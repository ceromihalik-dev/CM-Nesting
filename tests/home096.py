"""Start page, local history and project templates."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys,json
app=(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'win/cm-nesting.html').resolve()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
    p=b.new_page(offline=True,viewport=dict(width=1366,height=768))
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    js,click=p.evaluate,p.click
    def wait_until(condition):
        for _ in range(500):
            if js(condition):return
            p.wait_for_timeout(40)
        raise AssertionError((condition,p.inner_text('#modalBody')[:130] if p.is_visible('#modal') else ''))
    p.goto(app.as_uri())
    p.fill('#title','Regal <links> & "Tür"')
    with p.expect_download() as save:click('#save')
    prior=json.loads(save.value.path().read_bytes())
    click('#homeButton')
    p.wait_for_selector('.homeCard img')
    assert p.inner_text('.homeCard strong')==prior['title']
    assert js("$('workspace').inert&&$('body').inert")
    p.check('#showOnLaunch')
    click('[data-list="template"]')
    click('#storeTemplate')
    p.fill('#templateName','Werkstatt')
    click('#modalButtons .primary')
    p.wait_for_selector('.homeCard')
    click('.homeCard')
    wait_until("!batch&&changed&&$('title').value==='Werkstatt · Kopie'")
    assert js('encodePlan()')==prior['plan']
    click('#homeButton')
    click('[data-list="recent"]')
    click('.homeCard')
    wait_until("!batch&&!changed&&tabsOpen.length===2")
    assert js('encodePlan()')==prior['plan']
    js("changed=false;tabsOpen[0].changed=false")
    p.reload()
    p.wait_for_selector('.homeCard')
    for w,h in [(990,630),(1366,768),(1920,1080)]:
        p.set_viewport_size(dict(width=w,height=h))
        assert js("$('startPage').clientWidth===$('startPage').scrollWidth")
    click('.removeCard')
    click('#modalButtons .primary')
    p.wait_for_selector('.homeEmpty')
    click('[data-list="template"]')
    p.wait_for_selector('.homeCard')
    p.uncheck('#showOnLaunch')
    click('#homeHistory')
    assert '0.9.6' in p.inner_text('#modalBody')
    click('#close')
    click('#homeNew')
    assert js('!startPage.visible()&&!files.length')
    p.reload()
    assert not p.is_visible('#startPage')
    print('PASS templates, recent preview, local copy without replacing unsaved edits, history removal, opt-out and layout.')
    click('#homeButton')
    js("""()=>{
      const d=new DataTransfer();
      d.items.add(new File([example[0].text],'Gehaeuse.dxf',{type:'application/dxf'}));
      $('homeDrop').dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}));
    }""")
    wait_until("!batch&&!startPage.visible()&&files.length===1")
    assert js('files[0].items.length>0')
    assert not errors,errors
    print('PASS drop of CAD on the start page.')
    b.close()
