"""Archive identity, comparison, restoration and retention, in an offline browser."""
from pathlib import Path
import json, os, sys, time
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1]) if len(sys.argv)>1 else root/'win/cm-nesting.html'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN'))
 ctx=b.new_context(viewport={'width':1366,'height':768},offline=True)
 p=ctx.new_page()
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto(src.resolve().as_uri())
 js=p.evaluate
 L=p.locator
 def until(expr):
  end=time.monotonic()+15
  while not js(expr):
   assert time.monotonic()<end,(expr,errors)
   p.wait_for_timeout(40)
 def archive(n):
  p.click('#versions098');expect(L('.ahRow')).to_have_count(n)
 def save(note,n):
  p.fill('#ahNote',note);p.click('#ahSave');expect(L('.ahRow')).to_have_count(n)
 key=js('archiveId')
 before=js('projectJSON()')
 assert json.loads(before)['archiveId']==key
 archive(0)
 save('Erster Schnitt',1)
 p.fill('#ahFolder','Birke / Test');p.click('#ahMove')
 expect(L('.ahRow')).to_contain_text('Birke / Test')
 p.click('#close')
 p.fill('#title','Angepasst')
 p.fill('#w','1450')
 js('autoSave()')
 js('autoSave()')
 archive(2)
 save('Freigabe',3)
 p.fill('#ahQuery','erster schnitt')
 expect(L('.ahRow')).to_have_count(1)
 p.fill('#ahQuery','')
 L('.ahRow input').first.check();L('.ahRow input').last.check()
 p.click('#ahDiff')
 expect(L('.ahPair')).to_be_visible()
 assert 'Schnittplan' in p.inner_text('#archive098') and L('.ahDifferent').count()>=3
 p.click('#modalButtons button:first-child')
 L('[data-ah-open]').last.click()
 until('tabsOpen.length===2&&!batch&&count()===14')
 assert js('projectJSON()')==before and js('changed')
 p.click('[data-activate="0"]')
 assert js("cfg.w===1450&&changed&&archiveId")==key
 p.click('#addProject')
 assert js('archiveId')!=key
 archive(0)
 p.select_option('#ahProject','all');expect(L('.ahRow')).to_have_count(3)
 p.select_option('#ahFilter','Birke / Test');expect(L('.ahRow')).to_have_count(3)
 p.click('#close')
 p.click('[data-activate="0"]')
 p.fill('#title','Angepasst und gespeichert')
 with p.expect_download() as saveAs:p.click('#save')
 encoded=saveAs.value.path().read_bytes()
 archive(4);p.click("#close")
 p.reload()
 p.set_input_files('#project',dict(name='Reise.cmnest',mimeType='application/json',buffer=encoded))
 until('!batch&&cfg.w===1450')
 assert js('archiveId')==key
 archive(4)
 assert p.input_value('#ahFolder')=='Birke / Test'
 p.click('#close')
 js("""async()=>{for(let n=0;n<14;n++){$('title').value='Projekt '+n;changed=true; await autoSave();}}""")
 archive(14)
 expect(L('.ahRow').last).to_contain_text('Erster Schnitt')
 L('.ahRow .icon').first.click()
 p.click('#modalButtons .primary')
 expect(L('.ahRow')).to_have_count(13)
 p.click('#close')
 # A concurrent edit must not change the metadata for an earlier document.
 p.click('#addProject')
 p.evaluate('loadDemo()')
 assert js('''async()=>{changed=true;const original=count(),pending=autoSave();parts[0].qty+=10;await pending;
    const db=await new Promise(r=>{let q=indexedDB.open('cm-nesting-history');q.onsuccess=()=>r(q.result)});
    const rec=await new Promise(r=>{const q=db.transaction('versions').objectStore('versions').index('project').getAll(archiveId);q.onsuccess=()=>r(q.result[0]);});
    db.close();return rec.qty===original&&count()===original+10}''')
 assert not errors,errors
 print('PASS archive save and deduplication, folders, search, pair comparison, new tab restore, persistent identity, pruning, manual retention and deletion')
 b.close()
