"""Desktop bridge and live calculations. The CPU values are controlled samples."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os
root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1] if len(sys.argv)>1 else root/'win/cm-nesting.html').resolve()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
 p=b.new_page(offline=True,viewport=dict(width=995,height=640));p.set_default_timeout(8000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("""Object.defineProperty(navigator,'hardwareConcurrency',{value:4});
    window.desktopAPI={getLanguage:()=>'en',setLanguage:async code=>{window.requested=code;return code;},onAction:fn=>window.menu=fn,
    getSystemStats:async()=>({cpu:37.5,appCpu:25,physicalCores:2,cores:4,perCore:[0,50,100,0],appRam:2**30,ramUsed:2**32,ramTotal:2**33})};""")
 p.goto(src.as_uri());js=p.evaluate
 assert p.inner_text('#run')=='Arrange parts'
 assert '38 %' in p.inner_text('#showStats')
 p.click('#showStats');assert p.locator('#coreGraph meter').count()==4
 assert '25 %' in p.inner_text('#perfSummary') and '100 %' in p.inner_text('#coreGraph')
 p.keyboard.press('Escape')
 p.click('#preferences');p.select_option('#appLanguage','de');p.click('#modalButtons .primary')
 assert js("window.requested==='de'&&i18n.lang==='de'")
 p.click('#optimize');p.select_option('#cpuMode','custom');p.fill('#threadCount','2');p.check('#keepSearching');p.click('#modalButtons .primary')
 p.wait_for_selector('#livePreview');assert ' / 2' in p.inner_text('#activeWorkers')
 assert js("$('showStats').getBoundingClientRect().top>=$('busy').getBoundingClientRect().bottom-1")
 p.click('#showStats');assert p.is_visible('#perfDetails')
 p.keyboard.press('Escape');p.click('#cancel')
 assert p.inner_text('#activeWorkers')=='0' and 'Letzte Berechnung' in p.inner_text('#showStats')
 js("window.menu('handbook')");assert p.is_visible('#guidePanel')
 assert not errors,errors
 print('PASS install preference, active worker count, CPU and memory breakdown during a search, cancellation, menu.')
 b.close()
